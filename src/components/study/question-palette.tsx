"use client";

import { memo, useMemo, useState } from "react";
import { CornerDownRight } from "lucide-react";
import type { QuestionDTO } from "@/lib/types";
import { Button, cn } from "@/components/ui/primitives";

interface QuestionPaletteProps {
  questions: QuestionDTO[];
  currentIndex: number;
  lastSolvedOrderIndex: number | null;
  onJump: (index: number) => void;
}

type StatusFilter = "all" | "unattempted" | "correct" | "wrong" | "review" | "bookmarked";

export const QuestionPalette = memo(function QuestionPalette({
  questions,
  currentIndex,
  lastSolvedOrderIndex,
  onJump,
}: QuestionPaletteProps) {
  const [subTopicFilter, setSubTopicFilter] = useState<string>("__all__");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const subTopics = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions) {
      if (q.subTopic) set.add(q.subTopic);
    }
    return Array.from(set).sort();
  }, [questions]);

  const counts = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let review = 0;
    let unattempted = 0;
    let attempted = 0;

    for (const q of questions) {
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
    return { correct, wrong, review, unattempted, attempted };
  }, [questions]);

  const filtered = useMemo(() => {
    return questions
      .map((q, index) => ({ q, index }))
      .filter(({ q }) => {
        if (subTopicFilter !== "__all__" && q.subTopic !== subTopicFilter) return false;
        const a = q.attempt;
        if (statusFilter === "unattempted") return !a?.selectedOption;
        if (statusFilter === "correct") return a?.isCorrect === true;
        if (statusFilter === "wrong") return a?.isCorrect === false;
        if (statusFilter === "review") return Boolean(a?.isMarkedForReview);
        if (statusFilter === "bookmarked") return Boolean(a?.isBookmarked);
        return true;
      });
  }, [questions, subTopicFilter, statusFilter]);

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

        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={subTopicFilter}
            onChange={(e) => setSubTopicFilter(e.target.value)}
            aria-label="Filter by sub-topic"
            className="h-7 rounded border border-[var(--border)] bg-[var(--bg)] px-2 text-[11px] text-[var(--fg)] focus:outline-none"
          >
            <option value="__all__">All sub-topics</option>
            {subTopics.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by status"
            className="h-7 rounded border border-[var(--border)] bg-[var(--bg)] px-2 text-[11px] text-[var(--fg)] focus:outline-none"
          >
            <option value="all">All status</option>
            <option value="unattempted">Unattempted</option>
            <option value="correct">Correct</option>
            <option value="wrong">Wrong</option>
            <option value="review">Review</option>
            <option value="bookmarked">Hard</option>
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
                  title={`Q${q.displayNumber} · ${q.subTopic}`}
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
