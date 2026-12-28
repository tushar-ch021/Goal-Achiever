import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/errors";
import { serializeGoal } from "@/lib/serializers";
import { objectIdSchema, updateGoalSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const validId = objectIdSchema.parse(id);

    const existing = await prisma.goal.findFirst({
      where: { id: validId, userId: user.id },
    });
    if (!existing) {
      throw new HttpError(404, "Goal not found.");
    }

    const body = await req.json();
    const parsed = updateGoalSchema.parse(body);

    const data: Record<string, unknown> = {};
    if (parsed.title !== undefined) data.title = parsed.title;
    if (parsed.targetLabel !== undefined) {
      data.targetLabel = parsed.targetLabel ? parsed.targetLabel.trim() || null : null;
    }
    if (parsed.isCompleted !== undefined) {
      data.isCompleted = parsed.isCompleted;
      data.completedAt = parsed.isCompleted ? new Date() : null;
    }

    const updated = await prisma.goal.update({
      where: { id: existing.id },
      data,
    });

    return NextResponse.json({ goal: serializeGoal(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const validId = objectIdSchema.parse(id);

    const existing = await prisma.goal.findFirst({
      where: { id: validId, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      throw new HttpError(404, "Goal not found.");
    }

    await prisma.goal.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
