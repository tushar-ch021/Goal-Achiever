import { requirePageUser } from "@/lib/auth";
import { VOCAB_PRODIGY_BOOK } from "@/lib/books/vocab-prodigy";
import {
  getBookPageDimensions,
  isBookExtracted,
} from "@/lib/books/page-dimensions";
import { loadCompiledSummary } from "@/lib/books/content-loader";
import { VocabIndexClient } from "@/components/books/vocab-index-client";

export const dynamic = "force-dynamic";

export default async function VocabProdigyIndexPage() {
  await requirePageUser();
  const [extracted, frontMatterDims, summary] = await Promise.all([
    isBookExtracted(VOCAB_PRODIGY_BOOK.id),
    getBookPageDimensions(VOCAB_PRODIGY_BOOK.id, 1, 3),
    loadCompiledSummary(VOCAB_PRODIGY_BOOK.id),
  ]);

  return (
    <VocabIndexClient
      extracted={extracted}
      frontMatterDims={frontMatterDims}
      summary={summary}
    />
  );
}
