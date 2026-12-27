import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/errors";
import { parseExtractionProgress } from "@/lib/serializers";
import { objectIdSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ topicId: string }>;
}

export async function GET(_req: Request, context: RouteContext) {
  try {
    const user = await requireApiUser();
    const { topicId } = await context.params;
    const validId = objectIdSchema.parse(topicId);

    const topic = await prisma.topicSet.findFirst({
      where: { id: validId, userId: user.id },
      select: {
        id: true,
        extractionStatus: true,
        extractionError: true,
        extractionProgressJson: true,
        totalQuestions: true,
      },
    });
    if (!topic) {
      throw new HttpError(404, "Topic set not found.");
    }

    return NextResponse.json({
      id: topic.id,
      extractionStatus: topic.extractionStatus,
      extractionError: topic.extractionError,
      totalQuestions: topic.totalQuestions,
      progress: parseExtractionProgress(topic.extractionProgressJson),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
