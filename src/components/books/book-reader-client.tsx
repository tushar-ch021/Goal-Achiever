"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Info,
  List,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  ScrollText,
  Square,
} from "lucide-react";
import {
  VOCAB_PRODIGY_BOOK,
  getAdjacentSections,
  getBookSectionBySlug,
} from "@/lib/books/vocab-prodigy";
import { useAppSidebar } from "@/components/app-shell";
import { Button, cn } from "@/components/ui/primitives";

type ViewMode = "scroll" | "single";
type ToneMode = "original" | "warm" | "night";

const ZOOM_STEPS = [75, 90, 100, 115, 130, 150, 175];
const PROGRESS_KEY = "ga_book_progress_vocab-prodigy";
const BOOKMARKS_KEY = "ga_book_bookmarks_vocab-prodigy";
const PREFS_KEY = "ga_book_reader_prefs";

interface BookReaderClientProps {
  chapterSlug: string;
  extracted: boolean;
  pageDimensions: Record<number, [number, number]>;
}

export function BookReaderClient({
  chapterSlug,
  extracted,
  pageDimensions,
}: BookReaderClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { desktopCollapsed, toggleDesktopSidebar } = useAppSidebar();

  const book = VOCAB_PRODIGY_BOOK;
  const chapter = getBookSectionBySlug(book, chapterSlug);
  const { prev: prevSection, next: nextSection } = getAdjacentSections(
    book,
    chapterSlug
  );

  const pages = useMemo(() => {
    if (!chapter) return [];
    const list: number[] = [];
    for (let p = chapter.pdfStart; p <= chapter.pdfEnd; p++) list.push(p);
    return list;
  }, [chapter]);

  const [viewMode, setViewMode] = useState<ViewMode>("scroll");
  const [zoomMode, setZoomMode] = useState<"fit" | number>("fit");
  const [tone, setTone] = useState<ToneMode>("original");
  const [activePdfPage, setActivePdfPage] = useState<number>(
    chapter?.pdfStart ?? 1
  );
  const [jumpValue, setJumpValue] = useState("1");
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [showBookmarksMenu, setShowBookmarksMenu] = useState(false);
  const [failedPages, setFailedPages] = useState<Record<number, number>>({});

  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const didInitialScrollRef = useRef(false);

  // Load saved reader preferences & bookmarks
  useEffect(() => {
    try {
      const prefsRaw = localStorage.getItem(PREFS_KEY);
      if (prefsRaw) {
        const prefs = JSON.parse(prefsRaw) as {
          viewMode?: ViewMode;
          zoomMode?: "fit" | number;
          tone?: ToneMode;
        };
        if (prefs.viewMode === "scroll" || prefs.viewMode === "single") {
          setViewMode(prefs.viewMode);
        }
        if (prefs.zoomMode === "fit" || typeof prefs.zoomMode === "number") {
          setZoomMode(prefs.zoomMode);
        }
        if (
          prefs.tone === "original" ||
          prefs.tone === "warm" ||
          prefs.tone === "night"
        ) {
          setTone(prefs.tone);
        }
      }
      const bRaw = localStorage.getItem(BOOKMARKS_KEY);
      if (bRaw) {
        const bMap = JSON.parse(bRaw) as Record<string, number[]>;
        setBookmarks(bMap[chapterSlug] ?? []);
      } else {
        setBookmarks([]);
      }
    } catch {
      // ignore storage errors
    }
  }, [chapterSlug]);

  // Persist prefs
  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ viewMode, zoomMode, tone })
      );
    } catch {
      // ignore
    }
  }, [viewMode, zoomMode, tone]);

  // Initialize active page from ?page= query param (clamped to chapter)
  useEffect(() => {
    if (!chapter) return;
    didInitialScrollRef.current = false;
    const rawPage = searchParams.get("page");
    let target = chapter.pdfStart;
    if (rawPage) {
      const parsed = Number.parseInt(rawPage, 10);
      if (
        Number.isInteger(parsed) &&
        parsed >= chapter.pdfStart &&
        parsed <= chapter.pdfEnd
      ) {
        target = parsed;
      }
    }
    setActivePdfPage(target);
    setJumpValue(String(target - chapter.pdfStart + 1));
  }, [chapter, searchParams]);

  // Scroll to initial ?page= when in scroll mode
  useEffect(() => {
    if (!chapter || viewMode !== "scroll" || didInitialScrollRef.current) return;
    didInitialScrollRef.current = true;
    const rawPage = searchParams.get("page");
    if (!rawPage) return;
    const parsed = Number.parseInt(rawPage, 10);
    if (
      Number.isInteger(parsed) &&
      parsed > chapter.pdfStart &&
      parsed <= chapter.pdfEnd
    ) {
      requestAnimationFrame(() => {
        pageRefs.current
          .get(parsed)
          ?.scrollIntoView({ behavior: "auto", block: "start" });
      });
    }
  }, [chapter, searchParams, viewMode]);

  // Track active page while scrolling
  useEffect(() => {
    if (!chapter || viewMode !== "scroll") return;
    const observer = new IntersectionObserver(
      (entries) => {
        let best: { page: number; ratio: number } | null = null;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const p = Number(entry.target.getAttribute("data-pdf-page"));
          if (!Number.isInteger(p)) continue;
          if (!best || entry.intersectionRatio > best.ratio) {
            best = { page: p, ratio: entry.intersectionRatio };
          }
        }
        if (best) {
          setActivePdfPage(best.page);
          setJumpValue(String(best.page - chapter.pdfStart + 1));
        }
      },
      {
        rootMargin: "-110px 0px -45% 0px",
        threshold: [0.05, 0.2, 0.45, 0.7],
      }
    );

    for (const el of pageRefs.current.values()) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [chapter, viewMode, pages]);

  // Persist reading progress
  useEffect(() => {
    if (!chapter) return;
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      map[chapter.slug] = {
        pdfPage: activePdfPage,
        pageInChapter: activePdfPage - chapter.pdfStart + 1,
        updatedAt: Date.now(),
      };
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }, [chapter, activePdfPage]);

  const goToPdfPage = useCallback(
    (pdfPage: number) => {
      if (!chapter) return;
      const clamped = Math.min(
        chapter.pdfEnd,
        Math.max(chapter.pdfStart, pdfPage)
      );
      setActivePdfPage(clamped);
      setJumpValue(String(clamped - chapter.pdfStart + 1));
      if (viewMode === "scroll") {
        pageRefs.current
          .get(clamped)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [chapter, viewMode]
  );

  // Keyboard shortcuts in Single Page mode (ArrowLeft / ArrowRight)
  useEffect(() => {
    if (!chapter || viewMode !== "single") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goToPdfPage(activePdfPage + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPdfPage(activePdfPage - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chapter, viewMode, activePdfPage, goToPdfPage]);

  const toggleBookmark = (pdfPage: number) => {
    setBookmarks((prev) => {
      const next = prev.includes(pdfPage)
        ? prev.filter((p) => p !== pdfPage)
        : [...prev, pdfPage].sort((a, b) => a - b);
      try {
        const raw = localStorage.getItem(BOOKMARKS_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, number[]>) : {};
        map[chapterSlug] = next;
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const stepZoom = (delta: -1 | 1) => {
    setZoomMode((current) => {
      const base = current === "fit" ? 100 : current;
      const idx = ZOOM_STEPS.findIndex((z) => z >= base);
      const safeIdx = idx === -1 ? ZOOM_STEPS.length - 1 : idx;
      const nextIdx = Math.min(
        ZOOM_STEPS.length - 1,
        Math.max(0, safeIdx + delta)
      );
      return ZOOM_STEPS[nextIdx];
    });
  };

  if (!chapter) return null;

  const pageInChapter = activePdfPage - chapter.pdfStart + 1;
  const activeBookLabel = chapter.getBookPageLabel(activePdfPage);
  const isActiveBookmarked = bookmarks.includes(activePdfPage);
  const renderedPages = viewMode === "single" ? [activePdfPage] : pages;

  const toneFilterClass =
    tone === "warm"
      ? "sepia-[0.22] brightness-[0.98] contrast-[1.03]"
      : tone === "night"
        ? "invert-[0.91] hue-rotate-180 contrast-[1.06] brightness-[0.96]"
        : "";

  // Max width styling for crisp desktop readability + zoom support
  const pageContainerStyle =
    zoomMode === "fit"
      ? { width: "100%", maxWidth: "880px" }
      : { width: `${Math.round((880 * zoomMode) / 100)}px`, maxWidth: "none" };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      {/* Sticky Reader Toolbar */}
      <header className="sticky top-12 lg:top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur px-3 py-2 sm:px-4">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-2 max-w-[1400px]">
          {/* Left: sidebar toggle + index + chapter selector */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleDesktopSidebar}
              className="hidden lg:inline-flex shrink-0"
              title={desktopCollapsed ? "Show sidebar" : "Hide sidebar (focus mode)"}
              aria-label={desktopCollapsed ? "Show sidebar" : "Hide sidebar"}
            >
              {desktopCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>

            <Link
              href={book.basePath}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] shrink-0"
              title="Back to Book Index"
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Index</span>
            </Link>

            <div className="min-w-0 flex items-center gap-2 flex-1">
              <select
                aria-label="Jump to chapter"
                value={chapter.slug}
                onChange={(e) => router.push(`${book.basePath}/${e.target.value}`)}
                className="h-8 max-w-[240px] sm:max-w-[340px] truncate rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 text-xs font-medium text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none cursor-pointer"
              >
                <option value={book.frontMatter.slug}>
                  Cover, Title & Index (PDF 1–3)
                </option>
                {book.chapters.map((ch) => (
                  <option key={ch.slug} value={ch.slug}>
                    Ch {ch.chapterNumber}: {ch.shortTitle} ({ch.printedPageLabel})
                  </option>
                ))}
                <option value={book.backCover.slug}>Back Cover (PDF 300)</option>
              </select>
              <span className="hidden xl:inline font-mono-num text-[11px] text-[var(--fg-subtle)] whitespace-nowrap">
                Book {activeBookLabel} · PDF {activePdfPage}
              </span>
            </div>
          </div>

          {/* Right: page jump, view mode, zoom, tone, bookmark */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Page Jump Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const idx = Number.parseInt(jumpValue, 10);
                if (Number.isInteger(idx) && idx >= 1 && idx <= chapter.pageCount) {
                  goToPdfPage(chapter.pdfStart + idx - 1);
                } else {
                  setJumpValue(String(pageInChapter));
                }
              }}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-1.5 h-8"
              title={`Jump to page inside this chapter (1–${chapter.pageCount})`}
            >
              <button
                type="button"
                onClick={() => goToPdfPage(activePdfPage - 1)}
                disabled={activePdfPage <= chapter.pdfStart}
                aria-label="Previous page"
                className="p-0.5 text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={jumpValue}
                onChange={(e) => setJumpValue(e.target.value)}
                onBlur={() => setJumpValue(String(pageInChapter))}
                aria-label="Page number in chapter"
                className="w-8 bg-transparent text-center font-mono-num text-xs text-[var(--fg)] focus:outline-none"
              />
              <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                /{chapter.pageCount}
              </span>
              <button
                type="button"
                onClick={() => goToPdfPage(activePdfPage + 1)}
                disabled={activePdfPage >= chapter.pdfEnd}
                aria-label="Next page"
                className="p-0.5 text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </form>

            {/* View mode toggle */}
            <div className="flex items-center rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 h-8">
              <button
                type="button"
                onClick={() => setViewMode("scroll")}
                title="Continuous scroll (all chapter pages)"
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 h-full text-[11px] font-medium cursor-pointer transition-colors",
                  viewMode === "scroll"
                    ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs border border-[var(--border)]"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                )}
              >
                <ScrollText className="h-3 w-3" />
                <span className="hidden sm:inline">Scroll</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("single")}
                title="Single page view (Arrow keys)"
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 h-full text-[11px] font-medium cursor-pointer transition-colors",
                  viewMode === "single"
                    ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs border border-[var(--border)]"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                )}
              >
                <Square className="h-3 w-3" />
                <span className="hidden sm:inline">Single</span>
              </button>
            </div>

            {/* Zoom controls */}
            <div className="hidden sm:flex items-center rounded-md border border-[var(--border)] bg-[var(--bg)] h-8 px-1">
              <button
                type="button"
                onClick={() => stepZoom(-1)}
                aria-label="Zoom out"
                className="p-1 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                <Minus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoomMode("fit")}
                title="Reset to fit width"
                className="px-1.5 font-mono-num text-[11px] text-[var(--fg)] hover:text-[var(--accent-text)] cursor-pointer min-w-[42px]"
              >
                {zoomMode === "fit" ? "Fit" : `${zoomMode}%`}
              </button>
              <button
                type="button"
                onClick={() => stepZoom(1)}
                aria-label="Zoom in"
                className="p-1 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>

            {/* Reading Tone */}
            <div className="hidden md:flex items-center rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 h-8">
              {(
                [
                  ["original", "Orig"],
                  ["warm", "Warm"],
                  ["night", "Night"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTone(mode)}
                  title={`Page tone: ${label}`}
                  className={cn(
                    "px-2 h-full rounded text-[11px] font-medium cursor-pointer transition-colors",
                    tone === mode
                      ? "bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Bookmark current page + saved bookmarks dropdown */}
            <div className="relative flex items-center">
              <Button
                variant={isActiveBookmarked ? "accent" : "secondary"}
                size="sm"
                className="h-8 px-2"
                onClick={() => toggleBookmark(activePdfPage)}
                title={
                  isActiveBookmarked
                    ? "Remove bookmark from this page"
                    : "Bookmark this page"
                }
              >
                <Bookmark
                  className={cn(
                    "h-3.5 w-3.5",
                    isActiveBookmarked && "fill-current"
                  )}
                />
                {bookmarks.length > 0 && (
                  <span className="font-mono-num text-[10.5px]">
                    {bookmarks.length}
                  </span>
                )}
              </Button>
              {bookmarks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBookmarksMenu((v) => !v)}
                  className="ml-1 h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 text-[10.5px] text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                  title="Jump to bookmarked page"
                >
                  Saved
                </button>
              )}

              {showBookmarksMenu && bookmarks.length > 0 && (
                <div className="absolute right-0 top-9 z-30 w-52 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-lg space-y-0.5">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                    Bookmarked Pages
                  </div>
                  {bookmarks.map((bp) => (
                    <button
                      key={bp}
                      type="button"
                      onClick={() => {
                        setShowBookmarksMenu(false);
                        goToPdfPage(bp);
                      }}
                      className="w-full flex items-center justify-between rounded px-2 py-1.5 text-left text-xs text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer"
                    >
                      <span>{chapter.getBookPageLabel(bp)}</span>
                      <span className="font-mono-num text-[10.5px] text-[var(--fg-subtle)]">
                        #{bp - chapter.pdfStart + 1}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Page Canvas */}
      <div className="flex-1 overflow-x-auto px-3 py-5 sm:px-6">
        <div
          className="mx-auto space-y-5 transition-[width] duration-150"
          style={pageContainerStyle}
        >
          {/* Chapter Title Banner */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 card-elevated">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--fg-subtle)]">
                {chapter.chapterNumber !== null ? (
                  <span className="font-mono-num text-[var(--accent-text)] font-semibold">
                    CHAPTER {chapter.chapterNumber} OF 15
                  </span>
                ) : (
                  <span className="font-mono-num uppercase">
                    {chapter.printedPageLabel}
                  </span>
                )}
                <span>·</span>
                <span className="font-mono-num">
                  Book {chapter.printedPageLabel}
                </span>
                <span>·</span>
                <span className="font-mono-num">
                  {chapter.pageCount} {chapter.pageCount === 1 ? "page" : "pages"}
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-semibold text-[var(--fg)] tracking-tight mt-0.5">
                {chapter.title}
              </h1>
              <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                {chapter.summary}
              </p>
            </div>

            {chapter.indexListedRange && (
              <span className="inline-flex items-center self-start sm:self-center rounded border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-1 text-[10.5px] font-medium text-[var(--fg-muted)] shrink-0">
                {chapter.indexListedRange}
              </span>
            )}
          </div>

          {!extracted && (
            <div className="rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] px-4 py-3 text-sm text-[var(--warn)] flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Book pages not extracted yet</p>
                <p className="text-xs mt-0.5">
                  Run{" "}
                  <code className="font-mono-num">
                    node scripts/extract-vocab-prodigy.mjs
                  </code>{" "}
                  on the server/local machine to populate{" "}
                  <code className="font-mono-num">
                    data/books/vocab-prodigy/
                  </code>
                  .
                </p>
              </div>
            </div>
          )}

          {/* Scanned Pages */}
          {renderedPages.map((pdfPage, i) => {
            const localIdx = pdfPage - chapter.pdfStart + 1;
            const dims = pageDimensions[pdfPage] ?? [904, 1219];
            const pageNote = chapter.notes?.find((n) => n.pdfPage === pdfPage);
            const isPinned = bookmarks.includes(pdfPage);
            const retryNonce = failedPages[pdfPage] ?? 0;
            const imgSrc = `/api/books/${book.id}/pages/${pdfPage}${retryNonce ? `?r=${retryNonce}` : ""}`;

            return (
              <div
                key={pdfPage}
                data-pdf-page={pdfPage}
                ref={(el) => {
                  if (el) pageRefs.current.set(pdfPage, el);
                  else pageRefs.current.delete(pdfPage);
                }}
                className="scroll-mt-28 lg:scroll-mt-16 space-y-2"
              >
                {/* Inline warning/info callout right on affected page */}
                {pageNote && (
                  <div
                    className={cn(
                      "rounded-md border px-3 py-2 text-xs flex items-start gap-2",
                      pageNote.severity === "warning"
                        ? "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn)]"
                        : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-muted)]"
                    )}
                  >
                    {pageNote.severity === "warning" ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    ) : (
                      <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-snug">{pageNote.message}</span>
                  </div>
                )}

                <figure className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden card-elevated">
                  <figcaption className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-1.5 text-[11px] text-[var(--fg-muted)]">
                    <div className="flex items-center gap-2 font-mono-num">
                      <span className="font-semibold text-[var(--fg)]">
                        {chapter.getBookPageLabel(pdfPage)}
                      </span>
                      <span className="text-[var(--fg-subtle)]">
                        · PDF {pdfPage}
                      </span>
                      <span className="text-[var(--fg-subtle)]">
                        · {localIdx} / {chapter.pageCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {retryNonce > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFailedPages((prev) => ({
                              ...prev,
                              [pdfPage]: (prev[pdfPage] ?? 0) + 1,
                            }))
                          }
                          className="inline-flex items-center gap-1 text-[10.5px] text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Retry
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleBookmark(pdfPage)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] transition-colors cursor-pointer",
                          isPinned
                            ? "text-[var(--accent-text)] bg-[var(--accent-bg)] font-medium"
                            : "text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                        )}
                      >
                        <Bookmark
                          className={cn(
                            "h-3 w-3",
                            isPinned && "fill-current"
                          )}
                        />
                        <span>{isPinned ? "Saved" : "Save"}</span>
                      </button>
                    </div>
                  </figcaption>

                  <div
                    className={cn(
                      "w-full relative",
                      tone === "night" ? "bg-[#141413]" : "bg-white"
                    )}
                    style={{ aspectRatio: `${dims[0]} / ${dims[1]}` }}
                  >
                    {extracted ? (
                      <img
                        src={imgSrc}
                        alt={`${chapter.title} — ${chapter.getBookPageLabel(pdfPage)} (PDF page ${pdfPage})`}
                        loading={viewMode === "single" || i < 2 ? "eager" : "lazy"}
                        decoding="async"
                        onError={() => {
                          setFailedPages((prev) =>
                            prev[pdfPage] ? prev : { ...prev, [pdfPage]: 1 }
                          );
                        }}
                        className={cn(
                          "w-full h-full block object-contain select-none transition-[filter] duration-150",
                          toneFilterClass
                        )}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[var(--fg-subtle)]">
                        Page {pdfPage} unavailable (run extraction script)
                      </div>
                    )}
                  </div>
                </figure>
              </div>
            );
          })}

          {/* Single-page inline Prev / Next controls */}
          {viewMode === "single" && (
            <div className="flex items-center justify-between pt-1">
              <Button
                variant="secondary"
                size="md"
                onClick={() => goToPdfPage(activePdfPage - 1)}
                disabled={activePdfPage <= chapter.pdfStart}
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Previous Page</span>
              </Button>
              <span className="font-mono-num text-xs text-[var(--fg-muted)]">
                {pageInChapter} / {chapter.pageCount} ({activeBookLabel})
              </span>
              <Button
                variant="secondary"
                size="md"
                onClick={() => goToPdfPage(activePdfPage + 1)}
                disabled={activePdfPage >= chapter.pdfEnd}
              >
                <span>Next Page</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* Previous / Next Chapter Navigation */}
          <nav
            aria-label="Chapter navigation"
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[var(--border)]"
          >
            {prevSection ? (
              <Link
                href={`${book.basePath}/${prevSection.slug}`}
                className="group rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:bg-[var(--surface-hover)]/60 transition-colors flex items-center gap-3"
              >
                <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--fg-subtle)] group-hover:text-[var(--fg)]" />
                <div className="min-w-0">
                  <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
                    Previous
                  </div>
                  <div className="text-sm font-medium text-[var(--fg)] truncate">
                    {prevSection.chapterNumber !== null
                      ? `Ch ${prevSection.chapterNumber}: ${prevSection.shortTitle}`
                      : prevSection.shortTitle}
                  </div>
                </div>
              </Link>
            ) : (
              <Link
                href={book.basePath}
                className="group rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:bg-[var(--surface-hover)]/60 transition-colors flex items-center gap-3"
              >
                <List className="h-4 w-4 shrink-0 text-[var(--fg-subtle)]" />
                <div className="min-w-0">
                  <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
                    Overview
                  </div>
                  <div className="text-sm font-medium text-[var(--fg)] truncate">
                    Book Index & Notes
                  </div>
                </div>
              </Link>
            )}

            {nextSection ? (
              <Link
                href={`${book.basePath}/${nextSection.slug}`}
                className="group rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:bg-[var(--surface-hover)]/60 transition-colors flex items-center justify-end gap-3 text-right"
              >
                <div className="min-w-0">
                  <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
                    Next
                  </div>
                  <div className="text-sm font-medium text-[var(--fg)] truncate">
                    {nextSection.chapterNumber !== null
                      ? `Ch ${nextSection.chapterNumber}: ${nextSection.shortTitle}`
                      : nextSection.shortTitle}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[var(--fg-subtle)] group-hover:text-[var(--fg)]" />
              </Link>
            ) : (
              <Link
                href={book.basePath}
                className="group rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:bg-[var(--surface-hover)]/60 transition-colors flex items-center justify-end gap-3 text-right"
              >
                <div className="min-w-0">
                  <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
                    Finished
                  </div>
                  <div className="text-sm font-medium text-[var(--fg)] truncate">
                    Back to Book Index
                  </div>
                </div>
                <List className="h-4 w-4 shrink-0 text-[var(--fg-subtle)]" />
              </Link>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
