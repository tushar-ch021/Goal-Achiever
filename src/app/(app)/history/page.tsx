import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/auth";
import { getDateKeyForTimezone, shiftDateKey } from "@/lib/date";
import { HistoryClient } from "@/components/history/history-client";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const user = await requirePageUser();
  const todayKey = getDateKeyForTimezone(user.timezone);
  const earliestKey = shiftDateKey(todayKey, -90);

  const logs = await prisma.dailyLog.findMany({
    where: {
      userId: user.id,
      dateKey: { gte: earliestKey, lte: todayKey },
      OR: [{ totalTasks: { gt: 0 } }, { questionsSolvedCount: { gt: 0 } }],
    },
    orderBy: { dateKey: "desc" },
  });

  return (
    <HistoryClient
      todayKey={todayKey}
      initialDays={logs.map((l) => ({
        dateKey: l.dateKey,
        totalTasks: l.totalTasks,
        completedTasks: l.completedTasks,
        allCompleted: l.allCompleted,
        questionsSolvedCount: l.questionsSolvedCount,
      }))}
    />
  );
}
