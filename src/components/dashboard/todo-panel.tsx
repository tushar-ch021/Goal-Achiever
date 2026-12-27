"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  Plus,
  Trash2,
} from "lucide-react";
import { formatReadableDate, shiftDateKey } from "@/lib/date";
import type { TodoDTO, TodoPriority } from "@/lib/types";
import { Button, Input, ProgressBar, cn } from "@/components/ui/primitives";

type FilterMode = "all" | "active" | "done";

interface TodoPanelProps {
  dateKey: string;
  todayKey: string;
  tomorrowKey: string;
  todos: TodoDTO[];
  loadingDate?: boolean;
  topicSuggestions: string[];
  yesterdayKey: string;
  yesterdayUnfinishedCount: number;
  onChangeDate: (nextDateKey: string) => void;
  onAdd: (payload: {
    title: string;
    tag: string | null;
    targetLabel: string | null;
    priority: TodoPriority;
  }) => Promise<void>;
  onToggle: (id: string, nextCompleted: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onCarryOverYesterday: () => Promise<void>;
}

const PRIORITY_RAIL: Record<TodoPriority, string> = {
  high: "bg-[var(--danger)]",
  medium: "bg-[var(--border-strong)]",
  low: "bg-transparent",
};

const PRIORITY_BADGE: Record<TodoPriority, string> = {
  high: "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]",
  medium: "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-muted)]",
  low: "border-[var(--border)] bg-transparent text-[var(--fg-subtle)]",
};

export function TodoPanel({
  dateKey,
  todayKey,
  tomorrowKey,
  todos,
  loadingDate = false,
  topicSuggestions,
  yesterdayKey,
  yesterdayUnfinishedCount,
  onChangeDate,
  onAdd,
  onToggle,
  onDelete,
  onCarryOverYesterday,
}: TodoPanelProps) {
  const [title, setTitle] = useState("");
  const [tag, setTag] = useState("");
  const [targetLabel, setTargetLabel] = useState("");
  const [priority, setPriority] = useState<TodoPriority>("medium");
  const [showMeta, setShowMeta] = useState(false);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [submitting, setSubmitting] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const completedCount = todos.filter((t) => t.isCompleted).length;
  const activeCount = todos.length - completedCount;
  const totalCount = todos.length;
  const allDone = totalCount > 0 && completedCount === totalCount;

  const visibleTodos = todos
    .filter((t) => {
      if (filter === "active") return !t.isCompleted;
      if (filter === "done") return t.isCompleted;
      return true;
    })
    .sort((a, b) => {
      if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
      const rank: Record<TodoPriority, number> = { high: 0, medium: 1, low: 2 };
      return rank[a.priority] - rank[b.priority];
    });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setError(null);
    setSubmitting(true);
    try {
      await onAdd({
        title: trimmed,
        tag: tag.trim() || null,
        targetLabel: targetLabel.trim() || null,
        priority,
      });
      setTitle("");
      setTag("");
      setTargetLabel("");
      setPriority("medium");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add task.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCarry = async () => {
    setCarrying(true);
    setError(null);
    try {
      await onCarryOverYesterday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Carry over failed.");
    } finally {
      setCarrying(false);
    }
  };

  const isToday = dateKey === todayKey;
  const isTomorrow = dateKey === tomorrowKey;
  const isFuture = dateKey > todayKey;
  const heading = isToday
    ? "Today's Study Plan"
    : isTomorrow
      ? "Tomorrow's Study Plan"
      : "Study Plan";

  return (
    <section className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      {/* Header */}
      <div className="border-b border-[var(--border)] px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-[var(--fg)]">
                {heading}
              </h2>
              {isFuture && (
                <span className="rounded border border-[var(--border-strong)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--fg-muted)]">
                  Planned
                </span>
              )}
              {allDone && (
                <span className="inline-flex items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-bg)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--accent-text)]">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                  Cleared
                </span>
              )}
            </div>
            <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
              {formatReadableDate(dateKey, { weekday: true })}
            </p>
          </div>

          <div
            className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
            role="tablist"
            aria-label="Filter tasks"
          >
            {(
              [
                { id: "all", label: "All", count: totalCount },
                { id: "active", label: "Active", count: activeCount },
                { id: "done", label: "Done", count: completedCount },
              ] as { id: FilterMode; label: string; count: number }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  filter === tab.id
                    ? "bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)] border border-transparent"
                )}
              >
                <span>{tab.label}</span>
                <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Date Switcher (Today / Tomorrow / Any Date) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="inline-flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => onChangeDate(shiftDateKey(dateKey, -1))}
              aria-label="Previous day"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant={isToday ? "primary" : "secondary"}
              size="sm"
              className="h-7 px-2.5 text-[11px]"
              onClick={() => onChangeDate(todayKey)}
            >
              Today
            </Button>
            <Button
              variant={isTomorrow ? "primary" : "secondary"}
              size="sm"
              className="h-7 px-2.5 text-[11px]"
              onClick={() => onChangeDate(tomorrowKey)}
            >
              Tomorrow
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => onChangeDate(shiftDateKey(dateKey, 1))}
              aria-label="Next day"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <Input
            type="date"
            value={dateKey}
            onChange={(e) => {
              if (e.target.value) onChangeDate(e.target.value);
            }}
            aria-label="Pick study plan date"
            className="h-7 w-auto font-mono-num text-[11px] px-2"
          />
        </div>
      </div>

      <ProgressBar
        value={completedCount}
        max={totalCount}
        className="h-1 rounded-none border-x-0 border-t-0"
      />

      {isToday && yesterdayUnfinishedCount > 0 && (
        <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3 py-2 text-xs">
          <span className="text-[var(--fg)]">
            <span className="font-mono-num font-semibold">{yesterdayUnfinishedCount}</span>{" "}
            unfinished from <span className="font-mono-num">{yesterdayKey}</span>
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCarry}
            disabled={carrying}
          >
            <span>{carrying ? "Moving..." : "Carry over"}</span>
            <ArrowRight className="h-3 w-3" />
          </Button>
        </div>
      )}

      {/* Quick-add composer */}
      <form onSubmit={handleSubmit} className="p-4 border-b border-[var(--border)] space-y-2.5 bg-[var(--bg)]/50">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add task (e.g., Ratio sheet Q1–Q40)"
              maxLength={180}
              aria-label="Task title"
              className="pr-10"
            />
            <span className="pointer-events-none hidden sm:inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1 py-0.5 text-[10px] text-[var(--fg-subtle)] absolute right-2 top-1/2 -translate-y-1/2">
              <CornerDownLeft className="h-2.5 w-2.5" />
            </span>
          </div>
          <Button type="submit" variant="primary" disabled={submitting || !title.trim()}>
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(["low", "medium", "high"] as TodoPriority[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={cn(
                  "rounded border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide transition-colors cursor-pointer",
                  priority === p
                    ? PRIORITY_BADGE[p]
                    : "border-transparent text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)]"
                )}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowMeta((v) => !v)}
            className="text-[11px] font-medium text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
          >
            {showMeta ? "Hide tag / target" : "+ Tag & target"}
          </button>
        </div>

        {showMeta && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
            <Input
              list="ga-topic-tags"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Subject / topic tag"
              maxLength={40}
              className="h-8 text-xs"
              aria-label="Subject or topic tag"
            />
            <datalist id="ga-topic-tags">
              {topicSuggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <Input
              value={targetLabel}
              onChange={(e) => setTargetLabel(e.target.value)}
              placeholder="Target (e.g., 45m, 30 Qs)"
              maxLength={40}
              className="h-8 text-xs font-mono-num"
              aria-label="Target duration or question count"
            />
          </div>
        )}

        {error && (
          <p className="text-xs text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}
      </form>

      {/* Task rows */}
      <div className={cn("divide-y divide-[var(--border)] transition-opacity", loadingDate && "opacity-60")}>
        {loadingDate && todos.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-[var(--fg-subtle)]">
            Loading {dateKey}...
          </div>
        ) : visibleTodos.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-[var(--fg-subtle)]">
            {todos.length === 0
              ? `No tasks logged for ${dateKey}.`
              : filter === "active"
                ? "All tasks completed."
                : "No completed tasks yet."}
          </div>
        ) : (
          visibleTodos.map((todo) => (
            <div
              key={todo.id}
              className="group relative flex items-start gap-3 px-4 py-3 hover:bg-[var(--surface-muted)]/60 transition-colors"
            >
              {/* Priority hairline rail */}
              <span
                className={cn(
                  "absolute left-0 top-2 bottom-2 w-[2px] rounded-r",
                  todo.isCompleted ? "bg-[var(--accent)]/40" : PRIORITY_RAIL[todo.priority]
                )}
                aria-hidden="true"
              />

              <button
                type="button"
                role="checkbox"
                aria-checked={todo.isCompleted}
                aria-label={`Mark "${todo.title}" as ${todo.isCompleted ? "incomplete" : "complete"}`}
                onClick={() => onToggle(todo.id, !todo.isCompleted)}
                className={cn(
                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors cursor-pointer",
                  todo.isCompleted
                    ? "animate-check-pop border-[var(--accent)] bg-[var(--accent)] text-white dark:text-[#0d1510]"
                    : "border-[var(--border-strong)] bg-[var(--surface)] hover:border-[var(--fg)]"
                )}
              >
                {todo.isCompleted && <Check className="h-3 w-3 stroke-[3]" />}
              </button>

              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "text-sm leading-snug break-words transition-colors",
                    todo.isCompleted
                      ? "line-through text-[var(--fg-subtle)]"
                      : "text-[var(--fg)]"
                  )}
                >
                  {todo.title}
                </p>

                {(todo.tag || todo.targetLabel || todo.priority === "high" || todo.carriedFromDateKey) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {todo.tag && (
                      <span className="rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[11px] text-[var(--fg-muted)]">
                        {todo.tag}
                      </span>
                    )}
                    {todo.targetLabel && (
                      <span className="font-mono-num rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--fg-subtle)]">
                        {todo.targetLabel}
                      </span>
                    )}
                    {todo.priority === "high" && !todo.isCompleted && (
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                          PRIORITY_BADGE.high
                        )}
                      >
                        High
                      </span>
                    )}
                    {todo.carriedFromDateKey && (
                      <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                        carried {todo.carriedFromDateKey.slice(5)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onDelete(todo.id)}
                aria-label={`Delete "${todo.title}"`}
                className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--fg-subtle)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] transition-opacity cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
