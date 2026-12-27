import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { recomputeDailyLog } from "@/lib/daily-log";
import { handleApiError, HttpError } from "@/lib/errors";
import { serializeTodo } from "@/lib/serializers";
import { objectIdSchema, updateTodoSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const validId = objectIdSchema.parse(id);

    const existing = await prisma.todoItem.findFirst({
      where: { id: validId, userId: user.id },
    });
    if (!existing) {
      throw new HttpError(404, "Task not found.");
    }

    const body = await req.json();
    const parsed = updateTodoSchema.parse(body);

    const data: Record<string, unknown> = {};
    if (parsed.title !== undefined) data.title = parsed.title;
    if (parsed.tag !== undefined) data.tag = parsed.tag ? parsed.tag.trim() || null : null;
    if (parsed.targetLabel !== undefined) {
      data.targetLabel = parsed.targetLabel ? parsed.targetLabel.trim() || null : null;
    }
    if (parsed.priority !== undefined) data.priority = parsed.priority;
    if (parsed.isCompleted !== undefined) {
      data.isCompleted = parsed.isCompleted;
      data.completedAt = parsed.isCompleted ? new Date() : null;
    }

    const updated = await prisma.todoItem.update({
      where: { id: existing.id },
      data,
    });

    const dailyLog = await recomputeDailyLog(user.id, existing.dateKey);

    return NextResponse.json({
      todo: serializeTodo(updated),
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

export async function DELETE(_req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const validId = objectIdSchema.parse(id);

    const existing = await prisma.todoItem.findFirst({
      where: { id: validId, userId: user.id },
      select: { id: true, dateKey: true },
    });
    if (!existing) {
      throw new HttpError(404, "Task not found.");
    }

    await prisma.todoItem.delete({
      where: { id: existing.id },
    });

    const dailyLog = await recomputeDailyLog(user.id, existing.dateKey);

    return NextResponse.json({
      ok: true,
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
