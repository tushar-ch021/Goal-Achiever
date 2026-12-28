"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Check, CornerDownRight, Search, X } from "lucide-react";
import type { QuestionDTO } from "@/lib/types";
import { Button, cn } from "@/components/ui/primitives";

interface QuestionPaletteProps {
  questions: QuestionDTO[];
  currentIndex: number;
  lastSolvedOrderIndex: number | null;
  onJump: (index: number) => void;
}

type StatusFilter =
  | "all"
  | "unattempted"
  | "correct"
  | "wrong"
  | "review"
  | "bookmarked"
  | "pyq";

export const QuestionPalette = memo(function QuestionPalette({
  questions,
  currentIndex,
  lastSolvedOrderIndex,
  onJump,
}: QuestionPaletteProps) {
  const [subTopicFilter, setSubTopicFilter] = useState<string>("__all__");
  const [subTopicQuery, setSubTopicQuery] = useState<string>("");
  const [subTopicMenuOpen, setSubTopicMenuOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const subTopicBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!subTopicMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (subTopicBoxRef.current && !subTopicBoxRef.current.contains(e.target as Node)) {
        setSubTopicMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [subTopicMenuOpen]);

  const subTopics = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      if (q.subTopic) {
        map.set(q.subTopic, (map.get(q.subTopic) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, count]) => ({ name, count }));
  }, [questions]);

  const normalizedQuery = subTopicQuery.trim().toLowerCase();

  const matchingSubTopics = useMemo(() => {
    if (subTopicFilter !== "__all__" || !normalizedQuery) return subTopics;
    return subTopics.filter((st) => st.name.toLowerCase().includes(normalizedQuery));
  }, [subTopics, subTopicFilter, normalizedQuery]);

  const counts = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let review = 0;
    let unattempted = 0;
    let attempted = 0;
    let pyq = 0;

    for (const q of questions) {
      if (q.pyqTag) pyq += 1;
      const a = q.attempt;
      if (a?.isMarkedForReview) review += 1;
      if (a?.selectedOption) {
        attempted += 1;
        if (a.isCorrect === true) correct += 1;
        else if (a.isCorrect === false) wrong += 1;
      } else {
        unattempted += 1;
      }
    }
    return { correct, wrong, review, unattempted, attempted, pyq };
  }, [questions]);

  const filtered = useMemo(() => {
    return questions
      .map((q, index) => ({ q, index }))
      .filter(({ q }) => {
        if (subTopicFilter !== "__all__") {
          if (q.subTopic !== subTopicFilter) return false;
        } else if (normalizedQuery) {
          if (!q.subTopic.toLowerCase().includes(normalizedQuery)) return false;
        }
        const a = q.attempt;
        if (statusFilter === "unattempted") return !a?.selectedOption;
        if (statusFilter === "correct") return a?.isCorrect === true;
        if (statusFilter === "wrong") return a?.isCorrect === false;
        if (statusFilter === "review") return Boolean(a?.isMarkedForReview);
        if (statusFilter === "bookmarked") return Boolean(a?.isBookmarked);
        if (statusFilter === "pyq") return Boolean(q.pyqTag);
        return true;
      });
  }, [questions, subTopicFilter, normalizedQuery, statusFilter]);

  const selectSubTopic = (name: string) => {
    if (name === "__all__") {
      setSubTopicFilter("__all__");
      setSubTopicQuery("");
    } else {
      setSubTopicFilter(name);
      setSubTopicQuery(name);
    }
    setSubTopicMenuOpen(false);
  };

  const clearSubTopic = () => {
    setSubTopicFilter("__all__");
    setSubTopicQuery("");
    setSubTopicMenuOpen(false);
  };

  const resumeIndex =
    lastSolvedOrderIndex !== null && lastSolvedOrderIndex < questions.length
      ? lastSolvedOrderIndex
      : null;

  return (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            Question Palette
          </h2>
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            {filtered.length}/{questions.length}
          </span>
        </div>

        {resumeIndex !== null && (
          <Button
            variant="secondary"
            size="sm"
            className="w-full justify-between"
            onClick={() => onJump(resumeIndex)}
          >
            <span>Resume last solved</span>
            <span className="inline-flex items-center gap-1 font-mono-num">
              Q{questions[resumeIndex]?.displayNumber}
              <CornerDownRight className="h-3 w-3" />
            </span>
          </Button>
        )}

        <div className="space-y-1.5">
          {/* Searchable sub-topic filter */}
          <div ref={subTopicBoxRef} className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--fg-subtle)]" />
            <input
              type="text"
              value={subTopicQuery}
              onFocus={() => setSubTopicMenuOpen(true)}
              onChange={(e) => {
                setSubTopicQuery(e.target.value);
                setSubTopicFilter("__all__");
                setSubTopicMenuOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setSubTopicMenuOpen(false);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (!normalizedQuery) {
                    selectSubTopic("__all__");
                  } else if (matchingSubTopics.length > 0) {
                    selectSubTopic(matchingSubTopics[0].name);
                  }
                }
              }}
              placeholder={`Search sub-topics (${subTopics.length})`}
              aria-label="Search and filter by sub-topic"
              aria-expanded={subTopicMenuOpen}
              role="combobox"
              aria-autocomplete="list"
              className="h-7 w-full rounded border border-[var(--border)] bg-[var(--bg)] pl-6 pr-6 text-[11px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            {(subTopicQuery || subTopicFilter !== "__all__") && (
              <button
                type="button"
                onClick={clearSubTopic}
                aria-label="Clear sub-topic filter"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}

            {subTopicMenuOpen && (
              <div
                role="listbox"
                aria-label="Sub-topics"
                className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--surface)] py-1 shadow-md"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={subTopicFilter === "__all__" && !normalizedQuery}
                  onClick={() => selectSubTopic("__all__")}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer",
                    subTopicFilter === "__all__" && !normalizedQuery
                      ? "bg-[var(--surface-muted)] font-medium text-[var(--fg)]"
                      : "text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                  )}
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    {subTopicFilter === "__all__" && !normalizedQuery && (
                      <Check className="h-3 w-3 shrink-0 text-[var(--accent-text)]" />
                    )}
                    All sub-topics
                  </span>
                  <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                    {questions.length}
                  </span>
                </button>

                {matchingSubTopics.length === 0 ? (
                  <p className="px-2.5 py-2 text-[11px] text-[var(--fg-subtle)]">
                    No matching sub-topics
                  </p>
                ) : (
                  matchingSubTopics.map((st) => {
                    const isSelected = subTopicFilter === st.name;
                    return (
                      <button
                        key={st.name}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => selectSubTopic(st.name)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer",
                          isSelected
                            ? "bg-[var(--surface-muted)] font-medium text-[var(--fg)]"
                            : "text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                        )}
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          {isSelected && (
                            <Check className="h-3 w-3 shrink-0 text-[var(--accent-text)]" />
                          )}
                          <span className="truncate">{st.name}</span>
                        </span>
                        <span className="font-mono-num shrink-0 text-[10px] text-[var(--fg-subtle)]">
                          {st.count}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by status"
            className="h-7 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2 text-[11px] text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none"
          >
            <option value="all">All status</option>
            <option value="unattempted">Unattempted</option>
            <option value="correct">Correct</option>
            <option value="wrong">Wrong</option>
            <option value="review">Review</option>
            <option value="bookmarked">Hard</option>
            {counts.pyq > 0 && <option value="pyq">PYQ ({counts.pyq})</option>}
          </select>
        </div>

        <div className="grid grid-cols-4 gap-1 font-mono-num text-[10px]">
          <div className="rounded border border-[var(--accent-border)] bg-[var(--accent-bg)] px-1.5 py-1 text-center text-[var(--accent-text)]">
            {counts.correct} ok
          </div>
          <div className="rounded border border-[var(--danger-border)] bg-[var(--danger-bg)] px-1.5 py-1 text-center text-[var(--danger)]">
            {counts.wrong} no
          </div>
          <div className="rounded border border-[var(--warn-border)] bg-[var(--warn-bg)] px-1.5 py-1 text-center text-[var(--warn)]">
            {counts.review} rev
          </div>
          <div className="rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-1 text-center text-[var(--fg-subtle)]">
            {counts.unattempted} left
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {filtered.length === 0 ? (
          <p className="text-center text-xs text-[var(--fg-subtle)] py-6">
            No matching questions.
          </p>
        ) : (
          <div className="grid grid-cols-5 gap-1.5">
            {filtered.map(({ q, index }) => {
              const a = q.attempt;
              const isCurrent = index === currentIndex;
              let colorClass =
                "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]";

              if (a?.isMarkedForReview) {
                colorClass =
                  "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn)]";
              } else if (a?.isCorrect === true) {
                colorClass =
                  "border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-text)]";
              } else if (a?.isCorrect === false) {
                colorClass =
                  "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]";
              } else if (a?.selectedOption) {
                colorClass =
                  "border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--fg)]";
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onJump(index)}
                  title={`Q${q.displayNumber} · ${q.subTopic}${q.pyqTag ? ` · PYQ: ${q.pyqTag}` : ""}`}
                  className={cn(
                    "font-mono-num relative h-8 rounded border text-[11px] font-medium transition-colors cursor-pointer",
                    colorClass,
                    isCurrent && "ring-1 ring-[var(--fg)] border-[var(--fg)]"
                  )}
                >
                  {q.displayNumber}
                  {a?.isBookmarked && (
                    <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--fg)]" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});
