"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Circle, ExternalLink, X } from "lucide-react";
import { formatReadableDate } from "@/lib/date";
import type { DailyLogSummary, DailyPracticeDTO, TodoDTO } from "@/lib/types";
import { Button, cn } from "@/components/ui/primitives";

interface DateDrawerProps {
  dateKey: string | null;
  todayKey: string;
  onClose: () => void;
  onCarryOver: (sourceDateKey: string) => Promise<void>;
  onPlanDate?: (dateKey: string) => void;
}

export function DateDrawer({
  dateKey,
  todayKey,
  onClose,
  onCarryOver,
  onPlanDate,
}: DateDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const [todos, setTodos] = useState<TodoDTO[]>([]);
  const [practice, setPractice] = useState<DailyPracticeDTO[]>([]);
  const [summary, setSummary] = useState<DailyLogSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!dateKey) return;
    let active = true;
    setLoading(true);
    setError(null);
    setNotice(null);

    fetch(`/api/history?dateKey=${encodeURIComponent(dateKey)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load date log.");
        return data;
      })
      .then((data) => {
        if (!active) return;
        setTodos(data.todos ?? []);
        setPractice(data.practice ?? []);
        setSummary(data.summary ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load date log.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateKey]);

  if (!dateKey) return null;

  const unfinishedCount = todos.filter((t) => !t.isCompleted).length;
  const canCarryOver = dateKey !== todayKey && dateKey < todayKey && unfinishedCount > 0;

  const handleCarry = async () => {
    setCarrying(true);
    setError(null);
    try {
      await onCarryOver(dateKey);
      setNotice(`Carried unfinished items to ${todayKey}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Carry over failed.");
    } finally {
      setCarrying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/35" onClick={onClose} />
      <aside
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border)] bg-[var(--surface)]"
        role="dialog"
        aria-label={`History for ${dateKey}`}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--fg)]">
              {formatReadableDate(dateKey, { weekday: true })}
            </h2>
            <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
              {dateKey}
              {dateKey === todayKey ? " · Today" : ""}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close drawer">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {loading ? (
            <p className="text-xs text-[var(--fg-subtle)]">Loading...</p>
          ) : error ? (
            <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger)]">
              {error}
            </div>
          ) : (
            <>
              {/* Compact summary */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--fg-subtle)]">
                    Tasks
                  </p>
                  <p className="font-mono-num text-sm font-semibold text-[var(--fg)]">
                    {summary?.completedTasks ?? 0}/{summary?.totalTasks ?? 0}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--fg-subtle)]">
                    Status
                  </p>
                  <p
                    className={cn(
                      "text-xs font-medium mt-0.5",
                      summary?.allCompleted ? "text-[var(--accent-text)]" : "text-[var(--fg-muted)]"
                    )}
                  >
                    {summary?.totalTasks
                      ? summary.allCompleted
                        ? "Completed"
                        : "Partial"
                      : "None"}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--fg-subtle)]">
                    Questions
                  </p>
                  <p className="font-mono-num text-sm font-semibold text-[var(--fg)]">
                    {summary?.questionsSolvedCount ?? 0}
                  </p>
                </div>
              </div>

              {notice && (
                <div className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-bg)] px-3 py-2 text-xs text-[var(--accent-text)]">
                  {notice}
                </div>
              )}

              {/* To-Do History */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                    Tasks
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {onPlanDate && dateKey >= todayKey && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          onPlanDate(dateKey);
                          onClose();
                        }}
                      >
                        {dateKey === todayKey ? "Open today" : "Plan tasks"}
                      </Button>
                    )}
                    {canCarryOver && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleCarry}
                        disabled={carrying}
                      >
                        <span>{carrying ? "Moving..." : `Carry over (${unfinishedCount})`}</span>
                        <ArrowRight className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>

                {todos.length === 0 ? (
                  <p className="rounded-md border border-[var(--border)] px-3 py-4 text-xs text-[var(--fg-subtle)]">
                    No tasks logged on this date.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                    {todos.map((t) => (
                      <li key={t.id} className="flex items-start gap-2.5 px-3 py-2.5 text-xs">
                        {t.isCompleted ? (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-text)] stroke-[2.75]" />
                        ) : (
                          <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--fg-subtle)]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              t.isCompleted
                                ? "line-through text-[var(--fg-subtle)]"
                                : "text-[var(--fg)]"
                            )}
                          >
                            {t.title}
                          </p>
                          {(t.tag || t.targetLabel) && (
                            <p className="mt-0.5 font-mono-num text-[10px] text-[var(--fg-subtle)]">
                              {[t.tag, t.targetLabel].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                        <span
                          className={cn(
                            "text-[10px] shrink-0",
                            t.isCompleted ? "text-[var(--accent-text)]" : "text-[var(--fg-subtle)]"
                          )}
                        >
                          {t.isCompleted ? "Done" : "Missed"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* PDF Practice History */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                  Question Sets Practiced
                </h3>

                {practice.length === 0 ? (
                  <p className="rounded-md border border-[var(--border)] px-3 py-4 text-xs text-[var(--fg-subtle)]">
                    No question sets practiced on this date.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                    {practice.map((p) => {
                      const pct =
                        p.attemptedCount > 0
                          ? Math.round((p.correctCount / p.attemptedCount) * 100)
                          : 0;
                      return (
                        <li
                          key={p.topicSetId}
                          className="flex items-center justify-between gap-2 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-[var(--fg)]">
                              {p.topicTitle}
                            </p>
                            <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                              {p.attemptedCount} attempted · {p.correctCount} correct ({pct}%)
                            </p>
                          </div>
                          <Link
                            href={`/study/${p.topicSetId}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
