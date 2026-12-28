"use client";

import { useCallback, useState, type FormEvent } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  Pencil,
  Plus,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  formatMonthTitle,
  formatWeekRange,
  getIsoWeekNumber,
  getMonthKey,
  getWeekStartKey,
  shiftMonthKey,
  shiftWeekKey,
} from "@/lib/date";
import type { GoalDTO, GoalScope } from "@/lib/types";
import { Button, Input, ProgressBar, cn } from "@/components/ui/primitives";

interface GoalsPanelProps {
  todayKey: string;
  initialMonthGoals: GoalDTO[];
  initialWeekGoals: GoalDTO[];
}

function cacheKey(scope: GoalScope, periodKey: string) {
  return `${scope}:${periodKey}`;
}

export function GoalsPanel({
  todayKey,
  initialMonthGoals,
  initialWeekGoals,
}: GoalsPanelProps) {
  const currentMonthKey = getMonthKey(todayKey);
  const currentWeekKey = getWeekStartKey(todayKey);

  const [scope, setScope] = useState<GoalScope>("month");
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);
  const [selectedWeekKey, setSelectedWeekKey] = useState(currentWeekKey);
  const [goalsByKey, setGoalsByKey] = useState<Record<string, GoalDTO[]>>(() => ({
    [cacheKey("month", currentMonthKey)]: initialMonthGoals,
    [cacheKey("week", currentWeekKey)]: initialWeekGoals,
  }));
  const [loadingKey, setLoadingKey] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [targetLabel, setTargetLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const activePeriodKey = scope === "month" ? selectedMonthKey : selectedWeekKey;
  const activeCacheKey = cacheKey(scope, activePeriodKey);
  const activeGoals = goalsByKey[activeCacheKey] ?? [];
  const monthGoalsCount =
    (goalsByKey[cacheKey("month", selectedMonthKey)] ?? []).length;
  const weekGoalsCount =
    (goalsByKey[cacheKey("week", selectedWeekKey)] ?? []).length;

  const completedCount = activeGoals.filter((g) => g.isCompleted).length;
  const totalCount = activeGoals.length;
  const allDone = totalCount > 0 && completedCount === totalCount;
  const isCurrentPeriod =
    scope === "month"
      ? selectedMonthKey === currentMonthKey
      : selectedWeekKey === currentWeekKey;
  const isLoading = loadingKey === activeCacheKey;

  const loadPeriod = useCallback(
    async (nextScope: GoalScope, nextPeriodKey: string) => {
      const normalizedKey =
        nextScope === "week" ? getWeekStartKey(nextPeriodKey) : nextPeriodKey;
      const key = cacheKey(nextScope, normalizedKey);
      if (nextScope === "month") {
        setSelectedMonthKey(normalizedKey);
      } else {
        setSelectedWeekKey(normalizedKey);
      }
      setEditingId(null);
      setError(null);

      if (goalsByKey[key] !== undefined) return;

      setLoadingKey(key);
      try {
        const res = await fetch(
          `/api/goals?scope=${nextScope}&periodKey=${encodeURIComponent(normalizedKey)}`
        );
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not load goals.");
        }
        const data = await res.json();
        setGoalsByKey((prev) => ({
          ...prev,
          [key]: data.goals ?? [],
        }));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load goals.");
      } finally {
        setLoadingKey((cur) => (cur === key ? null : cur));
      }
    },
    [goalsByKey]
  );

  const handleScopeChange = (nextScope: GoalScope) => {
    setScope(nextScope);
    setEditingId(null);
    setError(null);
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setError(null);
    setSubmitting(true);
    const targetScope = scope;
    const targetPeriodKey = activePeriodKey;
    const key = cacheKey(targetScope, targetPeriodKey);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: targetScope,
          periodKey: targetPeriodKey,
          title: trimmed,
          targetLabel: targetLabel.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create goal.");
      setGoalsByKey((prev) => ({
        ...prev,
        [key]: [...(prev[key] ?? []), data.goal],
      }));
      setTitle("");
      setTargetLabel("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add goal.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (goal: GoalDTO) => {
    const key = cacheKey(goal.scope, goal.periodKey);
    const prevList = goalsByKey[key] ?? [];
    const nextCompleted = !goal.isCompleted;
    setGoalsByKey((prev) => ({
      ...prev,
      [key]: (prev[key] ?? []).map((g) =>
        g.id === goal.id
          ? {
              ...g,
              isCompleted: nextCompleted,
              completedAt: nextCompleted ? new Date().toISOString() : null,
            }
          : g
      ),
    }));

    try {
      const res = await fetch(`/api/goals/${goal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: nextCompleted }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Update failed.");
      }
    } catch (err) {
      setGoalsByKey((prev) => ({ ...prev, [key]: prevList }));
      setError(err instanceof Error ? err.message : "Could not update goal.");
    }
  };

  const startEdit = (goal: GoalDTO) => {
    setEditingId(goal.id);
    setEditTitle(goal.title);
    setEditTarget(goal.targetLabel ?? "");
    setError(null);
  };

  const handleSaveEdit = async (goal: GoalDTO) => {
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    const key = cacheKey(goal.scope, goal.periodKey);
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(`/api/goals/${goal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmed,
          targetLabel: editTarget.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      setGoalsByKey((prev) => ({
        ...prev,
        [key]: (prev[key] ?? []).map((g) => (g.id === goal.id ? data.goal : g)),
      }));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (goal: GoalDTO) => {
    const key = cacheKey(goal.scope, goal.periodKey);
    const prevList = goalsByKey[key] ?? [];
    setGoalsByKey((prev) => ({
      ...prev,
      [key]: (prev[key] ?? []).filter((g) => g.id !== goal.id),
    }));
    if (editingId === goal.id) setEditingId(null);

    try {
      const res = await fetch(`/api/goals/${goal.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Delete failed.");
      }
    } catch (err) {
      setGoalsByKey((prev) => ({ ...prev, [key]: prevList }));
      setError(err instanceof Error ? err.message : "Could not delete goal.");
    }
  };

  const sortedGoals = [...activeGoals].sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const periodHeading =
    scope === "month"
      ? formatMonthTitle(selectedMonthKey)
      : formatWeekRange(selectedWeekKey);

  const isoWeek = scope === "week" ? getIsoWeekNumber(selectedWeekKey) : null;

  return (
    <section className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      {/* Header */}
      <div className="border-b border-[var(--border)] px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Target className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
              <h2 className="text-sm font-semibold tracking-tight text-[var(--fg)]">
                {scope === "month" ? "Monthly Goals" : "Weekly Goals"}
              </h2>
              {isoWeek !== null && (
                <span className="font-mono-num rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--fg-muted)]">
                  W{String(isoWeek).padStart(2, "0")}
                </span>
              )}
              {allDone && (
                <span className="inline-flex items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-bg)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--accent-text)]">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                  Achieved
                </span>
              )}
            </div>
            <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
              {periodHeading}
            </p>
          </div>

          <div
            className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
            role="tablist"
            aria-label="Goal timeframe"
          >
            {(
              [
                { id: "month", label: "Monthly", count: monthGoalsCount },
                { id: "week", label: "Weekly", count: weekGoalsCount },
              ] as { id: GoalScope; label: string; count: number }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={scope === tab.id}
                onClick={() => handleScopeChange(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  scope === tab.id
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

        {/* Period navigator */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="inline-flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() =>
                scope === "month"
                  ? loadPeriod("month", shiftMonthKey(selectedMonthKey, -1))
                  : loadPeriod("week", shiftWeekKey(selectedWeekKey, -1))
              }
              aria-label={scope === "month" ? "Previous month" : "Previous week"}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant={isCurrentPeriod ? "primary" : "secondary"}
              size="sm"
              className="h-7 px-2.5 text-[11px]"
              onClick={() =>
                scope === "month"
                  ? loadPeriod("month", currentMonthKey)
                  : loadPeriod("week", currentWeekKey)
              }
            >
              {scope === "month" ? "This Month" : "This Week"}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() =>
                scope === "month"
                  ? loadPeriod("month", shiftMonthKey(selectedMonthKey, 1))
                  : loadPeriod("week", shiftWeekKey(selectedWeekKey, 1))
              }
              aria-label={scope === "month" ? "Next month" : "Next week"}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {scope === "month" ? (
            <Input
              type="month"
              value={selectedMonthKey}
              onChange={(e) => {
                if (e.target.value) loadPeriod("month", e.target.value);
              }}
              aria-label="Pick goal month"
              className="h-7 w-auto font-mono-num text-[11px] px-2"
            />
          ) : (
            <Input
              type="date"
              value={selectedWeekKey}
              onChange={(e) => {
                if (e.target.value) loadPeriod("week", e.target.value);
              }}
              aria-label="Pick any day in goal week"
              title="Pick any date to jump to its Monday–Sunday week"
              className="h-7 w-auto font-mono-num text-[11px] px-2"
            />
          )}
        </div>
      </div>

      <ProgressBar
        value={completedCount}
        max={totalCount}
        className="h-1 rounded-none border-x-0 border-t-0"
      />

      {/* Quick-add composer */}
      <form
        onSubmit={handleAdd}
        className="p-4 border-b border-[var(--border)] space-y-2 bg-[var(--bg)]/50"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                scope === "month"
                  ? `Add goal for ${formatMonthTitle(selectedMonthKey)}...`
                  : `Add goal for week of ${selectedWeekKey}...`
              }
              maxLength={180}
              aria-label="Goal title"
              className="pr-9"
            />
            <span className="pointer-events-none hidden sm:inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1 py-0.5 text-[10px] text-[var(--fg-subtle)] absolute right-2 top-1/2 -translate-y-1/2">
              <CornerDownLeft className="h-2.5 w-2.5" />
            </span>
          </div>
          <div className="flex gap-2">
            <Input
              value={targetLabel}
              onChange={(e) => setTargetLabel(e.target.value)}
              placeholder="Target (e.g., 300 Qs)"
              maxLength={40}
              aria-label="Goal target"
              className="w-full sm:w-36 font-mono-num text-xs"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={submitting || !title.trim()}
            >
              <Plus className="h-4 w-4" />
              <span>Add</span>
            </Button>
          </div>
        </div>

        {error && (
          <p className="text-xs text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}
      </form>

      {/* Goal rows */}
      <div
        className={cn(
          "divide-y divide-[var(--border)] transition-opacity",
          isLoading && "opacity-60"
        )}
      >
        {isLoading && activeGoals.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[var(--fg-subtle)]">
            Loading {scope === "month" ? formatMonthTitle(selectedMonthKey) : periodHeading}...
          </div>
        ) : sortedGoals.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[var(--fg-subtle)]">
            No {scope === "month" ? "monthly" : "weekly"} goals set for {periodHeading}.
          </div>
        ) : (
          sortedGoals.map((goal) => {
            const isEditing = editingId === goal.id;
            return (
              <div
                key={goal.id}
                className="group flex items-start gap-3 px-4 py-3 hover:bg-[var(--surface-muted)]/60 transition-colors"
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={goal.isCompleted}
                  aria-label={`Mark "${goal.title}" as ${goal.isCompleted ? "incomplete" : "complete"}`}
                  onClick={() => handleToggle(goal)}
                  disabled={isEditing}
                  className={cn(
                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors cursor-pointer disabled:opacity-50",
                    goal.isCompleted
                      ? "animate-check-pop border-[var(--accent)] bg-[var(--accent)] text-white dark:text-[#0d1510]"
                      : "border-[var(--border-strong)] bg-[var(--surface)] hover:border-[var(--fg)]"
                  )}
                >
                  {goal.isCompleted && <Check className="h-3 w-3 stroke-[3]" />}
                </button>

                {isEditing ? (
                  <div
                    className="min-w-0 flex-1 space-y-2"
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setEditingId(null);
                      } else if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSaveEdit(goal);
                      }
                    }}
                  >
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        maxLength={180}
                        className="h-8 text-xs flex-1"
                        aria-label="Edit goal title"
                        autoFocus
                      />
                      <Input
                        value={editTarget}
                        onChange={(e) => setEditTarget(e.target.value)}
                        maxLength={40}
                        placeholder="Target"
                        className="h-8 text-xs font-mono-num w-full sm:w-32"
                        aria-label="Edit goal target"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setEditingId(null)}
                        disabled={savingEdit}
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => handleSaveEdit(goal)}
                        disabled={savingEdit || !editTitle.trim()}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {savingEdit ? "Saving..." : "Save"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-sm leading-snug break-words transition-colors",
                          goal.isCompleted
                            ? "line-through text-[var(--fg-subtle)]"
                            : "text-[var(--fg)]"
                        )}
                      >
                        {goal.title}
                      </p>
                      {goal.targetLabel && (
                        <div className="mt-1">
                          <span className="font-mono-num rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--fg-subtle)]">
                            {goal.targetLabel}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => startEdit(goal)}
                        aria-label={`Edit "${goal.title}"`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(goal)}
                        aria-label={`Delete "${goal.title}"`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--fg-subtle)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
