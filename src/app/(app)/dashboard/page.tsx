import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/auth";
import {
  buildMonthGrid,
  getDateKeyForTimezone,
  getMonthKey,
  getWeekStartKey,
  shiftDateKey,
} from "@/lib/date";
import { serializeGoal, serializeTodo, serializeTopicSummary } from "@/lib/serializers";
import type { DailyLogSummary } from "@/lib/types";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const todayKey = getDateKeyForTimezone(user.timezone);
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const monthKey = getMonthKey(todayKey);
  const weekKey = getWeekStartKey(todayKey);
  const grid = buildMonthGrid(monthKey);
  const monthStart = grid[0].dateKey;
  const monthEnd = grid[grid.length - 1].dateKey;
  const heatmapStart = shiftDateKey(todayKey, -83); // 12 weeks (84 days inclusive)
  const earliestNeeded = monthStart < heatmapStart ? monthStart : heatmapStart;

  const [todos, monthGoals, weekGoals, rangeLogs, yesterdayUnfinished, allTopics] =
    await Promise.all([
      prisma.todoItem.findMany({
        where: { userId: user.id, dateKey: todayKey },
        orderBy: [{ isCompleted: "asc" }, { createdAt: "asc" }],
      }),
      prisma.goal.findMany({
        where: { userId: user.id, scope: "month", periodKey: monthKey },
        orderBy: [{ isCompleted: "asc" }, { createdAt: "asc" }],
      }),
      prisma.goal.findMany({
        where: { userId: user.id, scope: "week", periodKey: weekKey },
        orderBy: [{ isCompleted: "asc" }, { createdAt: "asc" }],
      }),
      prisma.dailyLog.findMany({
        where: {
          userId: user.id,
          dateKey: { gte: earliestNeeded, lte: monthEnd > todayKey ? monthEnd : todayKey },
        },
        select: {
          dateKey: true,
          totalTasks: true,
          completedTasks: true,
          allCompleted: true,
          questionsSolvedCount: true,
        },
      }),
      prisma.todoItem.count({
        where: { userId: user.id, dateKey: yesterdayKey, isCompleted: false },
      }),
      prisma.topicSet.findMany({
        where: { userId: user.id },
        orderBy: [{ lastPracticedAt: "desc" }, { createdAt: "desc" }],
      }),
    ]);

  const initialLogs: Record<string, DailyLogSummary> = {};
  for (const log of rangeLogs) {
    initialLogs[log.dateKey] = log;
  }

  const totalQuestionsAcrossLibrary = allTopics.reduce(
    (sum, t) => sum + t.totalQuestions,
    0
  );
  const totalSolvedAcrossLibrary = allTopics.reduce(
    (sum, t) => sum + t.solvedQuestionsCount,
    0
  );
  const totalCorrectAcrossLibrary = allTopics.reduce(
    (sum, t) => sum + t.correctQuestionsCount,
    0
  );

  return (
    <DashboardClient
      userName={user.name}
      todayKey={todayKey}
      yesterdayKey={yesterdayKey}
      initialTodos={todos.map(serializeTodo)}
      initialMonthGoals={monthGoals.map(serializeGoal)}
      initialWeekGoals={weekGoals.map(serializeGoal)}
      initialLogs={initialLogs}
      initialYesterdayUnfinished={yesterdayUnfinished}
      initialTopics={allTopics.map(serializeTopicSummary)}
      libraryTotals={{
        topicCount: allTopics.length,
        totalQuestions: totalQuestionsAcrossLibrary,
        totalSolved: totalSolvedAcrossLibrary,
        totalCorrect: totalCorrectAcrossLibrary,
      }}
    />
  );
}
