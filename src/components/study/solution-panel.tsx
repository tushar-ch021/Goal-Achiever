"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { QuestionDTO } from "@/lib/types";
import { MathText } from "@/components/math-text";
import { cn } from "@/components/ui/primitives";

interface SolutionPanelProps {
  question: QuestionDTO;
  expanded: boolean;
  onToggle: () => void;
}

export function SolutionPanel({ question, expanded, onToggle }: SolutionPanelProps) {
  const [activeTab, setActiveTab] = useState(0);
  const hasPrimary = Boolean(question.pdfSolution.trim());
  const hasAlts = question.alternateMethods.length > 0;
  const hasAny = hasPrimary || hasAlts || Boolean(question.correctOption);

  if (!hasAny) return null;

  const tabs = [
    ...(hasPrimary ? [{ label: "PDF Method", content: question.pdfSolution }] : []),
    ...question.alternateMethods.map((m) => ({ label: m.label, content: m.steps })),
  ];
  const safeTab = activeTab < tabs.length ? activeTab : 0;

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-[var(--surface-muted)]/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            Solution
          </span>
          {expanded && question.correctOption && (
            <span className="font-mono-num rounded border border-[var(--accent-border)] bg-[var(--accent-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-text)]">
              Ans: {question.correctOption}
            </span>
          )}
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-[var(--fg-subtle)]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[var(--fg-subtle)]" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-[var(--border)] px-4 py-3 space-y-3">
          {tabs.length > 1 && (
            <div className="flex flex-wrap gap-1 border-b border-[var(--border)] pb-2">
              {tabs.map((tab, idx) => (
                <button
                  key={`${tab.label}-${idx}`}
                  type="button"
                  onClick={() => setActiveTab(idx)}
                  className={cn(
                    "rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    idx === safeTab
                      ? "bg-[var(--surface-muted)] text-[var(--fg)] border border-[var(--border)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)] border border-transparent"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {tabs[safeTab] ? (
            <MathText
              content={tabs[safeTab].content}
              className="text-sm text-[var(--fg)]"
            />
          ) : (
            <p className="text-xs text-[var(--fg-subtle)]">
              Answer key: <span className="font-mono-num font-semibold">{question.correctOption}</span>. No written PDF solution was extracted.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
