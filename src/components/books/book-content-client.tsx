"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileImage,
  Info,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import {
  VOCAB_PRODIGY_BOOK,
  getAdjacentSections,
  getBookSectionBySlug,
} from "@/lib/books/vocab-prodigy";
import type { CompiledChapterData } from "@/lib/books/content-types";
import { useAppSidebar } from "@/components/app-shell";
import { Button, Input, cn } from "@/components/ui/primitives";

type FontSize = "sm" | "md" | "lg";

const PREFS_KEY = "ga_book_content_prefs";
const PROGRESS_KEY = "ga_book_progress_vocab-prodigy";
const BOOKMARKS_KEY = "ga_book_bookmarks_vocab-prodigy";
const MCQ_STORAGE_PREFIX = "ga_book_mcq_vocab-prodigy_";

interface ResolvedMcqAnswer {
  /** Normalized matching option label (e.g., "a", "b", "c", "d"), or null if unmatched/book-typo */
  label: string | null;
  /** Raw printed answer string from the book's Answer Key (e.g., "b", "2", "16") */
  raw: string | null;
  /** PDF page where the answer key entry lives */
  pdfPage: number | null;
}

function normalizeNumKey(v: string): string {
  const digits = String(v ?? "").trim().replace(/\D/g, "");
  if (!digits) return String(v ?? "").trim();
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? String(parsed) : digits;
}

function normalizeOptionLabel(v: string): string {
  return String(v ?? "")
    .trim()
    .replace(/^[(\s]+|[).:\s]+$/g, "")
    .toLowerCase();
}

const DIGIT_TO_LETTER: Record<string, string> = {
  "1": "a",
  "2": "b",
  "3": "c",
  "4": "d",
  "5": "e",
};

function buildQuestionAnswerMap(data: CompiledChapterData): Map<number, ResolvedMcqAnswer> {
  const map = new Map<number, ResolvedMcqAnswer>();
  if (data.kind !== "question-pages") return map;

  const isPracticeSetChapter = data.blocks.some(
    (b) => b.type === "heading" && /practice\s*set/i.test(b.text)
  );

  const assignSection = (indices: number[]) => {
    const ansLookup = new Map<string, { raw: string; pdfPage: number }>();
    for (const idx of indices) {
      const b = data.blocks[idx];
      if (b.type !== "answers") continue;
      for (const it of b.items) {
        const key = normalizeNumKey(it.num);
        if (!key) continue;
        const raw = String(it.answer ?? "").trim().toLowerCase().replace(/[().,]+/g, "");
        if (!ansLookup.has(key)) {
          ansLookup.set(key, { raw, pdfPage: b.pdfPage });
        }
      }
    }

    for (const idx of indices) {
      const b = data.blocks[idx];
      if (b.type !== "question") continue;
      const key = normalizeNumKey(b.num);
      const found = ansLookup.get(key);
      if (!found) {
        map.set(idx, { label: null, raw: null, pdfPage: null });
        continue;
      }

      const optionLabels = new Set(b.options.map((o) => normalizeOptionLabel(o.label)));
      let resolved: string | null = null;
      if (optionLabels.has(found.raw)) {
        resolved = found.raw;
      } else if (DIGIT_TO_LETTER[found.raw] && optionLabels.has(DIGIT_TO_LETTER[found.raw])) {
        // Chapters like Ch. 8 print answer keys as 1/2/3/4 for options a/b/c/d
        resolved = DIGIT_TO_LETTER[found.raw];
      }

      map.set(idx, { label: resolved, raw: found.raw, pdfPage: found.pdfPage });
    }
  };

  if (!isPracticeSetChapter) {
    assignSection(data.blocks.map((_, i) => i));
    return map;
  }

  let currentSection: number[] = [];
  for (let i = 0; i < data.blocks.length; i++) {
    const b = data.blocks[i];
    if (b.type === "heading" && /practice\s*set/i.test(b.text)) {
      if (currentSection.length > 0) assignSection(currentSection);
      currentSection = [i];
    } else {
      currentSection.push(i);
    }
  }
  if (currentSection.length > 0) assignSection(currentSection);

  return map;
}

interface BookContentClientProps {
  data: CompiledChapterData;
  hasScans: boolean;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q || q.length < 2) return <>{text}</>;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded bg-[var(--warn-bg)] text-[var(--fg)] px-0.5"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}

