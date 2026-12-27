import { prisma } from "./db";

export async function recomputeDailyLog(userId: string, dateKey: string) {
  const [totalTasks, completedTasks, practiceEntries] = await Promise.all([
    prisma.todoItem.count({
      where: { userId, dateKey },
    }),
    prisma.todoItem.count({
      where: { userId, dateKey, isCompleted: true },
    }),
    prisma.dailyPracticeEntry.findMany({
      where: { userId, dateKey },
      select: { attemptedCount: true },
    }),
  ]);

  const questionsSolvedCount = practiceEntries.reduce(
    (sum, entry) => sum + entry.attemptedCount,
    0
  );
  const allCompleted = totalTasks > 0 && completedTasks === totalTasks;

  return prisma.dailyLog.upsert({
    where: {
      userId_dateKey: { userId, dateKey },
    },
    create: {
      userId,
      dateKey,
      totalTasks,
      completedTasks,
      allCompleted,
      questionsSolvedCount,
    },
    update: {
      totalTasks,
      completedTasks,
      allCompleted,
      questionsSolvedCount,
    },
  });
}

export async function recomputeTopicCounters(userId: string, topicSetId: string) {
  const [totalQuestions, solvedQuestionsCount, correctQuestionsCount] = await Promise.all([
    prisma.question.count({
      where: { userId, topicSetId },
    }),
    prisma.questionAttempt.count({
      where: {
        userId,
        topicSetId,
        selectedOption: { not: null },
      },
    }),
    prisma.questionAttempt.count({
      where: {
        userId,
        topicSetId,
        isCorrect: true,
      },
    }),
  ]);

  return prisma.topicSet.updateMany({
    where: { id: topicSetId, userId },
    data: {
      totalQuestions,
      solvedQuestionsCount,
      correctQuestionsCount,
    },
  });
}
