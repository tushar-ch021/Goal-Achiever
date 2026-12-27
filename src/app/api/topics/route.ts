import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { serializeTopicSummary } from "@/lib/serializers";

export async function GET() {
  try {
    const user = await requireApiUser();
    const topics = await prisma.topicSet.findMany({
      where: { userId: user.id },
      orderBy: [{ lastPracticedAt: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({
      topics: topics.map(serializeTopicSummary),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
