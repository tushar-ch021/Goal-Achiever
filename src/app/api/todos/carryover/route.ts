import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { recomputeDailyLog } from "@/lib/daily-log";
import { handleApiError, HttpError } from "@/lib/errors";
import { serializeTodo } from "@/lib/serializers";
import { carryoverSchema } from "@/lib/validators";

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const { sourceDateKey, targetDateKey, includeCompleted } = carryoverSchema.parse(body);

    if (sourceDateKey === targetDateKey) {
      throw new HttpError(400, "Source and target dates must be different.");
    }

    const [sourceItems, existingTarget] = await Promise.all([
      prisma.todoItem.findMany({
        where: includeCompleted
          ? { userId: user.id, dateKey: sourceDateKey }
          : { userId: user.id, dateKey: sourceDateKey, isCompleted: false },
        orderBy: { createdAt: "asc" },
      }),
      prisma.todoItem.findMany({
        where: { userId: user.id, dateKey: targetDateKey },
        select: { title: true },
      }),
    ]);

    const existingTitles = new Set(existingTarget.map((t) => t.title.trim().toLowerCase()));
    const toCreate = sourceItems.filter(
      (t) => !existingTitles.has(t.title.trim().toLowerCase())
    );

    const created = [];
    for (const item of toCreate) {
      const copy = await prisma.todoItem.create({
        data: {
          userId: user.id,
          dateKey: targetDateKey,
          title: item.title,
          tag: item.tag,
          targetLabel: item.targetLabel,
          priority: item.priority,
          isCompleted: false,
          carriedFromDateKey: includeCompleted ? null : sourceDateKey,
        },
      });
      created.push(serializeTodo(copy));
    }

    const dailyLog = await recomputeDailyLog(user.id, targetDateKey);

    return NextResponse.json({
      carriedCount: created.length,
      skippedCount: sourceItems.length - created.length,
      sourceCount: sourceItems.length,
      todos: created,
      summary: {
        dateKey: dailyLog.dateKey,
        totalTasks: dailyLog.totalTasks,
        completedTasks: dailyLog.completedTasks,
        allCompleted: dailyLog.allCompleted,
        questionsSolvedCount: dailyLog.questionsSolvedCount,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
