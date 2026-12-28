import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import {
  getDateKeyForTimezone,
  getMonthKey,
  getWeekStartKey,
  isValidDateKey,
  isValidMonthKey,
} from "@/lib/date";
import { handleApiError, HttpError } from "@/lib/errors";
import { serializeGoal } from "@/lib/serializers";
import { createGoalSchema, goalScopeSchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(req.url);
    const scope = goalScopeSchema.parse(searchParams.get("scope") ?? "month");
    const rawPeriod = searchParams.get("periodKey")?.trim();
    const todayKey = getDateKeyForTimezone(user.timezone);

    let periodKey: string;
    if (scope === "month") {
      periodKey = rawPeriod || getMonthKey(todayKey);
      if (!isValidMonthKey(periodKey)) {
        throw new HttpError(400, "Month must be in valid YYYY-MM format.");
      }
    } else {
      const baseDate = rawPeriod || todayKey;
      if (!isValidDateKey(baseDate)) {
        throw new HttpError(400, "Week must be in valid YYYY-MM-DD format.");
      }
      periodKey = getWeekStartKey(baseDate);
    }

    const goals = await prisma.goal.findMany({
      where: { userId: user.id, scope, periodKey },
      orderBy: [{ isCompleted: "asc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({
      scope,
      periodKey,
      goals: goals.map(serializeGoal),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const parsed = createGoalSchema.parse(body);

    const periodKey =
      parsed.scope === "week" ? getWeekStartKey(parsed.periodKey) : parsed.periodKey;

    const item = await prisma.goal.create({
      data: {
        userId: user.id,
        scope: parsed.scope,
        periodKey,
        title: parsed.title,
        targetLabel: parsed.targetLabel ? parsed.targetLabel.trim() || null : null,
        isCompleted: false,
      },
    });

    return NextResponse.json({ goal: serializeGoal(item) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
