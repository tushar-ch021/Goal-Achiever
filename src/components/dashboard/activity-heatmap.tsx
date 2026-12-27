"use client";

import { useMemo } from "react";
import { shiftDateKey } from "@/lib/date";
import type { DailyLogSummary } from "@/lib/types";
import { cn } from "@/components/ui/primitives";

interface ActivityHeatmapProps {
  todayKey: string;
  logs: Record<string, DailyLogSummary>;
  selectedDateKey: string | null;
  onSelectDate: (dateKey: string) => void;
}

function getIntensityLevel(log: DailyLogSummary | undefined): 0 | 1 | 2 | 3 | 4 {
  if (!log) return 0;
  const score =
    (log.allCompleted && log.totalTasks > 0 ? 3 : log.completedTasks > 0 ? 1 : 0) +
    (log.questionsSolvedCount >= 20 ? 3 : log.questionsSolvedCount >= 8 ? 2 : log.questionsSolvedCount > 0 ? 1 : 0);

  if (score <= 0) return 0;
  if (score === 1) return 1;
  if (score === 2) return 2;
  if (score <= 4) return 3;
  return 4;
}

export function ActivityHeatmap({
  todayKey,
  logs,
  selectedDateKey,
  onSelectDate,
}: ActivityHeatmapProps) {
  const { columns, totalQs, activeDays, completedDays } = useMemo(() => {
    const startKey = shiftDateKey(todayKey, -83); // 12 weeks
    const cols: { dateKey: string; level: 0 | 1 | 2 | 3 | 4; log?: DailyLogSummary }[][] = [];
    let current: { dateKey: string; level: 0 | 1 | 2 | 3 | 4; log?: DailyLogSummary }[] = [];
    let qs = 0;
    let active = 0;
    let completed = 0;

    for (let i = 0; i < 84; i++) {
      const key = shiftDateKey(startKey, i);
      const log = logs[key];
      const level = getIntensityLevel(log);
      if (log) {
        qs += log.questionsSolvedCount;
        if (log.completedTasks > 0 || log.questionsSolvedCount > 0) active += 1;
        if (log.allCompleted && log.totalTasks > 0) completed += 1;
      }
      current.push({ dateKey: key, level, log });
      if (current.length === 7) {
        cols.push(current);
        current = [];
      }
    }

    return { columns: cols, totalQs: qs, activeDays: active, completedDays: completed };
  }, [todayKey, logs]);

  return (
    <section className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            12-Week Consistency
          </h2>
          <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            {activeDays} active · {completedDays} green · {totalQs} Qs
          </p>
        </div>

        <div className="flex items-center gap-1 text-[10px] text-[var(--fg-subtle)]">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className={cn("h-2.5 w-2.5 rounded-[2px] border", `hm-${lvl}`)}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-0.5">
        <div className="grid grid-flow-col auto-cols-[minmax(14px,1fr)] gap-1 min-w-[260px]">
          {columns.map((col, colIdx) => (
            <div key={colIdx} className="grid grid-rows-7 gap-1">
              {col.map(({ dateKey, level, log }) => {
                const isToday = dateKey === todayKey;
                const isSelected = dateKey === selectedDateKey;
                const tooltip = `${dateKey}: ${log?.completedTasks ?? 0}/${log?.totalTasks ?? 0} tasks, ${log?.questionsSolvedCount ?? 0} Qs`;
                return (
                  <button
                    key={dateKey}
                    type="button"
                    onClick={() => onSelectDate(dateKey)}
                    title={tooltip}
                    aria-label={tooltip}
                    className={cn(
                      "aspect-square w-full rounded-[3px] border transition-transform hover:scale-110 cursor-pointer",
                      `hm-${level}`,
                      isToday && "ring-1 ring-[var(--fg)] ring-offset-1 ring-offset-[var(--surface)]",
                      isSelected && !isToday && "ring-1 ring-[var(--border-strong)]"
                    )}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
