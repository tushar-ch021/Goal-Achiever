import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import {
  VOCAB_PRODIGY_BOOK,
  getBookSectionBySlug,
} from "@/lib/books/vocab-prodigy";
import {
  getBookPageDimensions,
  isBookExtracted,
} from "@/lib/books/page-dimensions";
import { loadCompiledChapter } from "@/lib/books/content-loader";
import { BookContentClient } from "@/components/books/book-content-client";
import { BookReaderClient } from "@/components/books/book-reader-client";

export const dynamic = "force-dynamic";

export default async function VocabProdigyChapterPage({
  params,
}: {
  params: Promise<{ chapterSlug: string }>;
}) {
  await requirePageUser();

  const { chapterSlug } = await params;
  const chapter = getBookSectionBySlug(VOCAB_PRODIGY_BOOK, chapterSlug);
  if (!chapter) {
    notFound();
  }

  const hasScans = isBookExtracted(VOCAB_PRODIGY_BOOK.id);

  // Serve real structured book text for all 15 chapters once compiled!
  if (chapter.chapterNumber !== null) {
    const compiled = loadCompiledChapter(
      VOCAB_PRODIGY_BOOK.id,
      chapter.chapterNumber
    );
    if (compiled && compiled.transcribedPages > 0) {
      return <BookContentClient data={compiled} hasScans={hasScans} />;
    }
  }

  // Fallback for Cover/Title/Index/Back Cover or chapters still awaiting transcription
  const pageDimensions = getBookPageDimensions(
    VOCAB_PRODIGY_BOOK.id,
    chapter.pdfStart,
    chapter.pdfEnd
  );

  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-[var(--fg-muted)]">
          Loading chapter...
        </div>
      }
    >
      <BookReaderClient
        chapterSlug={chapter.slug}
        extracted={hasScans}
        pageDimensions={pageDimensions}
      />
    </Suspense>
  );
}
