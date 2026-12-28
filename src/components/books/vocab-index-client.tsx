"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookOpen,
  Info,
  Loader2,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { VOCAB_PRODIGY_BOOK } from "@/lib/books/vocab-prodigy";
import type { BookContentSummary } from "@/lib/books/content-types";
import type { BookSearchResult } from "@/lib/books/content-loader";
import { Button, Input, cn } from "@/components/ui/primitives";

interface BookProgressMap {
  [slug: string]: {
    pdfPage: number;
    pageInChapter: number;
    updatedAt: number;
  };
}

const PROGRESS_KEY = "ga_book_progress_vocab-prodigy";

interface VocabIndexClientProps {
  extracted: boolean;
  frontMatterDims: Record<number, [number, number]>;
  summary: BookContentSummary | null;
}

export function VocabIndexClient({
  extracted,
  frontMatterDims,
  summary,
}: VocabIndexClientProps) {
  const book = VOCAB_PRODIGY_BOOK;
  const [chapterFilter, setChapterFilter] = useState("");
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchResults, setSearchResults] = useState<BookSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [previewPage, setPreviewPage] = useState<1 | 2 | 3>(3);
  const [showFrontPreview, setShowFrontPreview] = useState(false);
  const [progress, setProgress] = useState<BookProgressMap>({});

  useEffect(() => {
    try {
      const p = localStorage.getItem(PROGRESS_KEY);
      if (p) setProgress(JSON.parse(p) as BookProgressMap);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Debounced whole-book search across all 15 chapters
  useEffect(() => {
    const q = globalQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/books/${book.id}/search?q=${encodeURIComponent(q)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const json = (await res.json()) as { results: BookSearchResult[] };
        setSearchResults(json.results ?? []);
      } catch {
        // ignore abort
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [globalQuery, book.id]);

  const summaryBySlug = useMemo(() => {
    const map = new Map<string, BookContentSummary["chapters"][number]>();
    for (const c of summary?.chapters ?? []) map.set(c.slug, c);
    return map;
  }, [summary]);

  const resumeTarget = useMemo(() => {
    const entries = Object.entries(progress);
    if (entries.length === 0) return null;
    entries.sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0));
    const [slug, data] = entries[0];
    const chapter =
      slug === book.frontMatter.slug
        ? book.frontMatter
        : slug === book.backCover.slug
          ? book.backCover
          : book.chapters.find((c) => c.slug === slug);
    if (!chapter) return null;
    return { chapter, data };
  }, [progress, book]);

  const filteredChapters = useMemo(() => {
    const q = chapterFilter.trim().toLowerCase();
    if (!q) return book.chapters;
    return book.chapters.filter(
      (ch) =>
        String(ch.chapterNumber).includes(q) ||
        ch.title.toLowerCase().includes(q) ||
        ch.shortTitle.toLowerCase().includes(q) ||
        ch.summary.toLowerCase().includes(q)
    );
  }, [chapterFilter, book.chapters]);

  const previewDims = frontMatterDims[previewPage] ?? [830, 1278];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Book Hero Header */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 card-elevated space-y-4">
        <div className="flex flex-col sm:flex-row gap-5">
          <button
            type="button"
            onClick={() => {
              setPreviewPage(1);
              setShowFrontPreview(true);
            }}
            className="w-24 sm:w-28 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] cursor-pointer hover:border-[var(--border-strong)] transition-colors self-start"
            title="Preview book cover"
          >
            {extracted ? (
              <img
                src={`/api/books/${book.id}/pages/1`}
                alt="Vocab Prodigy cover"
                className="w-full h-auto block"
              />
            ) : (
              <div className="aspect-[3/4] flex items-center justify-center text-[var(--fg-subtle)]">
                <BookOpen className="h-7 w-7" />
              </div>
            )}
          </button>

          <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-md border border-[var(--accent-border)] bg-[var(--accent-bg)] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  {book.subject}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--fg-muted)]">
                  <ShieldCheck className="h-3 w-3 text-[var(--accent)]" />
                  {summary
                    ? `Digitized Text · ${summary.totalTranscribedPages}/${summary.totalExpectedPages} pages`
                    : "Digitizing..."}
                </span>
                <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                  ISBN {book.isbn}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--fg)]">
                {book.title}
              </h1>
              <p className="text-sm text-[var(--fg-muted)] leading-relaxed max-w-2xl">
                Full structured book content across all{" "}
                <span className="font-medium text-[var(--fg)]">15 chapters</span>{" "}
                — searchable, selectable, dark/light-mode native typography (not
                scanned images). Every entry links discreetly to its original
                scan reference so you can double-check any publisher typo.
              </p>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[var(--fg-muted)]">
                <span>
                  <strong className="font-mono-num text-[var(--fg)]">15</strong>{" "}
                  Chapters
                </span>
                {summary && (
                  <span>
                    <strong className="font-mono-num text-[var(--fg)]">
                      {summary.totalItems.toLocaleString()}
                    </strong>{" "}
                    Structured Entries
                  </span>
                )}
                <span>
                  <strong className="font-mono-num text-[var(--fg)]">
                    {book.totalPdfPages}
                  </strong>{" "}
                  Source Pages
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {resumeTarget ? (
                <Link href={`${book.basePath}/${resumeTarget.chapter.slug}`}>
                  <Button variant="primary" size="md">
                    <BookOpen className="h-4 w-4" />
                    <span>
                      Continue{" "}
                      {resumeTarget.chapter.chapterNumber
                        ? `Ch ${resumeTarget.chapter.chapterNumber}`
                        : resumeTarget.chapter.shortTitle}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              ) : (
                <Link href={`${book.basePath}/chapter-1`}>
                  <Button variant="primary" size="md">
                    <BookOpen className="h-4 w-4" />
                    <span>Open Chapter 1</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              )}

              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setPreviewPage(3);
                  setShowFrontPreview((v) => !v);
                }}
              >
                {showFrontPreview ? "Hide Index Scan" : "Original Index Scan"}
              </Button>
            </div>
          </div>
        </div>

        {/* Whole-Book Instant Search Bar */}
        {summary && summary.totalTranscribedPages > 0 && (
          <div className="border-t border-[var(--border)] pt-4 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--fg-subtle)]" />
              <Input
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search any word, root, Hindi meaning, idiom, phrasal verb, or preposition across the entire book..."
                className="h-10 pl-9 pr-9 text-sm"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => setGlobalQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {searching && (
              <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)] px-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Searching all 15 chapters...
              </div>
            )}

            {!searching && globalQuery.trim().length >= 2 && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] max-h-80 overflow-y-auto divide-y divide-[var(--border)]">
                {searchResults.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-[var(--fg-muted)]">
                    No matches across digitized chapters for &ldquo;{globalQuery}&rdquo;.
                  </div>
                ) : (
                  searchResults.map((hit, i) => (
                    <Link
                      key={`${hit.chapterSlug}-${hit.pdfPage}-${i}`}
                      href={`${book.basePath}/${hit.chapterSlug}`}
                      className="block px-4 py-2.5 hover:bg-[var(--surface-hover)]/70 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--fg)] truncate">
                          {hit.heading}
                        </span>
                        <span className="font-mono-num text-[10.5px] rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[var(--fg-muted)] shrink-0">
                          Ch {hit.chapterNumber}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--fg-muted)] mt-0.5 line-clamp-2 font-hindi">
                        {hit.snippet}
                      </p>
                    </Link>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Optional inline preview of cover / title / original index */}
      {showFrontPreview && extracted && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3 card-elevated">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {([1, 2, 3] as const).map((p) => (
                <Button
                  key={p}
                  size="sm"
                  variant={previewPage === p ? "primary" : "secondary"}
                  onClick={() => setPreviewPage(p)}
                >
                  {p === 1 ? "Cover" : p === 2 ? "Title Page" : "Index Page"}
                </Button>
              ))}
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowFrontPreview(false)}
            >
              Close
            </Button>
          </div>
          <div
            className="mx-auto max-w-2xl overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]"
            style={{ aspectRatio: `${previewDims[0]} / ${previewDims[1]}` }}
          >
            <img
              src={`/api/books/${book.id}/pages/${previewPage}`}
              alt={`Book front matter page ${previewPage}`}
              className="w-full h-full object-contain block"
            />
          </div>
        </section>
      )}

      {/* 15-Chapter Directory */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden card-elevated">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--fg)]">
              All 15 Chapters (Exact Book Index)
            </h2>
            <p className="text-xs text-[var(--fg-muted)] mt-0.5">
              Open any chapter to read, search, and copy its full structured content.
            </p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--fg-subtle)]" />
            <Input
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              placeholder="Filter chapter list..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {filteredChapters.map((chapter) => {
            const stat = summaryBySlug.get(chapter.slug);
            const hasWarning = chapter.notes?.some((n) => n.severity === "warning");

            return (
              <Link
                key={chapter.slug}
                href={`${book.basePath}/${chapter.slug}`}
                className="group flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-5 py-3.5 hover:bg-[var(--surface-hover)]/60 transition-colors"
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span className="font-mono-num text-xs font-semibold text-[var(--fg-subtle)] group-hover:text-[var(--accent-text)] w-7 shrink-0 pt-0.5">
                    {String(chapter.chapterNumber).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[var(--fg)]">
                        {chapter.title}
                      </span>
                      {chapter.badge && (
                        <span
                          className={cn(
                            "inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium border",
                            hasWarning
                              ? "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn)]"
                              : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-muted)]"
                          )}
                        >
                          {chapter.badge}
                        </span>
                      )}
                      {stat && stat.transcribedPages === stat.expectedPages && (
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-text)]">
                          <Bookmark className="h-2.5 w-2.5" />
                          {stat.itemCount.toLocaleString()} entries
                        </span>
                      )}
                      {stat && stat.transcribedPages < stat.expectedPages && (
                        <span className="inline-flex items-center rounded border border-[var(--warn-border)] bg-[var(--warn-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--warn)]">
                          {stat.transcribedPages}/{stat.expectedPages} pages
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--fg-muted)] mt-0.5 leading-snug">
                      {chapter.summary}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 pl-10 sm:pl-0 shrink-0 text-xs">
                  <div className="text-left sm:text-right">
                    <div className="font-mono-num text-[var(--fg)] font-medium">
                      {chapter.printedPageLabel}
                    </div>
                    <div className="font-mono-num text-[10.5px] text-[var(--fg-subtle)]">
                      {chapter.pageCount} pages
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[var(--fg-subtle)] group-hover:text-[var(--fg)] group-hover:translate-x-0.5 transition-all" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Source-PDF Audit Notes */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 card-elevated">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-[var(--fg-subtle)]" />
          <h2 className="text-sm font-semibold text-[var(--fg)]">
            Verified Source-PDF Audit Notes
          </h2>
        </div>
        <div className="space-y-2">
          {book.auditNotes.map((note) => (
            <div
              key={note.chapterLabel}
              className={cn(
                "rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed flex items-start gap-2.5",
                note.severity === "warning"
                  ? "border-[var(--warn-border)] bg-[var(--warn-bg)]/60 text-[var(--warn)]"
                  : "border-[var(--border)] bg-[var(--surface-muted)]/50 text-[var(--fg-muted)]"
              )}
            >
              {note.severity === "warning" ? (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              ) : (
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--fg-subtle)]" />
              )}
              <div>
                <span className="font-semibold text-[var(--fg)]">
                  {note.chapterLabel}:
                </span>{" "}
                <span className={note.severity === "warning" ? "text-[var(--fg)]" : ""}>
                  {note.text}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