export function BookContentClient({ data, hasScans }: BookContentClientProps) {
  const router = useRouter();
  const { desktopCollapsed, toggleDesktopSidebar } = useAppSidebar();

  const book = VOCAB_PRODIGY_BOOK;
  const chapter = getBookSectionBySlug(book, data.slug);
  const { prev: prevSection, next: nextSection } = getAdjacentSections(
    book,
    data.slug
  );

  const [query, setQuery] = useState("");
  const [fontSize, setFontSize] = useState<FontSize>("md");
  const [showAnswers, setShowAnswers] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<string>("ALL");
  const [scanModalPage, setScanModalPage] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedItems, setSavedItems] = useState<string[]>([]);
  const [mcqPicks, setMcqPicks] = useState<Record<number, string>>({});

  const mcqAnswerMap = useMemo(() => buildQuestionAnswerMap(data), [data]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw) as { fontSize?: FontSize };
        if (p.fontSize === "sm" || p.fontSize === "md" || p.fontSize === "lg") {
          setFontSize(p.fontSize);
        }
      }
      const bRaw = localStorage.getItem(BOOKMARKS_KEY);
      if (bRaw) {
        const bMap = JSON.parse(bRaw) as Record<string, string[]>;
        setSavedItems(Array.isArray(bMap[`text:${data.slug}`]) ? bMap[`text:${data.slug}`] : []);
      }
      const mRaw = localStorage.getItem(`${MCQ_STORAGE_PREFIX}${data.slug}`);
      if (mRaw) {
        setMcqPicks(JSON.parse(mRaw) as Record<number, string>);
      } else {
        setMcqPicks({});
      }
      // Record last visited chapter
      const pRaw = localStorage.getItem(PROGRESS_KEY);
      const pMap = pRaw ? (JSON.parse(pRaw) as Record<string, unknown>) : {};
      pMap[data.slug] = {
        pdfPage: data.pdfStart,
        pageInChapter: 1,
        updatedAt: Date.now(),
      };
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(pMap));
    } catch {
      // ignore storage errors
    }
    setQuery("");
    setSelectedFilter("ALL");
    setShowAnswers(false);
  }, [data.slug, data.pdfStart]);

  const selectMcqOption = (blockIdx: number, optionLabel: string) => {
    const normalized = normalizeOptionLabel(optionLabel);
    setMcqPicks((prev) => {
      const next = { ...prev, [blockIdx]: normalized };
      try {
        localStorage.setItem(`${MCQ_STORAGE_PREFIX}${data.slug}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const resetMcqQuestion = (blockIdx: number) => {
    setMcqPicks((prev) => {
      const next = { ...prev };
      delete next[blockIdx];
      try {
        localStorage.setItem(`${MCQ_STORAGE_PREFIX}${data.slug}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const resetAllMcq = () => {
    setMcqPicks({});
    try {
      localStorage.removeItem(`${MCQ_STORAGE_PREFIX}${data.slug}`);
    } catch {
      // ignore storage errors
    }
  };

  const mcqStats = useMemo(() => {
    if (data.kind !== "question-pages") return { answered: 0, correct: 0, wrong: 0 };
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    for (const [k, pick] of Object.entries(mcqPicks)) {
      const idx = Number(k);
      const ans = mcqAnswerMap.get(idx);
      answered++;
      if (!ans || !ans.label) continue;
      if (pick === ans.label) correct++;
      else wrong++;
    }
    return { answered, correct, wrong };
  }, [data.kind, mcqPicks, mcqAnswerMap]);

  const updateFontSize = (next: FontSize) => {
    setFontSize(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ fontSize: next }));
    } catch {
      // ignore
    }
  };

  const toggleSave = (key: string) => {
    setSavedItems((prev) => {
      const next = prev.includes(key)
        ? prev.filter((x) => x !== key)
        : [...prev, key];
      try {
        const raw = localStorage.getItem(BOOKMARKS_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        map[`text:${data.slug}`] = next;
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const copyText = async (id: string, txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const q = query.trim().toLowerCase();

  // Compute dynamic filter chips per chapter kind
  const filterChips = useMemo(() => {
    if (data.kind === "foreign-words") {
      const counts = new Map<string, number>();
      for (const r of data.rows) {
        const src = r.source.trim();
        if (!src) continue;
        counts.set(src, (counts.get(src) || 0) + 1);
      }
      return [
        "ALL",
        ...[...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([k]) => k),
      ];
    }
    if (data.kind === "phrasal-verbs") {
      return ["ALL", ...data.groups.map((g) => g.letter)];
    }
    if (data.kind === "fixed-prepositions") {
      const letters = new Set<string>();
      for (const r of data.rows) {
        const ch = r.phrase.trim()[0]?.toUpperCase();
        if (ch && /[A-Z]/.test(ch)) letters.add(ch);
      }
      return ["ALL", ...[...letters].sort()];
    }
    if (data.kind === "ows-groups") {
      return ["ALL", ...data.categories.map((c) => c.category)];
    }
    if (data.kind === "idioms") {
      return ["ALL", ...data.groups.map((g) => g.heading)];
    }
    if (data.kind === "root-groups") {
      return [];
    }
    return [];
  }, [data]);

  const textSizeClass =
    fontSize === "sm"
      ? "text-[13px]"
      : fontSize === "lg"
        ? "text-[16px]"
        : "text-[14.5px]";

  const ScanButton = ({ pdfPage }: { pdfPage: number }) =>
    hasScans ? (
      <button
        type="button"
        onClick={() => setScanModalPage(pdfPage)}
        title={`Cross-check original book scan (PDF p. ${pdfPage})`}
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-num text-[10px] text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
      >
        <span>{chapter ? chapter.getBookPageLabel(pdfPage) : `PDF ${pdfPage}`}</span>
      </button>
    ) : (
      <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
        {chapter ? chapter.getBookPageLabel(pdfPage) : `PDF ${pdfPage}`}
      </span>
    );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      {/* Sticky Toolbar */}
      <header className="sticky top-12 lg:top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur px-3 py-2 sm:px-4">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-2 max-w-6xl">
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
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Index</span>
            </Link>

            <select
              aria-label="Jump to chapter"
              value={data.slug}
              onChange={(e) => router.push(`${book.basePath}/${e.target.value}`)}
              className="h-8 max-w-[200px] sm:max-w-[300px] truncate rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 text-xs font-medium text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none cursor-pointer"
            >
              {book.chapters.map((ch) => (
                <option key={ch.slug} value={ch.slug}>
                  Ch {ch.chapterNumber}: {ch.shortTitle}
                </option>
              ))}
              <option value={book.frontMatter.slug}>Cover, Title & Index</option>
              <option value={book.backCover.slug}>Back Cover</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Search inside chapter */}
            <div className="relative w-44 sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--fg-subtle)]" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search in chapter..."
                className="h-8 pl-8 pr-7 text-xs"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {data.kind === "question-pages" && (
              <Button
                variant={showAnswers ? "accent" : "secondary"}
                size="sm"
                className="h-8"
                onClick={() => setShowAnswers((v) => !v)}
                title="Show or hide the printed Answer Key tables at the end of each set/chapter"
              >
                {showAnswers ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {showAnswers ? "Hide Keys" : "Answer Keys"}
                </span>
              </Button>
            )}

            {/* Text Size */}
            <div className="flex items-center rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 h-8">
              {(["sm", "md", "lg"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateFontSize(sz)}
                  title={`Font size: ${sz.toUpperCase()}`}
                  className={cn(
                    "px-2 h-full rounded text-[11px] font-medium uppercase cursor-pointer transition-colors",
                    fontSize === sz
                      ? "bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  )}
                >
                  {sz}
                </button>
              ))}
            </div>

            {hasScans && (
              <Button
                variant="secondary"
                size="sm"
                className="h-8"
                onClick={() => setScanModalPage(data.pdfStart)}
                title="Open original scan reference if you want to verify any book typo"
              >
                <FileImage className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Scan Ref</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Content Area */}
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 space-y-5 flex-1">
        {/* Chapter Header */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 card-elevated space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--fg-subtle)]">
              <span className="font-mono-num text-[var(--accent-text)] font-semibold uppercase">
                Chapter {data.chapterNumber} of 15
              </span>
              <span>·</span>
              <span className="font-mono-num">Book {data.printedPageLabel}</span>
              <span>·</span>
              <span className="font-mono-num">
                {data.itemCount.toLocaleString()}{" "}
                {data.kind === "question-pages"
                  ? "questions"
                  : data.kind === "root-groups"
                    ? "syn/ant entries"
                    : "entries"}
              </span>
              {savedItems.length > 0 && (
                <>
                  <span>·</span>
                  <span className="font-mono-num text-[var(--accent-text)]">
                    {savedItems.length} saved
                  </span>
                </>
              )}
            </div>
            <span className="font-mono-num text-[10.5px] rounded border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 text-[var(--fg-muted)]">
              {data.transcribedPages}/{data.expectedPages} pages digitized
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--fg)]">
            {data.title}
          </h1>
          {chapter?.summary && (
            <p className="text-xs sm:text-sm text-[var(--fg-muted)]">
              {chapter.summary}
            </p>
          )}

          {/* Incomplete / source-PDF anomaly notices */}
          {data.missingPages.length > 0 && (
            <div className="rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)]/70 px-3 py-2 text-xs text-[var(--warn)] flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Transcription in progress or incomplete: PDF page(s){" "}
                <strong className="font-mono-num">
                  {data.missingPages.join(", ")}
                </strong>{" "}
                not yet digitized.
              </span>
            </div>
          )}

          {chapter?.chapterNumber === 14 && (
            <div className="rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)]/70 px-3 py-2 text-xs text-[var(--warn)] flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span className="text-[var(--fg)]">
                <strong>Source PDF Warning:</strong> Printed page 279 is
                physically missing from the source PDF (jumps from p. 278{" "}
                <em>turn around</em> to p. 280 <em>wake up</em>).
              </span>
            </div>
          )}

          {chapter?.chapterNumber === 13 && (
            <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 text-xs text-[var(--fg-muted)] flex items-start gap-2">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                The final line of idiom #180 (&ldquo;Nip in the bud&rdquo;) is
                cut off at &ldquo;Issues are easier to&rdquo; in the original
                source PDF scan.
              </span>
            </div>
          )}

          {chapter?.chapterNumber === 10 && (
            <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 text-xs text-[var(--fg-muted)] flex items-start gap-2">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Although the printed Index calls Chapter 10 &ldquo;Practice Sets
                11-20&rdquo;, <strong>Practice Sets 21 and 22</strong> are
                included right at the end of this chapter before Chapter 11.
              </span>
            </div>
          )}

          {data.kind === "question-pages" && mcqStats.answered > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num">
                <span className="text-[var(--fg-muted)]">
                  Answered:{" "}
                  <strong className="text-[var(--fg)]">{mcqStats.answered}</strong>
                </span>
                <span className="text-[var(--accent-text)]">
                  Correct: <strong>{mcqStats.correct}</strong>
                </span>
                <span className="text-[var(--danger)]">
                  Wrong: <strong>{mcqStats.wrong}</strong>
                </span>
                {mcqStats.correct + mcqStats.wrong > 0 && (
                  <span className="text-[var(--fg-muted)]">
                    Accuracy:{" "}
                    <strong className="text-[var(--fg)]">
                      {Math.round(
                        (mcqStats.correct / (mcqStats.correct + mcqStats.wrong)) * 100
                      )}
                      %
                    </strong>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={resetAllMcq}
                className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset all
              </button>
            </div>
          )}

          {data.unclearCount > 0 && (
            <div className="rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)]/50 px-3 py-2 text-xs text-[var(--fg-muted)] flex items-start gap-2">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--warn)]" />
              <span>
                {data.unclearCount} spot(s) marked <code>[unclear]</code> where
                the source scan was faded/cropped — click the page label next to
                any entry to cross-check the original scan.
              </span>
            </div>
          )}
        </section>

        {/* Filter Chips */}
        {filterChips.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {filterChips.map((chip) => {
              const active = selectedFilter === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setSelectedFilter(chip)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer",
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                  )}
                >
                  {chip === "ALL" ? "All" : chip}
                </button>
              );
            })}
          </div>
        )}

        {/* ================= CHAPTER BODY BY FORMAT ================= */}
        <div className={cn("space-y-4", textSizeClass)}>
          {/* CH 1: Root List */}
          {data.kind === "root-list" && (() => {
            const rows = q
              ? data.items.filter(
                  (it) =>
                    it.num.includes(q) ||
                    it.root.toLowerCase().includes(q) ||
                    it.meaning.toLowerCase().includes(q)
                )
              : data.items;
            return (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden card-elevated">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--fg-subtle)]">
                        <th className="py-2.5 px-3 w-14">#</th>
                        <th className="py-2.5 px-3 w-1/3">Root Word</th>
                        <th className="py-2.5 px-3">Meaning</th>
                        <th className="py-2.5 px-3 w-20 text-right">Page</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {rows.map((it) => {
                        const key = `r-${it.num}`;
                        const saved = savedItems.includes(key);
                        return (
                          <tr
                            key={`${it.pdfPage}-${it.num}`}
                            className="hover:bg-[var(--surface-hover)]/45 transition-colors"
                          >
                            <td className="py-2.5 px-3 font-mono-num text-xs text-[var(--fg-subtle)] align-top">
                              {it.num}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[var(--fg)] align-top">
                              <Highlight text={it.root} query={query} />
                            </td>
                            <td className="py-2.5 px-3 text-[var(--fg-muted)] align-top">
                              <Highlight text={it.meaning} query={query} />
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap align-top">
                              <div className="inline-flex items-center gap-1">
                                <ScanButton pdfPage={it.pdfPage} />
                                <button
                                  type="button"
                                  onClick={() => toggleSave(key)}
                                  className={cn(
                                    "p-1 rounded cursor-pointer",
                                    saved
                                      ? "text-[var(--accent-text)]"
                                      : "text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                                  )}
                                  aria-label="Bookmark entry"
                                >
                                  <Bookmark
                                    className={cn("h-3.5 w-3.5", saved && "fill-current")}
                                  />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {rows.length === 0 && <EmptySearch query={query} />}
              </div>
            );
          })()}

          {/* CH 2: Root Families + Synonyms/Antonyms */}
          {data.kind === "root-groups" && (() => {
            const groups = data.groups
              .map((g) => {
                if (!q) return g;
                if (g.rootHeading.toLowerCase().includes(q)) return g;
                const matchedWords = g.words.filter(
                  (w) =>
                    w.wordHeading.toLowerCase().includes(q) ||
                    w.synonyms.some((s) => s.text.toLowerCase().includes(q)) ||
                    w.antonyms.some((a) => a.text.toLowerCase().includes(q)) ||
                    w.other.some((o) => o.text.toLowerCase().includes(q))
                );
                return matchedWords.length ? { ...g, words: matchedWords } : null;
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x));

            if (groups.length === 0) return <EmptySearch query={query} />;

            return (
              <div className="space-y-6">
                {groups.map((grp, gi) => (
                  <section
                    key={`${gi}-${grp.rootHeading}`}
                    className="space-y-3"
                    style={{ contentVisibility: "auto", containIntrinsicSize: "400px" }}
                  >
                    <div className="sticky top-[104px] lg:top-[53px] z-10 flex items-center justify-between rounded-lg border border-[var(--border-strong)] bg-[var(--primary)] px-4 py-2 text-[var(--primary-fg)]">
                      <h2 className="text-sm font-semibold tracking-tight">
                        <Highlight text={grp.rootHeading} query={query} />
                      </h2>
                      <span className="font-mono-num text-[11px] opacity-80">
                        {grp.words.length} {grp.words.length === 1 ? "word" : "words"} ·{" "}
                        {chapter ? chapter.getBookPageLabel(grp.pdfPage) : `p. ${grp.pdfPage}`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {grp.words.map((w, wi) => (
                        <article
                          key={`${gi}-${wi}-${w.wordHeading}`}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 card-elevated space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                            <h3 className="font-semibold text-[var(--fg)] tracking-tight">
                              <Highlight text={w.wordHeading} query={query} />
                            </h3>
                            <ScanButton pdfPage={w.pdfPage} />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {w.synonyms.length > 0 && (
                              <div>
                                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent-text)] mb-1.5">
                                  Synonyms ({w.synonyms.length})
                                </div>
                                <ul className="space-y-0.5 text-[var(--fg)]">
                                  {w.synonyms.map((s, si) => (
                                    <li key={`${si}-${s.num}`} className="leading-snug flex gap-1.5">
                                      <span className="font-mono-num text-[11px] text-[var(--fg-subtle)] shrink-0 w-7">
                                        {s.num}.
                                      </span>
                                      <span>
                                        <Highlight text={s.text} query={query} />
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {w.antonyms.length > 0 && (
                              <div>
                                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--danger)] mb-1.5">
                                  Antonyms ({w.antonyms.length})
                                </div>
                                <ul className="space-y-0.5 text-[var(--fg)]">
                                  {w.antonyms.map((a, ai) => (
                                    <li key={`${ai}-${a.num}`} className="leading-snug flex gap-1.5">
                                      <span className="font-mono-num text-[11px] text-[var(--fg-subtle)] shrink-0 w-7">
                                        {a.num}.
                                      </span>
                                      <span>
                                        <Highlight text={a.text} query={query} />
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>

                          {w.other.length > 0 && (
                            <ul className="space-y-0.5 border-t border-[var(--border)] pt-2">
                              {w.other.map((o, oi) => (
                                <li key={oi} className="leading-snug flex gap-1.5">
                                  <span className="font-mono-num text-[11px] text-[var(--fg-subtle)] shrink-0 w-7">
                                    {o.num}.
                                  </span>
                                  <span>
                                    <Highlight text={o.text} query={query} />
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            );
          })()}

          {/* CH 3: The Hindu Editorial Vocab (Bilingual EN + HI) */}
          {data.kind === "editorial-vocab" && (() => {
            const rows = q
              ? data.entries.filter((e) => {
                  const blob = `${e.num} ${e.word} ${e.meaningHi ?? ""} ${e.meaningEn ?? ""} ${e.synonyms ?? ""} ${e.antonyms ?? ""} ${e.example ?? ""}`.toLowerCase();
                  return blob.includes(q);
                })
              : data.entries;
            if (rows.length === 0) return <EmptySearch query={query} />;

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {rows.map((e, idx) => {
                  const key = `ed-${e.num}-${idx}`;
                  const saved = savedItems.includes(key);
                  return (
                    <article
                      key={key}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 card-elevated space-y-2"
                      style={{ contentVisibility: "auto", containIntrinsicSize: "160px" }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span className="font-mono-num text-xs text-[var(--fg-subtle)] shrink-0">
                            {e.num}.
                          </span>
                          <h3 className="font-semibold text-[var(--fg)] break-words">
                            <Highlight text={e.word} query={query} />
                          </h3>
                          {e.meaningHi && (
                            <span className="font-hindi text-[var(--accent-text)] font-medium text-[0.95em]">
                              (<Highlight text={e.meaningHi} query={query} />)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <ScanButton pdfPage={e.pdfPage} />
                          <button
                            type="button"
                            onClick={() => toggleSave(key)}
                            className={cn(
                              "p-1 rounded cursor-pointer",
                              saved
                                ? "text-[var(--accent-text)]"
                                : "text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                            )}
                            aria-label="Save word"
                          >
                            <Bookmark className={cn("h-3.5 w-3.5", saved && "fill-current")} />
                          </button>
                        </div>
                      </div>

                      {e.meaningEn && (
                        <p className="text-[var(--fg)] leading-relaxed">
                          <span className="font-medium text-[var(--fg-subtle)] text-[11px] uppercase tracking-wider mr-1.5">
                            Meaning:
                          </span>
                          <Highlight text={e.meaningEn} query={query} />
                        </p>
                      )}
                      {e.synonyms && (
                        <p className="text-[var(--fg-muted)] leading-relaxed">
                          <span className="font-semibold text-[var(--accent-text)] text-[11px] uppercase tracking-wider mr-1.5">
                            Syn:
                          </span>
                          <Highlight text={e.synonyms} query={query} />
                        </p>
                      )}
                      {e.antonyms && (
                        <p className="text-[var(--fg-muted)] leading-relaxed">
                          <span className="font-semibold text-[var(--danger)] text-[11px] uppercase tracking-wider mr-1.5">
                            Ant:
                          </span>
                          <Highlight text={e.antonyms} query={query} />
                        </p>
                      )}
                      {e.example && (
                        <p className="rounded bg-[var(--surface-muted)]/60 border border-[var(--border)]/70 px-2.5 py-1.5 text-[var(--fg-muted)] italic leading-relaxed">
                          <span className="not-italic font-semibold text-[var(--fg-subtle)] text-[10.5px] uppercase tracking-wider mr-1.5">
                            Ex:
                          </span>
                          <Highlight text={e.example} query={query} />
                        </p>
                      )}
                      {e.continuation?.map((c, ci) => (
                        <p key={ci} className="text-xs text-[var(--fg-muted)]">
                          {c}
                        </p>
                      ))}
                    </article>
                  );
                })}
              </div>
            );
          })()}

          {/* CH 4: Confusing Words */}
          {data.kind === "confusing-words" && (() => {
            const rows = q
              ? data.groups.filter(
                  (g) =>
                    g.title.toLowerCase().includes(q) ||
                    g.paragraphs.some((p) => p.toLowerCase().includes(q))
                )
              : data.groups;
            if (rows.length === 0) return <EmptySearch query={query} />;

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {rows.map((grp, idx) => (
                  <article
                    key={`${grp.num}-${idx}`}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 card-elevated space-y-2.5"
                    style={{ contentVisibility: "auto", containIntrinsicSize: "180px" }}
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-2">
                      <h2 className="font-semibold text-[var(--fg)]">
                        <span className="font-mono-num text-[var(--accent-text)] mr-1.5">
                          {grp.num}.
                        </span>
                        <Highlight text={grp.title} query={query} />
                      </h2>
                      <ScanButton pdfPage={grp.pdfPage} />
                    </div>
                    <div className="space-y-2 text-[var(--fg-muted)] leading-relaxed">
                      {grp.paragraphs.map((p, pi) => (
                        <p key={pi}>
                          <Highlight text={p} query={query} />
                        </p>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            );
          })()}

          {/* CH 5: One Word Substitution */}
          {data.kind === "ows-groups" && (() => {
            const cats = data.categories
              .filter((c) => selectedFilter === "ALL" || c.category === selectedFilter)
              .map((c) => {
                if (!q) return c;
                const items = c.items.filter(
                  (it) =>
                    it.num.includes(q) ||
                    it.phrase.toLowerCase().includes(q) ||
                    it.word.toLowerCase().includes(q)
                );
                return items.length ? { ...c, items } : null;
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x));

            if (cats.length === 0) return <EmptySearch query={query} />;

            return (
              <div className="space-y-5">
                {cats.map((cat, ci) => (
                  <section
                    key={`${ci}-${cat.category}`}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden card-elevated"
                    style={{ contentVisibility: "auto", containIntrinsicSize: "300px" }}
                  >
                    <div className="flex items-center justify-between bg-[var(--surface-muted)] border-b border-[var(--border)] px-4 py-2.5">
                      <h2 className="text-sm font-semibold text-[var(--fg)]">
                        {cat.category}
                      </h2>
                      <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                        {cat.items.length} entries
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <tbody className="divide-y divide-[var(--border)]">
                          {cat.items.map((it, ii) => (
                            <tr
                              key={`${ii}-${it.num}`}
                              className="hover:bg-[var(--surface-hover)]/45"
                            >
                              <td className="py-2 px-3 font-mono-num text-xs text-[var(--fg-subtle)] w-12 align-top">
                                {it.num}
                              </td>
                              <td className="py-2 px-3 text-[var(--fg-muted)] align-top">
                                <Highlight text={it.phrase} query={query} />
                              </td>
                              <td className="py-2 px-3 font-semibold text-[var(--fg)] w-48 sm:w-56 align-top">
                                <Highlight text={it.word} query={query} />
                              </td>
                              <td className="py-2 px-2 text-right w-16 align-top">
                                <ScanButton pdfPage={it.pdfPage} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {cat.notes.length > 0 && (
                      <div className="border-t border-[var(--border)] bg-[var(--surface-muted)]/30 px-4 py-2 text-xs text-[var(--fg-muted)] space-y-1">
                        {cat.notes.map((n, ni) => (
                          <p key={ni}>{n}</p>
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            );
          })()}

          {/* CH 6, 8, 9–12: Book Question Pages + Interactive Selectable MCQs + Answer Keys */}
          {data.kind === "question-pages" && (() => {
            const indexedBlocks = data.blocks
              .map((b, blockIdx) => ({ b, blockIdx }))
              .filter(({ b }) => {
                if (!showAnswers && b.type === "answers") return false;
                if (!q) return true;
                if (b.type === "heading" || b.type === "direction" || b.type === "example" || b.type === "text") {
                  return b.text.toLowerCase().includes(q);
                }
                if (b.type === "question") {
                  return (
                    b.num.includes(q) ||
                    b.prompt.toLowerCase().includes(q) ||
                    b.options.some((o) => o.text.toLowerCase().includes(q))
                  );
                }
                return true;
              });

            if (indexedBlocks.length === 0) return <EmptySearch query={query} />;

            return (
              <div className="space-y-3">
                {indexedBlocks.map(({ b, blockIdx }) => {
                  if (b.type === "heading") {
                    return (
                      <div
                        key={blockIdx}
                        className="mt-5 first:mt-0 flex items-center justify-between rounded-lg border border-[var(--border-strong)] bg-[var(--surface-muted)] px-4 py-2"
                      >
                        <h2 className="text-sm font-semibold text-[var(--fg)]">
                          {b.text}
                        </h2>
                        <ScanButton pdfPage={b.pdfPage} />
                      </div>
                    );
                  }
                  if (b.type === "direction") {
                    return (
                      <div
                        key={blockIdx}
                        className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-bg)]/45 px-4 py-2.5 text-xs sm:text-[13px] text-[var(--fg)] leading-relaxed"
                      >
                        <span className="font-semibold text-[var(--accent-text)] uppercase tracking-wider text-[10.5px] mr-2">
                          Direction
                        </span>
                        {b.text}
                      </div>
                    );
                  }
                  if (b.type === "example") {
                    return (
                      <div
                        key={blockIdx}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-2.5 text-xs sm:text-[13px] text-[var(--fg-muted)] leading-relaxed"
                      >
                        <span className="font-semibold text-[var(--fg)] uppercase tracking-wider text-[10.5px] mr-2">
                          Example
                        </span>
                        {b.text}
                      </div>
                    );
                  }
                  if (b.type === "question") {
                    const picked = mcqPicks[blockIdx] ?? null;
                    const resolved = mcqAnswerMap.get(blockIdx);
                    const correctLabel = resolved?.label ?? null;
                    const isAnswered = picked !== null;
                    const isCorrect =
                      isAnswered && correctLabel !== null && picked === correctLabel;
                    const isWrong =
                      isAnswered && correctLabel !== null && picked !== correctLabel;

                    return (
                      <div
                        key={blockIdx}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 card-elevated space-y-2.5"
                        style={{ contentVisibility: "auto", containIntrinsicSize: "140px" }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-medium text-[var(--fg)] leading-snug">
                            <span className="font-mono-num text-[var(--fg-subtle)] mr-2">
                              {b.num}.
                            </span>
                            {b.prompt ? (
                              <Highlight text={b.prompt} query={query} />
                            ) : (
                              <span className="text-xs italic text-[var(--fg-subtle)]">
                                Choose the correctly spelled word:
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {isAnswered && (
                              <button
                                type="button"
                                onClick={() => resetMcqQuestion(blockIdx)}
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
                                title="Clear selection"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                Reset
                              </button>
                            )}
                            <ScanButton pdfPage={b.pdfPage} />
                          </div>
                        </div>

                        {b.options.length > 0 && (
                          <div
                            role="radiogroup"
                            aria-label={`Question ${b.num} options`}
                            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                          >
                            {b.options.map((opt, oi) => {
                              const optNorm = normalizeOptionLabel(opt.label);
                              const isSelected = picked === optNorm;
                              const isCorrectOpt =
                                isAnswered && correctLabel !== null && optNorm === correctLabel;
                              const isWrongSelected = isSelected && isWrong;
                              const isNeutralSelected =
                                isSelected && correctLabel === null;

                              return (
                                <button
                                  key={oi}
                                  type="button"
                                  role="radio"
                                  aria-checked={isSelected}
                                  onClick={() => selectMcqOption(blockIdx, opt.label)}
                                  className={cn(
                                    "flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left leading-snug transition-colors cursor-pointer",
                                    !isAnswered &&
                                      "border-[var(--border)] bg-[var(--bg)]/60 text-[var(--fg)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]",
                                    isAnswered &&
                                      !isCorrectOpt &&
                                      !isWrongSelected &&
                                      !isNeutralSelected &&
                                      "border-[var(--border)] bg-[var(--bg)]/40 text-[var(--fg-muted)] hover:border-[var(--border-strong)]",
                                    isCorrectOpt &&
                                      "border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-text)] font-medium",
                                    isWrongSelected &&
                                      "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] font-medium",
                                    isNeutralSelected &&
                                      "border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--fg)] font-medium"
                                  )}
                                >
                                  <span className="min-w-0">
                                    <span className="font-mono-num font-semibold mr-1.5 uppercase">
                                      ({opt.label})
                                    </span>
                                    <Highlight text={opt.text} query={query} />
                                  </span>
                                  {isCorrectOpt && (
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                                  )}
                                  {isWrongSelected && (
                                    <XCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {isAnswered && (
                          <div
                            className={cn(
                              "flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-xs",
                              isCorrect &&
                                "border-[var(--accent-border)] bg-[var(--accent-bg)]/60 text-[var(--accent-text)]",
                              isWrong &&
                                "border-[var(--danger-border)] bg-[var(--danger-bg)]/60 text-[var(--danger)]",
                              correctLabel === null &&
                                "border-[var(--warn-border)] bg-[var(--warn-bg)]/60 text-[var(--warn)]"
                            )}
                          >
                            {isCorrect && (
                              <span className="font-medium flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                Correct! Answer: ({correctLabel.toUpperCase()})
                              </span>
                            )}
                            {isWrong && (
                              <span className="font-medium flex items-center gap-1.5">
                                <XCircle className="h-3.5 w-3.5 shrink-0" />
                                Wrong — Correct answer is ({correctLabel.toUpperCase()})
                              </span>
                            )}
                            {correctLabel === null && (
                              <span className="flex items-center gap-1.5 text-[var(--fg)]">
                                <Info className="h-3.5 w-3.5 shrink-0 text-[var(--warn)]" />
                                {resolved?.raw
                                  ? `Source book Answer Key prints "${resolved.raw}" (possible publisher typo) — check scan to confirm.`
                                  : "Answer key entry was missing/shadowed in the source PDF scan — check scan to confirm."}
                              </span>
                            )}
                            {resolved?.pdfPage && hasScans && (
                              <button
                                type="button"
                                onClick={() => setScanModalPage(resolved.pdfPage)}
                                className="font-mono-num text-[10.5px] underline underline-offset-2 opacity-80 hover:opacity-100 cursor-pointer"
                              >
                                Key: p.{resolved.pdfPage}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }
                  if (b.type === "answers") {
                    return (
                      <div
                        key={blockIdx}
                        className="rounded-xl border border-[var(--accent-border)] bg-[var(--surface)] overflow-hidden card-elevated"
                      >
                        <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--accent-bg)]/50 px-4 py-2">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                            {b.title || "Answer Key"}
                          </h3>
                          <ScanButton pdfPage={b.pdfPage} />
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-10 gap-1.5 p-3">
                          {b.items.map((a, ai) => (
                            <div
                              key={ai}
                              className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-center font-mono-num text-xs"
                            >
                              <span className="text-[var(--fg-subtle)]">{a.num}.</span>{" "}
                              <strong className="text-[var(--fg)] uppercase">
                                {a.answer}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }
                  return (
                    <p
                      key={blockIdx}
                      className="rounded border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs text-[var(--fg-muted)]"
                    >
                      {b.text}
                    </p>
                  );
                })}
              </div>
            );
          })()}

          {/* CH 7: Foreign Words */}
          {data.kind === "foreign-words" && (() => {
            const rows = data.rows.filter((r) => {
              if (selectedFilter !== "ALL" && r.source.trim() !== selectedFilter) {
                return false;
              }
              if (!q) return true;
              return (
                r.num.includes(q) ||
                r.word.toLowerCase().includes(q) ||
                r.source.toLowerCase().includes(q) ||
                r.meaning.toLowerCase().includes(q)
              );
            });
            return (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden card-elevated">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--fg-subtle)]">
                        <th className="py-2.5 px-3 w-12">#</th>
                        <th className="py-2.5 px-3 w-52">Foreign Word</th>
                        <th className="py-2.5 px-3 w-28">Source</th>
                        <th className="py-2.5 px-3">Meaning</th>
                        <th className="py-2.5 px-3 w-16 text-right">Page</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {rows.map((r, ri) => (
                        <tr
                          key={`${ri}-${r.num}`}
                          className="hover:bg-[var(--surface-hover)]/45"
                        >
                          <td className="py-2.5 px-3 font-mono-num text-xs text-[var(--fg-subtle)] align-top">
                            {r.num}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[var(--fg)] italic align-top">
                            <Highlight text={r.word} query={query} />
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <span className="inline-flex rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[11px] text-[var(--fg-muted)]">
                              {r.source}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[var(--fg-muted)] align-top">
                            <Highlight text={r.meaning} query={query} />
                          </td>
                          <td className="py-2.5 px-3 text-right align-top">
                            <ScanButton pdfPage={r.pdfPage} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {rows.length === 0 && <EmptySearch query={query} />}
              </div>
            );
          })()}

          {/* CH 13: Idioms and Phrases */}
          {data.kind === "idioms" && (() => {
            const groups = data.groups
              .filter((g) => selectedFilter === "ALL" || g.heading === selectedFilter)
              .map((g) => {
                if (!q) return g;
                const items = g.items.filter(
                  (it) =>
                    it.num.includes(q) ||
                    it.idiom.toLowerCase().includes(q) ||
                    it.meaning.toLowerCase().includes(q) ||
                    (it.example ?? "").toLowerCase().includes(q)
                );
                return items.length ? { ...g, items } : null;
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x));

            if (groups.length === 0) return <EmptySearch query={query} />;

            return (
              <div className="space-y-5">
                {groups.map((grp, gi) => (
                  <section
                    key={`${gi}-${grp.heading}`}
                    className="space-y-2.5"
                    style={{ contentVisibility: "auto", containIntrinsicSize: "300px" }}
                  >
                    <div className="flex items-center justify-between rounded-lg border border-[var(--border-strong)] bg-[var(--surface-muted)] px-4 py-2">
                      <h2 className="text-sm font-semibold text-[var(--fg)]">
                        {grp.heading}
                      </h2>
                      <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                        {grp.items.length} idioms
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {grp.items.map((it, ii) => (
                        <article
                          key={`${ii}-${it.num}`}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 card-elevated space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-semibold text-[var(--fg)] leading-snug">
                              <span className="font-mono-num text-xs text-[var(--fg-subtle)] mr-1.5">
                                {it.num}.
                              </span>
                              <Highlight text={it.idiom} query={query} />
                            </h3>
                            <ScanButton pdfPage={it.pdfPage} />
                          </div>
                          <p className="text-[var(--accent-text)] font-medium leading-snug">
                            <Highlight text={it.meaning} query={query} />
                          </p>
                          {it.example && (
                            <p className="rounded bg-[var(--surface-muted)]/60 px-2.5 py-1.5 text-[var(--fg-muted)] italic leading-relaxed">
                              <span className="not-italic font-semibold text-[var(--fg-subtle)] text-[10.5px] uppercase tracking-wider mr-1.5">
                                Ex:
                              </span>
                              <Highlight text={it.example} query={query} />
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            );
          })()}

          {/* CH 14: Phrasal Verbs */}
          {data.kind === "phrasal-verbs" && (() => {
            const groups = data.groups
              .filter((g) => selectedFilter === "ALL" || g.letter === selectedFilter)
              .map((g) => {
                if (!q) return g;
                const rows = g.rows.filter(
                  (r) =>
                    r.verb.toLowerCase().includes(q) ||
                    r.definition.toLowerCase().includes(q) ||
                    r.example.toLowerCase().includes(q)
                );
                return rows.length ? { ...g, rows } : null;
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x));

            if (groups.length === 0) return <EmptySearch query={query} />;

            return (
              <div className="space-y-4">
                {groups.map((grp) => (
                  <section
                    key={grp.letter}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden card-elevated"
                    style={{ contentVisibility: "auto", containIntrinsicSize: "260px" }}
                  >
                    <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2">
                      <h2 className="font-mono-num text-sm font-bold text-[var(--fg)]">
                        {grp.letter}
                      </h2>
                      <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                        {grp.rows.length} verbs
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-left text-[10.5px] uppercase tracking-wider text-[var(--fg-subtle)]">
                            <th className="py-2 px-3 w-44">Phrasal Verb</th>
                            <th className="py-2 px-3 w-1/3">Definition</th>
                            <th className="py-2 px-3">Example</th>
                            <th className="py-2 px-2 w-14 text-right">Page</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {grp.rows.map((r, ri) => (
                            <tr
                              key={`${ri}-${r.verb}`}
                              className="hover:bg-[var(--surface-hover)]/45"
                            >
                              <td className="py-2.5 px-3 font-semibold text-[var(--fg)] align-top">
                                <Highlight text={r.verb} query={query} />
                              </td>
                              <td className="py-2.5 px-3 text-[var(--fg-muted)] align-top">
                                <Highlight text={r.definition} query={query} />
                              </td>
                              <td className="py-2.5 px-3 text-[var(--fg-muted)] italic align-top">
                                <Highlight text={r.example} query={query} />
                              </td>
                              <td className="py-2.5 px-2 text-right align-top">
                                <ScanButton pdfPage={r.pdfPage} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}
              </div>
            );
          })()}

          {/* CH 15: Fixed Prepositions */}
          {data.kind === "fixed-prepositions" && (() => {
            const rows = data.rows.filter((r) => {
              if (
                selectedFilter !== "ALL" &&
                r.phrase.trim()[0]?.toUpperCase() !== selectedFilter
              ) {
                return false;
              }
              if (!q) return true;
              return (
                r.phrase.toLowerCase().includes(q) ||
                r.meaning.toLowerCase().includes(q) ||
                r.example.toLowerCase().includes(q)
              );
            });
            return (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden card-elevated">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--fg-subtle)]">
                        <th className="py-2.5 px-3 w-48">Phrase</th>
                        <th className="py-2.5 px-3 w-1/3">Meaning</th>
                        <th className="py-2.5 px-3">Example</th>
                        <th className="py-2.5 px-2 w-20 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {rows.map((r, ri) => {
                        const id = `fp-${ri}`;
                        return (
                          <tr
                            key={id}
                            className="hover:bg-[var(--surface-hover)]/45"
                          >
                            <td className="py-2.5 px-3 font-semibold text-[var(--fg)] align-top">
                              <Highlight text={r.phrase} query={query} />
                            </td>
                            <td className="py-2.5 px-3 text-[var(--fg-muted)] align-top">
                              <Highlight text={r.meaning} query={query} />
                            </td>
                            <td className="py-2.5 px-3 text-[var(--fg-muted)] italic align-top">
                              <Highlight text={r.example} query={query} />
                            </td>
                            <td className="py-2.5 px-2 text-right whitespace-nowrap align-top">
                              <div className="inline-flex items-center gap-0.5">
                                <ScanButton pdfPage={r.pdfPage} />
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyText(
                                      id,
                                      `${r.phrase} (${r.meaning}) — ${r.example}`
                                    )
                                  }
                                  className="p-1 rounded text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                                  title="Copy entry"
                                >
                                  {copiedId === id ? (
                                    <Check className="h-3 w-3 text-[var(--accent)]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {rows.length === 0 && <EmptySearch query={query} />}
              </div>
            );
          })()}
        </div>

        {/* Previous / Next Chapter Navigation */}
        <nav
          aria-label="Chapter navigation"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-5 border-t border-[var(--border)]"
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
            <div />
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
            <div />
          )}
        </nav>
      </div>

      {/* Optional Original Scan Reference Modal (only opened on explicit click!) */}
      {scanModalPage !== null && hasScans && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setScanModalPage(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
              <div className="font-mono-num text-xs text-[var(--fg)]">
                Original Scan Reference ·{" "}
                <strong>
                  {chapter ? chapter.getBookPageLabel(scanModalPage) : `PDF ${scanModalPage}`}
                </strong>{" "}
                <span className="text-[var(--fg-subtle)]">(PDF p. {scanModalPage})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={scanModalPage <= data.pdfStart}
                  onClick={() => setScanModalPage((p) => (p ? Math.max(data.pdfStart, p - 1) : p))}
                >
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={scanModalPage >= data.pdfEnd}
                  onClick={() => setScanModalPage((p) => (p ? Math.min(data.pdfEnd, p + 1) : p))}
                >
                  Next
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setScanModalPage(null)}
                  aria-label="Close scan reference"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="overflow-y-auto p-3 bg-[var(--bg)] flex justify-center">
              <img
                src={`/api/books/${book.id}/pages/${scanModalPage}`}
                alt={`Original scan PDF page ${scanModalPage}`}
                className="max-w-full h-auto rounded border border-[var(--border)] bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EmptySearch({ query }: { query: string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-10 text-center text-sm text-[var(--fg-muted)]">
      No entries match &ldquo;{query}&rdquo;.
    </div>
  );
}
