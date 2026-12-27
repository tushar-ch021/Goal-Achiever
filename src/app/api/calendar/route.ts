import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { buildMonthGrid, getDateKeyForTimezone, getMonthKey } from "@/lib/date";
import { handleApiError } from "@/lib/errors";
import { monthKeySchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(req.url);
    const rawMonth = searchParams.get("month");
    const todayKey = getDateKeyForTimezone(user.timezone);
    const monthKey = rawMonth ? monthKeySchema.parse(rawMonth) : getMonthKey(todayKey);

    const grid = buildMonthGrid(monthKey);
    const startKey = grid[0].dateKey;
    const endKey = grid[grid.length - 1].dateKey;

    const logs = await prisma.dailyLog.findMany({
      where: {
        userId: user.id,
        dateKey: {
          gte: startKey,
          lte: endKey,
        },
      },
      select: {
        dateKey: true,
        totalTasks: true,
        completedTasks: true,
        allCompleted: true,
        questionsSolvedCount: true,
      },
    });

    const logsByDate: Record<
      string,
      {
        dateKey: string;
        totalTasks: number;
        completedTasks: number;
        allCompleted: boolean;
        questionsSolvedCount: number;
      }
    > = {};

    for (const log of logs) {
      logsByDate[log.dateKey] = log;
    }

    return NextResponse.json({
      monthKey,
      todayKey,
      startKey,
      endKey,
      logs: logsByDate,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
