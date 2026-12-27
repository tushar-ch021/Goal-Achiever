"use client";

import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Maximize2, Minimize2, X } from "lucide-react";
import {
  buildMonthGrid,
  formatMonthTitle,
  getMonthKey,
  shiftMonthKey,
} from "@/lib/date";
import type { DailyLogSummary } from "@/lib/types";
import { Button, ProgressBar, cn } from "@/components/ui/primitives";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface CompletionCalendarProps {
  todayKey: string;
  monthKey: string;
  selectedDateKey: string | null;
  logs: Record<string, DailyLogSummary>;
  loading?: boolean;
  onMonthChange: (nextMonth: string) => void;
  onSelectDate: (dateKey: string) => void;
}

export function CompletionCalendar({
  todayKey,
  monthKey,
  selectedDateKey,
  logs,
  loading = false,
  onMonthChange,
  onSelectDate,
}: CompletionCalendarProps) {
  const [expanded, setExpanded] = useState(false);
  const cells = buildMonthGrid(monthKey);

  const monthPrefix = `${monthKey}-`;
  const monthEntries = Object.values(logs).filter((l) => l.dateKey.startsWith(monthPrefix));
  const completedDaysInMonth = monthEntries.filter(
    (l) => l.allCompleted && l.totalTasks > 0
  ).length;
  const activeDaysInMonth = monthEntries.filter((l) => l.totalTasks > 0).length;
  const monthQuestions = monthEntries.reduce((s, l) => s + l.questionsSolvedCount, 0);

  const renderGrid = (isFull: boolean) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--fg)]">
            {formatMonthTitle(monthKey)}
          </h2>
          <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            {completedDaysInMonth}/{activeDaysInMonth || 0} days cleared
            {monthQuestions > 0 ? ` · ${monthQuestions} Qs` : ""}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onMonthChange(shiftMonthKey(monthKey, -1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onMonthChange(getMonthKey(todayKey))}
          >
            Today
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onMonthChange(shiftMonthKey(monthKey, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setExpanded((v) => !v)}
            aria-label={isFull ? "Collapse calendar" : "Expand calendar"}
          >
            {isFull ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      <ProgressBar
        value={completedDaysInMonth}
        max={Math.max(1, activeDaysInMonth)}
        className="h-1"
      />

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="py-1 text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]"
          >
            {day}
          </div>
        ))}
      </div>

      <div
        className={cn(
          "grid grid-cols-7 gap-1.5 transition-opacity",
          loading && "opacity-60"
        )}
      >
        {cells.map((cell) => {
          const log = logs[cell.dateKey];
          const isToday = cell.dateKey === todayKey;
          const isSelected = cell.dateKey === selectedDateKey;
          const hasTasks = Boolean(log && log.totalTasks > 0);
          const allDone = Boolean(log && log.allCompleted && log.totalTasks > 0);
          const partial = hasTasks && !allDone;
          const qCount = log?.questionsSolvedCount ?? 0;
          const ratioPct =
            hasTasks && log ? Math.round((log.completedTasks / log.totalTasks) * 100) : 0;

          return (
            <button
              key={cell.dateKey}
              type="button"
              onClick={() => onSelectDate(cell.dateKey)}
              className={cn(
                "group relative flex flex-col justify-between rounded-md border transition-all cursor-pointer overflow-hidden",
                isFull ? "h-22 p-2 items-start" : "h-13 p-1.5 items-center",
                !cell.inCurrentMonth && "opacity-30",
                allDone
                  ? "border-[var(--accent-border)] bg-[var(--accent-bg)]"
                  : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]",
                isToday && "ring-1 ring-[var(--fg)] border-[var(--fg)]",
                isSelected && !isToday && "border-[var(--border-strong)] bg-[var(--surface-muted)]"
              )}
              aria-label={`${cell.dateKey}${allDone ? ", all tasks completed" : partial ? `, ${log.completedTasks} of ${log.totalTasks} tasks completed` : ""}`}
            >
              <div className={cn("flex w-full items-center", isFull ? "justify-between" : "justify-center")}>
                <span
                  className={cn(
                    "font-mono-num text-[11px] leading-none",
                    isToday
                      ? "font-semibold text-[var(--fg)]"
                      : allDone
                        ? "font-medium text-[var(--accent-text)]"
                        : "text-[var(--fg-muted)]"
                  )}
                >
                  {cell.dayNumber}
                </span>

                {isFull && qCount > 0 && (
                  <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                    {qCount}Q
                  </span>
                )}
              </div>

              <div className={cn("flex w-full items-center", isFull ? "justify-between" : "justify-center")}>
                {allDone ? (
                  <span className="inline-flex items-center gap-1 text-[var(--accent-text)]">
                    <Check className={cn("stroke-[3]", isFull ? "h-4 w-4" : "h-3.5 w-3.5")} />
                    {isFull && (
                      <span className="font-mono-num text-[10px] font-medium">
                        {log.completedTasks}/{log.totalTasks}
                      </span>
                    )}
                  </span>
                ) : partial ? (
                  <span className="font-mono-num text-[10px] leading-none text-[var(--fg-subtle)]">
                    {log.completedTasks}/{log.totalTasks}
                  </span>
                ) : qCount > 0 ? (
                  <span className="font-mono-num text-[9px] leading-none text-[var(--fg-subtle)]">
                    {qCount}Q
                  </span>
                ) : (
                  <span className="h-3" />
                )}
              </div>

              {/* Crisp inline bottom progress bar for partial days */}
              {partial && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--border)]"
                  aria-hidden="true"
                >
                  <span
                    className="block h-full bg-[var(--fg-muted)]"
                    style={{ width: `${ratioPct}%` }}
                  />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Compact legend */}
      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border)] text-[11px] text-[var(--fg-subtle)]">
        <span className="inline-flex items-center gap-1">
          <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded border border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-text)]">
            <Check className="h-2.5 w-2.5 stroke-[3]" />
          </span>
          All done
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-3 rounded-sm bg-[var(--fg-muted)]" />
          Partial
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-3.5 w-3.5 rounded border border-[var(--fg)]" />
          Today
        </span>
      </div>
    </div>
  );

  return (
    <>
      <section className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
        {renderGrid(false)}
      </section>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-3xl rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-end">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setExpanded(false)}
                aria-label="Close expanded calendar"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {renderGrid(true)}
          </div>
        </div>
      )}
    </>
  );
}
