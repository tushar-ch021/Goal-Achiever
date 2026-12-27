"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Circle, ExternalLink } from "lucide-react";
import { formatReadableDate } from "@/lib/date";
import type { DailyLogSummary, DailyPracticeDTO, TodoDTO } from "@/lib/types";
import { Button, Input, cn } from "@/components/ui/primitives";

interface HistoryClientProps {
  todayKey: string;
  initialDays: DailyLogSummary[];
}

export function HistoryClient({ todayKey, initialDays }: HistoryClientProps) {
  const [days] = useState<DailyLogSummary[]>(initialDays);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDays[0]?.dateKey ?? todayKey
  );
  const [todos, setTodos] = useState<TodoDTO[]>([]);
  const [practice, setPractice] = useState<DailyPracticeDTO[]>([]);
  const [summary, setSummary] = useState<DailyLogSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotice(null);
    fetch(`/api/history?dateKey=${encodeURIComponent(selectedDate)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setTodos(data.todos ?? []);
        setPractice(data.practice ?? []);
        setSummary(data.summary ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDate]);

  const unfinishedCount = todos.filter((t) => !t.isCompleted).length;
  const canCarry = selectedDate < todayKey && unfinishedCount > 0;

  const handleCarry = async () => {
    setCarrying(true);
    setNotice(null);
    try {
      const res = await fetch("/api/todos/carryover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceDateKey: selectedDate,
          targetDateKey: todayKey,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(
          `Carried ${data.carriedCount} task${data.carriedCount === 1 ? "" : "s"} to ${todayKey}.`
        );
      }
    } finally {
      setCarrying(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <h1 className="text-base font-semibold tracking-tight text-[var(--fg)]">
          Daily History
        </h1>
        <div className="flex items-center gap-2">
          <label htmlFor="history-date" className="text-xs text-[var(--fg-subtle)]">
            Jump to date
          </label>
          <Input
            id="history-date"
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(e.target.value);
            }}
            className="h-8 w-auto font-mono-num text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <div className="border-b border-[var(--border)] px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
            Recent Logs ({days.length})
          </div>
          {days.length === 0 ? (
            <p className="p-4 text-xs text-[var(--fg-subtle)]">No recorded days yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)] max-h-[65vh] overflow-y-auto">
              {days.map((d) => {
                const active = d.dateKey === selectedDate;
                return (
                  <li key={d.dateKey}>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(d.dateKey)}
                      className={cn(
                        "flex w-full items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer",
                        active
                          ? "bg-[var(--surface-muted)]"
                          : "hover:bg-[var(--surface-muted)]/60"
                      )}
                    >
                      <div>
                        <p className="font-mono-num text-xs font-medium text-[var(--fg)]">
                          {d.dateKey}
                          {d.dateKey === todayKey ? " · Today" : ""}
                        </p>
                        <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                          {d.completedTasks}/{d.totalTasks} tasks
                          {d.questionsSolvedCount > 0 ? ` · ${d.questionsSolvedCount} Qs` : ""}
                        </p>
                      </div>
                      {d.allCompleted && d.totalTasks > 0 ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-text)]">
                          <Check className="h-3 w-3 stroke-[2.75]" />
                        </span>
                      ) : d.totalTasks > 0 ? (
                        <span className="h-2 w-2 rounded-full bg-[var(--fg-subtle)]" />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="lg:col-span-8 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fg)]">
                {formatReadableDate(selectedDate, { weekday: true })}
              </h2>
              <p className="font-mono-num text-xs text-[var(--fg-subtle)]">
                {summary?.completedTasks ?? 0}/{summary?.totalTasks ?? 0} tasks ·{" "}
                {summary?.questionsSolvedCount ?? 0} questions practiced
              </p>
            </div>
            {canCarry && (
              <Button variant="secondary" size="sm" onClick={handleCarry} disabled={carrying}>
                <span>{carrying ? "Moving..." : `Carry over (${unfinishedCount}) to today`}</span>
                <ArrowRight className="h-3 w-3" />
              </Button>
            )}
          </div>

          <div className="p-4 space-y-5">
            {notice && (
              <div className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-bg)] px-3 py-2 text-xs text-[var(--accent-text)]">
                {notice}
              </div>
            )}

            {loading ? (
              <p className="text-xs text-[var(--fg-subtle)]">Loading...</p>
            ) : (
              <>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                    To-Do Breakdown
                  </h3>
                  {todos.length === 0 ? (
                    <p className="text-xs text-[var(--fg-subtle)]">
                      No tasks recorded on {selectedDate}.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                      {todos.map((t) => (
                        <li key={t.id} className="flex items-start gap-2.5 px-3 py-2.5 text-sm">
                          {t.isCompleted ? (
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)] stroke-[2.5]" />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg-subtle)]" />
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
                              <p className="font-mono-num text-[11px] text-[var(--fg-subtle)] mt-0.5">
                                {[t.tag, t.targetLabel].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </div>
                          <span
                            className={cn(
                              "text-xs shrink-0",
                              t.isCompleted
                                ? "text-[var(--accent-text)]"
                                : "text-[var(--fg-subtle)]"
                            )}
                          >
                            {t.isCompleted ? "Done" : "Missed"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                    Question Sets Practiced
                  </h3>
                  {practice.length === 0 ? (
                    <p className="text-xs text-[var(--fg-subtle)]">
                      No question sets practiced on {selectedDate}.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                      {practice.map((p) => (
                        <li
                          key={p.topicSetId}
                          className="flex items-center justify-between gap-2 px-3 py-2.5"
                        >
                          <div>
                            <p className="text-sm font-medium text-[var(--fg)]">{p.topicTitle}</p>
                            <p className="font-mono-num text-xs text-[var(--fg-subtle)]">
                              {p.attemptedCount} attempted · {p.correctCount} correct
                            </p>
                          </div>
                          <Link
                            href={`/study/${p.topicSetId}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
