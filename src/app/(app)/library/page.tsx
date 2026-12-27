import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/auth";
import { serializeTopicSummary } from "@/lib/serializers";
import { LibraryClient } from "@/components/library/library-client";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const user = await requirePageUser();

  const topics = await prisma.topicSet.findMany({
    where: { userId: user.id },
    orderBy: [{ lastPracticedAt: "desc" }, { createdAt: "desc" }],
  });

  return <LibraryClient initialTopics={topics.map(serializeTopicSummary)} />;
}
