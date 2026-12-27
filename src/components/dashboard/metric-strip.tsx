"use client";

import { useMemo } from "react";
import { Check, Flame, Target, TrendingUp } from "lucide-react";
import { shiftDateKey } from "@/lib/date";
import type { DailyLogSummary } from "@/lib/types";
import { cn } from "@/components/ui/primitives";

interface MetricStripProps {
  todayKey: string;
  logs: Record<string, DailyLogSummary>;
  todayCompleted: number;
  todayTotal: number;
  libraryTotals: {
    topicCount: number;
    totalQuestions: number;
    totalSolved: number;
    totalCorrect: number;
  };
  onSelectDate: (dateKey: string) => void;
}

function Ring({
  value,
  max,
  size = 40,
  stroke = 3.5,
  color = "var(--accent)",
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const offset = circ * (1 - pct);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        className="transition-all duration-300"
      />
    </svg>
  );
}

export function MetricStrip({
  todayKey,
  logs,
  todayCompleted,
  todayTotal,
  libraryTotals,
  onSelectDate,
}: MetricStripProps) {
  const todayPct = todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0;
  const todayAllDone = todayTotal > 0 && todayCompleted === todayTotal;
  const todayQuestions = logs[todayKey]?.questionsSolvedCount ?? 0;

  const accuracyPct =
    libraryTotals.totalSolved > 0
      ? Math.round((libraryTotals.totalCorrect / libraryTotals.totalSolved) * 100)
      : null;

  const { streak, last7 } = useMemo(() => {
    let count = 0;
    const todayLog = logs[todayKey];
    const startOffset =
      todayLog && todayLog.allCompleted && todayLog.totalTasks > 0 ? 0 : -1;

    for (let i = startOffset; i >= -83; i--) {
      const key = shiftDateKey(todayKey, i);
      const entry = logs[key];
      if (entry && entry.allCompleted && entry.totalTasks > 0) {
        count += 1;
      } else {
        break;
      }
    }

    const days = [];
    for (let i = -6; i <= 0; i++) {
      const key = shiftDateKey(todayKey, i);
      const entry = logs[key];
      const done = Boolean(entry && entry.allCompleted && entry.totalTasks > 0);
      const partial = Boolean(entry && entry.totalTasks > 0 && !entry.allCompleted);
      days.push({ key, done, partial, label: key.slice(8) });
    }
    return { streak: count, last7: days };
  }, [logs, todayKey]);

  const solvedPct =
    libraryTotals.totalQuestions > 0
      ? Math.round((libraryTotals.totalSolved / libraryTotals.totalQuestions) * 100)
      : 0;

  return (
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Study metrics">
      {/* Today's progress */}
      <div className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
            Today
          </p>
          <p className="mt-1 font-mono-num text-xl font-semibold tracking-tight text-[var(--fg)]">
            {todayCompleted}
            <span className="text-sm font-normal text-[var(--fg-subtle)]">/{todayTotal}</span>
          </p>
          <p
            className={cn(
              "mt-0.5 font-mono-num text-[11px]",
              todayAllDone ? "text-[var(--accent-text)] font-medium" : "text-[var(--fg-subtle)]"
            )}
          >
            {todayAllDone ? "All complete" : `${todayPct}% done`}
          </p>
        </div>
        <div className="relative flex items-center justify-center shrink-0">
          <Ring value={todayCompleted} max={todayTotal} size={44} stroke={3.5} />
          <span className="absolute flex items-center justify-center text-[var(--fg)]">
            {todayAllDone ? (
              <Check className="h-4 w-4 text-[var(--accent-text)] stroke-[2.75]" />
            ) : (
              <span className="font-mono-num text-[10px] font-medium text-[var(--fg-muted)]">
                {todayPct}%
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Streak */}
      <div className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
              Streak
            </p>
            <p className="mt-1 font-mono-num text-xl font-semibold tracking-tight text-[var(--fg)]">
              {streak}
              <span className="ml-1 text-xs font-normal text-[var(--fg-subtle)]">
                {streak === 1 ? "day" : "days"}
              </span>
            </p>
          </div>
          <span
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-md border",
              streak > 0
                ? "border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-text)]"
                : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-subtle)]"
            )}
          >
            <Flame className="h-3.5 w-3.5" />
          </span>
        </div>

        <div className="mt-2 flex items-center gap-1" aria-label="Last 7 days">
          {last7.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => onSelectDate(d.key)}
              title={d.key}
              className={cn(
                "h-2 flex-1 rounded-[2px] border transition-colors cursor-pointer",
                d.done
                  ? "border-[var(--accent)] bg-[var(--accent)]"
                  : d.partial
                    ? "border-[var(--border-strong)] bg-[var(--surface-hover)]"
                    : "border-[var(--border)] bg-[var(--surface-muted)]",
                d.key === todayKey && "ring-1 ring-[var(--fg)]/40"
              )}
            />
          ))}
        </div>
      </div>

      {/* Question Bank Progress */}
      <div className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
            Questions
          </p>
          <p className="mt-1 font-mono-num text-xl font-semibold tracking-tight text-[var(--fg)]">
            {libraryTotals.totalSolved}
            <span className="text-sm font-normal text-[var(--fg-subtle)]">
              /{libraryTotals.totalQuestions}
            </span>
          </p>
          <p className="mt-0.5 font-mono-num text-[11px] text-[var(--fg-subtle)]">
            {todayQuestions} today · {solvedPct}% bank
          </p>
        </div>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-muted)]">
          <Target className="h-4 w-4" />
        </span>
      </div>

      {/* Accuracy */}
      <div className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
            Accuracy
          </p>
          <p className="mt-1 font-mono-num text-xl font-semibold tracking-tight text-[var(--fg)]">
            {accuracyPct !== null ? `${accuracyPct}%` : "—"}
          </p>
          <p className="mt-0.5 font-mono-num text-[11px] text-[var(--fg-subtle)]">
            {libraryTotals.totalSolved > 0
              ? `${libraryTotals.totalCorrect} correct · ${libraryTotals.topicCount} sets`
              : `${libraryTotals.topicCount} ${libraryTotals.topicCount === 1 ? "set" : "sets"} ready`}
          </p>
        </div>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-muted)]">
          <TrendingUp className="h-4 w-4" />
        </span>
      </div>
    </section>
  );
}
