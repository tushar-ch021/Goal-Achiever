import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { recomputeTopicCounters } from "@/lib/daily-log";
import { handleApiError, HttpError } from "@/lib/errors";
import { serializeQuestion } from "@/lib/serializers";
import { objectIdSchema, updateQuestionSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ questionId: string }>;
}

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { questionId } = await context.params;
    const validId = objectIdSchema.parse(questionId);

    const existing = await prisma.question.findFirst({
      where: { id: validId, userId: user.id },
    });
    if (!existing) {
      throw new HttpError(404, "Question not found.");
    }

    const body = await req.json();
    const parsed = updateQuestionSchema.parse(body);

    const data: Record<string, unknown> = {};
    if (parsed.displayNumber !== undefined) data.displayNumber = parsed.displayNumber;
    if (parsed.subTopic !== undefined) data.subTopic = parsed.subTopic;
    if (parsed.pyqTag !== undefined) {
      data.pyqTag = parsed.pyqTag && parsed.pyqTag.trim() ? parsed.pyqTag.trim() : null;
    }
    if (parsed.questionEn !== undefined) data.questionEn = parsed.questionEn;
    if (parsed.questionHi !== undefined) {
      data.questionHi = parsed.questionHi && parsed.questionHi.trim() ? parsed.questionHi.trim() : null;
    }
    if (parsed.options !== undefined) data.optionsJson = JSON.stringify(parsed.options);
    if (parsed.correctOption !== undefined) {
      data.correctOption = parsed.correctOption;
      // Invalidate stale AI explanation cache when the answer key changes
      if (parsed.correctOption !== existing.correctOption) {
        data.aiExplanationCache = null;
        data.aiShortTrickCache = null;
      }
    }
    if (parsed.pdfSolution !== undefined) data.pdfSolution = parsed.pdfSolution;
    if (parsed.hasDiagramWarning !== undefined) {
      data.hasDiagramWarning = parsed.hasDiagramWarning;
    }

    const updated = await prisma.question.update({
      where: { id: existing.id },
      data,
    });

    // Sync existing attempt correctness if correctOption was changed
    let attempt = await prisma.questionAttempt.findUnique({
      where: {
        userId_questionId: { userId: user.id, questionId: existing.id },
      },
    });

    if (parsed.correctOption !== undefined && attempt && attempt.selectedOption) {
      const nextCorrect = parsed.correctOption
        ? attempt.selectedOption === parsed.correctOption
        : null;
      attempt = await prisma.questionAttempt.update({
        where: { id: attempt.id },
        data: { isCorrect: nextCorrect },
      });
      await recomputeTopicCounters(user.id, existing.topicSetId);
    }

    return NextResponse.json({
      question: serializeQuestion(updated, attempt),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
