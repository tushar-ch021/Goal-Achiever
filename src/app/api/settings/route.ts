import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { settingsSchema } from "@/lib/validators";

export async function PATCH(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const parsed = settingsSchema.parse(body);

    const data: Record<string, string> = {};
    if (parsed.name) data.name = parsed.name;
    if (parsed.timezone) data.timezone = parsed.timezone;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        timezone: true,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
