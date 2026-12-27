import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { getDateKeyForTimezone, shiftDateKey } from "@/lib/date";
import { handleApiError } from "@/lib/errors";
import { serializeTodo } from "@/lib/serializers";
import { dateKeySchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(req.url);
    const rawDate = searchParams.get("dateKey");

    if (rawDate) {
      const dateKey = dateKeySchema.parse(rawDate);
      const [todos, log, practiceRows] = await Promise.all([
        prisma.todoItem.findMany({
          where: { userId: user.id, dateKey },
          orderBy: [{ isCompleted: "asc" }, { createdAt: "asc" }],
        }),
        prisma.dailyLog.findUnique({
          where: { userId_dateKey: { userId: user.id, dateKey } },
        }),
        prisma.dailyPracticeEntry.findMany({
          where: { userId: user.id, dateKey },
          include: {
            topicSet: {
              select: { id: true, title: true },
            },
          },
          orderBy: { updatedAt: "desc" },
        }),
      ]);

      return NextResponse.json({
        dateKey,
        summary: {
          dateKey,
          totalTasks: log?.totalTasks ?? todos.length,
          completedTasks: log?.completedTasks ?? todos.filter((t) => t.isCompleted).length,
          allCompleted:
            log?.allCompleted ?? (todos.length > 0 && todos.every((t) => t.isCompleted)),
          questionsSolvedCount:
            log?.questionsSolvedCount ??
            practiceRows.reduce((s, r) => s + r.attemptedCount, 0),
        },
        todos: todos.map(serializeTodo),
        practice: practiceRows.map((row) => ({
          topicSetId: row.topicSetId,
          topicTitle: row.topicSet.title,
          attemptedCount: row.attemptedCount,
          correctCount: row.correctCount,
        })),
      });
    }

    const daysParam = Number.parseInt(searchParams.get("days") || "30", 10);
    const days = Number.isFinite(daysParam) ? Math.min(Math.max(daysParam, 7), 180) : 30;
    const todayKey = getDateKeyForTimezone(user.timezone);
    const earliestKey = shiftDateKey(todayKey, -days);

    const logs = await prisma.dailyLog.findMany({
      where: {
        userId: user.id,
        dateKey: {
          gte: earliestKey,
          lte: todayKey,
        },
        OR: [{ totalTasks: { gt: 0 } }, { questionsSolvedCount: { gt: 0 } }],
      },
      orderBy: { dateKey: "desc" },
    });

    return NextResponse.json({
      todayKey,
      days: logs.map((l) => ({
        dateKey: l.dateKey,
        totalTasks: l.totalTasks,
        completedTasks: l.completedTasks,
        allCompleted: l.allCompleted,
        questionsSolvedCount: l.questionsSolvedCount,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
