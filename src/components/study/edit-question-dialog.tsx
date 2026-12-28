"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { QuestionDTO, QuestionOption } from "@/lib/types";
import { Button, Input, Textarea } from "@/components/ui/primitives";

interface EditQuestionDialogProps {
  question: QuestionDTO;
  onClose: () => void;
  onSaved: (updated: QuestionDTO) => void;
}

export function EditQuestionDialog({
  question,
  onClose,
  onSaved,
}: EditQuestionDialogProps) {
  const [displayNumber, setDisplayNumber] = useState(question.displayNumber);
  const [subTopic, setSubTopic] = useState(question.subTopic);
  const [pyqTag, setPyqTag] = useState(question.pyqTag ?? "");
  const [questionEn, setQuestionEn] = useState(question.questionEn);
  const [questionHi, setQuestionHi] = useState(question.questionHi ?? "");
  const [options, setOptions] = useState<QuestionOption[]>(
    question.options.length > 0
      ? question.options
      : [
          { label: "A", text: "" },
          { label: "B", text: "" },
          { label: "C", text: "" },
          { label: "D", text: "" },
        ]
  );
  const [correctOption, setCorrectOption] = useState(question.correctOption);
  const [pdfSolution, setPdfSolution] = useState(question.pdfSolution);
  const [hasDiagramWarning, setHasDiagramWarning] = useState(question.hasDiagramWarning);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateOption = (idx: number, text: string) => {
    setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, text } : o)));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/questions/${question.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayNumber,
          subTopic,
          pyqTag: pyqTag.trim() || null,
          questionEn,
          questionHi: questionHi.trim() || null,
          options,
          correctOption,
          pdfSolution,
          hasDiagramWarning,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Update failed.");
      }
      onSaved(data.question);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        role="dialog"
        aria-label="Edit Question"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--fg)]">
            Edit Question Q{question.displayNumber}
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close dialog">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
                Number
              </label>
              <Input
                value={displayNumber}
                onChange={(e) => setDisplayNumber(e.target.value)}
                required
                className="font-mono-num h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
                Sub-topic
              </label>
              <Input
                value={subTopic}
                onChange={(e) => setSubTopic(e.target.value)}
                required
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
                Correct Option
              </label>
              <select
                value={correctOption}
                onChange={(e) =>
                  setCorrectOption(e.target.value as "" | "A" | "B" | "C" | "D")
                }
                className="h-8 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--fg)]"
              >
                <option value="">Unspecified</option>
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
                <option value="D">D</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
              PYQ / Exam Source (optional)
            </label>
            <Input
              value={pyqTag}
              onChange={(e) => setPyqTag(e.target.value)}
              maxLength={80}
              placeholder="e.g., SSC CGL 2023 Tier-1, JEE Main 2024"
              className="h-8 text-xs font-mono-num"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
              Question (English + LaTeX)
            </label>
            <Textarea
              rows={3}
              value={questionEn}
              onChange={(e) => setQuestionEn(e.target.value)}
              required
              className="text-xs font-mono-num"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
              Question (Hindi, optional)
            </label>
            <Textarea
              rows={2}
              value={questionHi}
              onChange={(e) => setQuestionHi(e.target.value)}
              className="text-xs font-hindi"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-[11px] font-medium text-[var(--fg-muted)]">Options</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {options.map((opt, idx) => (
                <div key={opt.label} className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-semibold text-[var(--fg-muted)] w-4">
                    {opt.label}
                  </span>
                  <Input
                    value={opt.text}
                    onChange={(e) => updateOption(idx, e.target.value)}
                    className="h-8 text-xs font-mono-num"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
              PDF Solution
            </label>
            <Textarea
              rows={4}
              value={pdfSolution}
              onChange={(e) => setPdfSolution(e.target.value)}
              className="text-xs font-mono-num"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--fg-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={hasDiagramWarning}
              onChange={(e) => setHasDiagramWarning(e.target.checked)}
              className="rounded border-[var(--border-strong)]"
            />
            Flag as diagram-dependent question
          </label>

          {error && (
            <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
