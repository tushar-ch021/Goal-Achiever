import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { recomputeDailyLog } from "@/lib/daily-log";
import { getDateKeyForTimezone } from "@/lib/date";
import { handleApiError } from "@/lib/errors";
import { serializeTodo } from "@/lib/serializers";
import { createTodoSchema, dateKeySchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(req.url);
    const rawDate = searchParams.get("dateKey");
    const dateKey = rawDate
      ? dateKeySchema.parse(rawDate)
      : getDateKeyForTimezone(user.timezone);

    const [todos, log] = await Promise.all([
      prisma.todoItem.findMany({
        where: { userId: user.id, dateKey },
        orderBy: [{ isCompleted: "asc" }, { createdAt: "asc" }],
      }),
      prisma.dailyLog.findUnique({
        where: { userId_dateKey: { userId: user.id, dateKey } },
      }),
    ]);

    return NextResponse.json({
      dateKey,
      todos: todos.map(serializeTodo),
      summary: {
        dateKey,
        totalTasks: log?.totalTasks ?? todos.length,
        completedTasks: log?.completedTasks ?? todos.filter((t) => t.isCompleted).length,
        allCompleted:
          log?.allCompleted ?? (todos.length > 0 && todos.every((t) => t.isCompleted)),
        questionsSolvedCount: log?.questionsSolvedCount ?? 0,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const parsed = createTodoSchema.parse(body);

    const item = await prisma.todoItem.create({
      data: {
        userId: user.id,
        dateKey: parsed.dateKey,
        title: parsed.title,
        tag: parsed.tag ? parsed.tag.trim() || null : null,
        targetLabel: parsed.targetLabel ? parsed.targetLabel.trim() || null : null,
        priority: parsed.priority,
        isCompleted: false,
      },
    });

    const dailyLog = await recomputeDailyLog(user.id, parsed.dateKey);

    return NextResponse.json(
      {
        todo: serializeTodo(item),
        summary: {
          dateKey: dailyLog.dateKey,
          totalTasks: dailyLog.totalTasks,
          completedTasks: dailyLog.completedTasks,
          allCompleted: dailyLog.allCompleted,
          questionsSolvedCount: dailyLog.questionsSolvedCount,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
