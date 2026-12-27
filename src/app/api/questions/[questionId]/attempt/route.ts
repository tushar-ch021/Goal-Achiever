import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { recomputeDailyLog, recomputeTopicCounters } from "@/lib/daily-log";
import { getDateKeyForTimezone } from "@/lib/date";
import { handleApiError, HttpError } from "@/lib/errors";
import { attemptSchema, objectIdSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ questionId: string }>;
}

async function syncDailyPractice(userId: string, topicSetId: string, dateKey: string) {
  const [attemptedCount, correctCount] = await Promise.all([
    prisma.questionAttempt.count({
      where: {
        userId,
        topicSetId,
        lastDateKey: dateKey,
        selectedOption: { not: null },
      },
    }),
    prisma.questionAttempt.count({
      where: {
        userId,
        topicSetId,
        lastDateKey: dateKey,
        isCorrect: true,
      },
    }),
  ]);

  if (attemptedCount === 0) {
    await prisma.dailyPracticeEntry.deleteMany({
      where: { userId, dateKey, topicSetId },
    });
  } else {
    await prisma.dailyPracticeEntry.upsert({
      where: {
        userId_dateKey_topicSetId: { userId, dateKey, topicSetId },
      },
      create: {
        userId,
        dateKey,
        topicSetId,
        attemptedCount,
        correctCount,
      },
      update: {
        attemptedCount,
        correctCount,
      },
    });
  }

  await recomputeDailyLog(userId, dateKey);
}

export async function PUT(req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { questionId } = await context.params;
    const validId = objectIdSchema.parse(questionId);

    const question = await prisma.question.findFirst({
      where: { id: validId, userId: user.id },
      select: {
        id: true,
        topicSetId: true,
        orderIndex: true,
        correctOption: true,
      },
    });
    if (!question) {
      throw new HttpError(404, "Question not found.");
    }

    const body = await req.json();
    const parsed = attemptSchema.parse(body);
    const activeDateKey = parsed.dateKey ?? getDateKeyForTimezone(user.timezone);

    const existing = await prisma.questionAttempt.findUnique({
      where: {
        userId_questionId: { userId: user.id, questionId: question.id },
      },
    });

    const previousDateKey = existing?.lastDateKey ?? null;
    const nextSelected =
      parsed.selectedOption !== undefined
        ? parsed.selectedOption
        : existing?.selectedOption ?? null;

    const nextIsCorrect =
      nextSelected && question.correctOption
        ? nextSelected === question.correctOption
        : nextSelected === null
          ? null
          : existing?.isCorrect ?? null;

    const nextReview =
      parsed.isMarkedForReview !== undefined
        ? parsed.isMarkedForReview
        : existing?.isMarkedForReview ?? false;

    const nextBookmark =
      parsed.isBookmarked !== undefined
        ? parsed.isBookmarked
        : existing?.isBookmarked ?? false;

    const nextNote =
      parsed.userNote !== undefined ? parsed.userNote : existing?.userNote ?? null;

    const updateDateKey =
      parsed.selectedOption !== undefined ? activeDateKey : existing?.lastDateKey ?? null;

    const attempt = await prisma.questionAttempt.upsert({
      where: {
        userId_questionId: { userId: user.id, questionId: question.id },
      },
      create: {
        userId: user.id,
        questionId: question.id,
        topicSetId: question.topicSetId,
        selectedOption: nextSelected,
        isCorrect: nextIsCorrect,
        isMarkedForReview: nextReview,
        isBookmarked: nextBookmark,
        userNote: nextNote,
        lastDateKey: nextSelected ? activeDateKey : null,
      },
      update: {
        selectedOption: nextSelected,
        isCorrect: nextIsCorrect,
        isMarkedForReview: nextReview,
        isBookmarked: nextBookmark,
        userNote: nextNote,
        lastDateKey: nextSelected ? updateDateKey : null,
      },
    });

    if (parsed.selectedOption !== undefined) {
      await prisma.topicSet.updateMany({
        where: { id: question.topicSetId, userId: user.id },
        data: {
          lastPracticedAt: new Date(),
          lastSolvedOrderIndex: question.orderIndex,
        },
      });
      await recomputeTopicCounters(user.id, question.topicSetId);
      await syncDailyPractice(user.id, question.topicSetId, activeDateKey);
      if (previousDateKey && previousDateKey !== activeDateKey) {
        await syncDailyPractice(user.id, question.topicSetId, previousDateKey);
      }
    }

    const topicStats = await prisma.topicSet.findFirst({
      where: { id: question.topicSetId, userId: user.id },
      select: {
        totalQuestions: true,
        solvedQuestionsCount: true,
        correctQuestionsCount: true,
        lastSolvedOrderIndex: true,
        lastPracticedAt: true,
      },
    });

    return NextResponse.json({
      attempt: {
        selectedOption: attempt.selectedOption,
        isCorrect: attempt.isCorrect,
        isMarkedForReview: attempt.isMarkedForReview,
        isBookmarked: attempt.isBookmarked,
        userNote: attempt.userNote,
        updatedAt: attempt.updatedAt.toISOString(),
      },
      topicStats,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
