import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/auth";
import { getDateKeyForTimezone } from "@/lib/date";
import {
  parseConceptNotes,
  parseExtractionProgress,
  serializeQuestion,
  serializeTopicSummary,
} from "@/lib/serializers";
import { objectIdSchema } from "@/lib/validators";
import { StudyClient } from "@/components/study/study-client";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ topicId: string }>;
}

export default async function StudyPage({ params }: PageProps) {
  const user = await requirePageUser();
  const { topicId } = await params;

  const valid = objectIdSchema.safeParse(topicId);
  if (!valid.success) {
    notFound();
  }

  const topic = await prisma.topicSet.findFirst({
    where: { id: valid.data, userId: user.id },
  });
  if (!topic) {
    notFound();
  }

  const [questions, attempts] = await Promise.all([
    prisma.question.findMany({
      where: { topicSetId: topic.id, userId: user.id },
      orderBy: { orderIndex: "asc" },
    }),
    prisma.questionAttempt.findMany({
      where: { topicSetId: topic.id, userId: user.id },
    }),
  ]);

  const attemptMap = new Map(attempts.map((a) => [a.questionId, a]));
  const todayKey = getDateKeyForTimezone(user.timezone);

  return (
    <StudyClient
      todayKey={todayKey}
      initialTopic={{
        ...serializeTopicSummary(topic),
        conceptNotes: parseConceptNotes(topic.conceptNotesJson),
        extractionProgress: parseExtractionProgress(topic.extractionProgressJson),
        questions: questions.map((q) => serializeQuestion(q, attemptMap.get(q.id))),
      }}
    />
  );
}
