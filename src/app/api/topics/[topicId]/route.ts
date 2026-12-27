import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/errors";
import {
  parseConceptNotes,
  parseExtractionProgress,
  serializeQuestion,
  serializeTopicSummary,
} from "@/lib/serializers";
import { objectIdSchema, topicRenameSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ topicId: string }>;
}

export async function GET(_req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { topicId } = await context.params;
    const validId = objectIdSchema.parse(topicId);

    const topic = await prisma.topicSet.findFirst({
      where: { id: validId, userId: user.id },
    });
    if (!topic) {
      throw new HttpError(404, "Topic set not found.");
    }

    const [questions, attempts] = await Promise.all([
      prisma.question.findMany({
        where: { topicSetId: topic.id, userId: user.id },
        orderBy: { orderIndex: "asc" },
      }),
      prisma.questionAttempt.findMany({
        where: { topicSetId: topic.id, userId: user.id },
      }),
    ]);

    const attemptMap = new Map(attempts.map((a) => [a.questionId, a]));

    return NextResponse.json({
      topic: {
        ...serializeTopicSummary(topic),
        conceptNotes: parseConceptNotes(topic.conceptNotesJson),
        extractionProgress: parseExtractionProgress(topic.extractionProgressJson),
        questions: questions.map((q) => serializeQuestion(q, attemptMap.get(q.id))),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { topicId } = await context.params;
    const validId = objectIdSchema.parse(topicId);

    const existing = await prisma.topicSet.findFirst({
      where: { id: validId, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      throw new HttpError(404, "Topic set not found.");
    }

    const body = await req.json();
    const parsed = topicRenameSchema.parse(body);

    const updated = await prisma.topicSet.update({
      where: { id: existing.id },
      data: { title: parsed.title },
    });

    return NextResponse.json({ topic: serializeTopicSummary(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { topicId } = await context.params;
    const validId = objectIdSchema.parse(topicId);

    const existing = await prisma.topicSet.findFirst({
      where: { id: validId, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      throw new HttpError(404, "Topic set not found.");
    }

    const questionIds = (
      await prisma.question.findMany({
        where: { userId: user.id, topicSetId: existing.id },
        select: { id: true },
      })
    ).map((q) => q.id);

    if (questionIds.length > 0) {
      await prisma.tutorDoubt.deleteMany({
        where: { userId: user.id, questionId: { in: questionIds } },
      });
    }
    await prisma.questionAttempt.deleteMany({
      where: { userId: user.id, topicSetId: existing.id },
    });
    await prisma.dailyPracticeEntry.deleteMany({
      where: { userId: user.id, topicSetId: existing.id },
    });
    await prisma.question.deleteMany({
      where: { userId: user.id, topicSetId: existing.id },
    });
    await prisma.topicSet.deleteMany({
      where: { id: existing.id, userId: user.id },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
