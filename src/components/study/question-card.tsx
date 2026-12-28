"use client";

import { memo, useEffect, useState, type MutableRefObject } from "react";
import {
  AlertTriangle,
  Bookmark,
  Check,
  Flag,
  Pencil,
  RotateCcw,
  X,
} from "lucide-react";
import type { QuestionDTO } from "@/lib/types";
import { MathText } from "@/components/math-text";
import { Button, Textarea, cn } from "@/components/ui/primitives";
import { QuestionTimer } from "./question-timer";

export type LanguageMode = "en" | "hi" | "both";

interface QuestionCardProps {
  question: QuestionDTO;
  language: LanguageMode;
  savingAttempt: boolean;
  timersRef: MutableRefObject<Record<string, number>>;
  timerAutoPause: boolean;
  pendingAutoNext: boolean;
  onCancelAutoNext: () => void;
  onSelectOption: (option: "A" | "B" | "C" | "D" | null) => void;
  onToggleReview: () => void;
  onToggleBookmark: () => void;
  onSaveNote: (note: string) => Promise<void>;
  onOpenEdit: () => void;
}

export const QuestionCard = memo(function QuestionCard({
  question,
  language,
  savingAttempt,
  timersRef,
  timerAutoPause,
  pendingAutoNext,
  onCancelAutoNext,
  onSelectOption,
  onToggleReview,
  onToggleBookmark,
  onSaveNote,
  onOpenEdit,
}: QuestionCardProps) {
  const attempt = question.attempt;
  const selected = attempt?.selectedOption ?? null;
  const isAnswered = selected !== null;
  const [noteOpen, setNoteOpen] = useState(Boolean(attempt?.userNote));
  const [noteDraft, setNoteDraft] = useState(attempt?.userNote ?? "");
  const [noteStatus, setNoteStatus] = useState<"idle" | "saving" | "saved">("idle");

  useEffect(() => {
    setNoteDraft(attempt?.userNote ?? "");
    setNoteOpen(Boolean(attempt?.userNote));
    setNoteStatus("idle");
  }, [question.id, attempt?.userNote]);

  const handleSaveNote = async () => {
    setNoteStatus("saving");
    try {
      await onSaveNote(noteDraft);
      setNoteStatus("saved");
    } catch {
      setNoteStatus("idle");
    }
  };

  const showEn = language === "en" || language === "both" || !question.questionHi;
  const showHi = Boolean(question.questionHi && (language === "hi" || language === "both"));

  return (
    <article className="rounded-lg border border-[var(--border)] bg-[var(--surface)]">
      {/* Header metadata bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-num rounded border border-[var(--border-strong)] bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-semibold text-[var(--fg)]">
            Q{question.displayNumber}
          </span>
          <span className="rounded border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--fg-muted)]">
            {question.subTopic}
          </span>
          {question.pyqTag && (
            <span
              className="inline-flex items-center gap-1.5 rounded border border-[var(--border-strong)] bg-[var(--info-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--info-text)]"
              title={`Previous Year Question: ${question.pyqTag}`}
            >
              <span className="font-mono-num text-[9px] font-semibold uppercase tracking-wider opacity-75">
                PYQ
              </span>
              <span className="font-mono-num">{question.pyqTag}</span>
            </span>
          )}
          {isAnswered && question.correctOption && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium",
                selected === question.correctOption
                  ? "border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-text)]"
                  : "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]"
              )}
            >
              <span>
                {selected === question.correctOption
                  ? pendingAutoNext
                    ? "Correct · Next..."
                    : "Correct"
                  : `Wrong · Ans ${question.correctOption}`}
              </span>
              {pendingAutoNext && (
                <button
                  type="button"
                  onClick={onCancelAutoNext}
                  className="underline underline-offset-2 text-[var(--fg)] hover:opacity-75 cursor-pointer"
                >
                  Stay
                </button>
              )}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <QuestionTimer
            questionId={question.id}
            timersRef={timersRef}
            autoPause={timerAutoPause || isAnswered}
          />
          <div className="h-4 w-px bg-[var(--border)] mx-0.5" aria-hidden="true" />
          <Button
            variant={attempt?.isMarkedForReview ? "secondary" : "ghost"}
            size="sm"
            onClick={onToggleReview}
            className={cn(
              attempt?.isMarkedForReview &&
                "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn)]"
            )}
          >
            <Flag className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Review</span>
          </Button>
          <Button
            variant={attempt?.isBookmarked ? "secondary" : "ghost"}
            size="sm"
            onClick={onToggleBookmark}
            className={cn(attempt?.isBookmarked && "border-[var(--fg)] text-[var(--fg)]")}
          >
            <Bookmark
              className={cn("h-3.5 w-3.5", attempt?.isBookmarked && "fill-current")}
            />
            <span className="hidden sm:inline">Hard</span>
          </Button>
          {isAnswered && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSelectOption(null)}
              disabled={savingAttempt}
              title="Reset attempt"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenEdit}
            title="Edit extracted question"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Diagram warning */}
      {question.hasDiagramWarning && (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3 py-2 text-xs text-[var(--warn)]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Original PDF referenced a figure or diagram. Verify visually if needed.</span>
        </div>
      )}

      {/* Statement */}
      <div className="px-4 py-4 space-y-3">
        {showEn && (
          <MathText
            content={question.questionEn}
            className="text-[15px] text-[var(--fg)] leading-relaxed"
          />
        )}
        {showHi && question.questionHi && (
          <MathText
            content={question.questionHi}
            hindi
            className={cn(
              "text-[15px] text-[var(--fg)]",
              showEn && "pt-3 border-t border-[var(--border)]/70"
            )}
          />
        )}
      </div>

      {/* Interactive Options */}
      <div className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {question.options.map((opt) => {
          const isSelected = selected === opt.label;
          const hasKey = Boolean(question.correctOption);
          const isCorrectOpt = hasKey && question.correctOption === opt.label;

          let stateStyle =
            "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]";

          if (isAnswered && hasKey) {
            if (isCorrectOpt) {
              stateStyle = "border-[var(--accent-border)] bg-[var(--accent-bg)]";
            } else if (isSelected) {
              stateStyle = "border-[var(--danger-border)] bg-[var(--danger-bg)]";
            }
          } else if (isSelected) {
            stateStyle = "border-[var(--fg)] bg-[var(--surface-muted)]";
          }

          return (
            <button
              key={opt.label}
              type="button"
              disabled={savingAttempt}
              onClick={() => onSelectOption(opt.label)}
              className={cn(
                "flex items-start gap-3 rounded-md border px-3 py-2.5 text-left transition-colors cursor-pointer",
                stateStyle
              )}
            >
              <span
                className={cn(
                  "font-mono-num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[11px] font-semibold",
                  isAnswered && hasKey && isCorrectOpt
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white dark:text-[#0d1510]"
                    : isAnswered && hasKey && isSelected && !isCorrectOpt
                      ? "border-[var(--danger)] bg-[var(--danger)] text-white"
                      : isSelected
                        ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--primary-fg)]"
                        : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg-muted)]"
                )}
              >
                {isAnswered && hasKey && isCorrectOpt ? (
                  <Check className="h-3 w-3 stroke-[3]" />
                ) : isAnswered && hasKey && isSelected && !isCorrectOpt ? (
                  <X className="h-3 w-3 stroke-[3]" />
                ) : (
                  opt.label
                )}
              </span>
              <MathText
                content={opt.text}
                inline
                className="min-w-0 flex-1 text-sm text-[var(--fg)] leading-snug"
              />
            </button>
          );
        })}
      </div>

      {/* Personal scratchpad */}
      <div className="border-t border-[var(--border)] px-4 py-2.5">
        {!noteOpen ? (
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="text-xs text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
          >
            + Personal note
          </button>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`note-${question.id}`}
                className="text-[11px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]"
              >
                Personal Note
              </label>
              {noteStatus === "saved" && (
                <span className="text-[11px] text-[var(--accent-text)]">Saved</span>
              )}
            </div>
            <Textarea
              id={`note-${question.id}`}
              rows={2}
              value={noteDraft}
              onChange={(e) => {
                setNoteDraft(e.target.value);
                if (noteStatus === "saved") setNoteStatus("idle");
              }}
              placeholder="Write your takeaway, mistake, or shortcut..."
              className="text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              {!noteDraft && (
                <Button variant="ghost" size="sm" onClick={() => setNoteOpen(false)}>
                  Close
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSaveNote}
                disabled={noteStatus === "saving"}
              >
                {noteStatus === "saving" ? "Saving..." : "Save note"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
});
