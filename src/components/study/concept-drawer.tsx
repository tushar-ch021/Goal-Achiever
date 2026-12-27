"use client";

import { X } from "lucide-react";
import type { ConceptNote } from "@/lib/types";
import { MathText } from "@/components/math-text";
import { Button } from "@/components/ui/primitives";

interface ConceptDrawerProps {
  open: boolean;
  notes: ConceptNote[];
  topicTitle: string;
  onClose: () => void;
}

export function ConceptDrawer({ open, notes, topicTitle, onClose }: ConceptDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/35" onClick={onClose} />
      <aside
        className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[var(--border)] bg-[var(--surface)]"
        role="dialog"
        aria-label="Concept Notes"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--fg)]">Concept Sheet</h2>
            <p className="truncate text-xs text-[var(--fg-subtle)]">{topicTitle}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close concept notes">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {notes.length === 0 ? (
            <p className="rounded-md border border-[var(--border)] px-4 py-8 text-center text-xs text-[var(--fg-subtle)]">
              No theory boxes or formulas were extracted from this document.
            </p>
          ) : (
            notes.map((note, idx) => (
              <section
                key={`${note.title}-${idx}`}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-2">
                  <h3 className="text-sm font-semibold text-[var(--fg)]">{note.title}</h3>
                  <span className="text-[11px] text-[var(--fg-subtle)]">{note.subTopic}</span>
                </div>

                {note.content && (
                  <MathText content={note.content} className="text-sm text-[var(--fg)]" />
                )}

                {note.formulas.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                      Formulas
                    </p>
                    <ul className="space-y-1.5">
                      {note.formulas.map((f, fIdx) => (
                        <li
                          key={fIdx}
                          className="rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                        >
                          <MathText content={f} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {note.workedExamples.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                      Worked Examples
                    </p>
                    {note.workedExamples.map((ex, eIdx) => (
                      <div
                        key={eIdx}
                        className="rounded border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2 text-xs"
                      >
                        <MathText content={ex.problem} className="font-medium text-[var(--fg)]" />
                        <div className="border-t border-[var(--border)] pt-2">
                          <MathText content={ex.solution} className="text-[var(--fg-muted)]" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
