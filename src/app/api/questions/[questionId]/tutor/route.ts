import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/errors";
import { generateTutorResponse } from "@/lib/gemini";
import { checkRateLimit } from "@/lib/rate-limit";
import { safeJsonParse } from "@/lib/serializers";
import type { QuestionOption } from "@/lib/types";
import { objectIdSchema, tutorRequestSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ questionId: string }>;
}

export async function GET(_req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { questionId } = await context.params;
    const validId = objectIdSchema.parse(questionId);

    const question = await prisma.question.findFirst({
      where: { id: validId, userId: user.id },
      select: {
        id: true,
        aiExplanationCache: true,
        aiShortTrickCache: true,
      },
    });
    if (!question) {
      throw new HttpError(404, "Question not found.");
    }

    const doubts = await prisma.tutorDoubt.findMany({
      where: { userId: user.id, questionId: question.id },
      orderBy: { createdAt: "asc" },
      take: 40,
    });

    return NextResponse.json({
      aiExplanationCache: question.aiExplanationCache,
      aiShortTrickCache: question.aiShortTrickCache,
      doubts: doubts.map((d) => ({
        id: d.id,
        role: d.role === "assistant" ? "assistant" : "user",
        content: d.content,
        createdAt: d.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { questionId } = await context.params;
    const validId = objectIdSchema.parse(questionId);

    const question = await prisma.question.findFirst({
      where: { id: validId, userId: user.id },
    });
    if (!question) {
      throw new HttpError(404, "Question not found.");
    }

    const body = await req.json();
    const parsed = tutorRequestSchema.parse(body);

    // Return cached AI responses with ZERO API cost
    if (parsed.mode === "explain" && question.aiExplanationCache) {
      return NextResponse.json({
        mode: "explain",
        cached: true,
        content: question.aiExplanationCache,
      });
    }
    if (parsed.mode === "shortcut" && question.aiShortTrickCache) {
      return NextResponse.json({
        mode: "shortcut",
        cached: true,
        content: question.aiShortTrickCache,
      });
    }

    // Rate-limit live Gemini calls per user
    const limit = checkRateLimit(`gemini:tutor:${user.id}`, 25, 10 * 60_000);
    if (!limit.allowed) {
      throw new HttpError(
        429,
        `Tutor rate limit reached. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.`
      );
    }

    const options = safeJsonParse<QuestionOption[]>(question.optionsJson, []);

    if (parsed.mode === "explain" || parsed.mode === "shortcut") {
      const content = await generateTutorResponse({
        mode: parsed.mode,
        questionEn: question.questionEn,
        questionHi: question.questionHi,
        options,
        correctOption: question.correctOption,
        pdfSolution: question.pdfSolution,
      });

      await prisma.question.updateMany({
        where: { id: question.id, userId: user.id },
        data:
          parsed.mode === "explain"
            ? { aiExplanationCache: content }
            : { aiShortTrickCache: content },
      });

      return NextResponse.json({
        mode: parsed.mode,
        cached: false,
        content,
      });
    }

    // Doubt mode: fetch short conversation context, invoke Gemini, persist both turns
    const prior = await prisma.tutorDoubt.findMany({
      where: { userId: user.id, questionId: question.id },
      orderBy: { createdAt: "desc" },
      take: 6,
    });
    const history = prior.reverse().map((m) => ({
      role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
      content: m.content,
    }));

    const reply = await generateTutorResponse({
      mode: "doubt",
      questionEn: question.questionEn,
      questionHi: question.questionHi,
      options,
      correctOption: question.correctOption,
      pdfSolution: question.pdfSolution,
      doubt: parsed.doubt,
      history,
    });

    const userMsg = await prisma.tutorDoubt.create({
      data: {
        userId: user.id,
        questionId: question.id,
        role: "user",
        content: parsed.doubt,
      },
    });
    const assistantMsg = await prisma.tutorDoubt.create({
      data: {
        userId: user.id,
        questionId: question.id,
        role: "assistant",
        content: reply,
      },
    });

    return NextResponse.json({
      mode: "doubt",
      cached: false,
      content: reply,
      messages: [
        {
          id: userMsg.id,
          role: "user",
          content: userMsg.content,
          createdAt: userMsg.createdAt.toISOString(),
        },
        {
          id: assistantMsg.id,
          role: "assistant",
          content: assistantMsg.content,
          createdAt: assistantMsg.createdAt.toISOString(),
        },
      ],
    });
  } catch (err) {
    return handleApiError(err);
  }
}
