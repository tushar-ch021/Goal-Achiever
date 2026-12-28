"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, FileUp } from "lucide-react";
import { formatReadableDate, getMonthKey, shiftDateKey } from "@/lib/date";
import { getDailyQuote } from "@/lib/quotes";
import type {
  DailyLogSummary,
  GoalDTO,
  TodoDTO,
  TodoPriority,
  TopicSetSummaryDTO,
} from "@/lib/types";
import { ActivityHeatmap } from "./activity-heatmap";
import { CompletionCalendar } from "./completion-calendar";
import { DateDrawer } from "./date-drawer";
import { GoalsPanel } from "./goals-panel";
import { LibraryStrip } from "./library-strip";
import { MetricStrip } from "./metric-strip";
import { TodoPanel } from "./todo-panel";

interface DashboardClientProps {
  userName: string;
  todayKey: string;
  yesterdayKey: string;
  initialTodos: TodoDTO[];
  initialMonthGoals: GoalDTO[];
  initialWeekGoals: GoalDTO[];
  initialLogs: Record<string, DailyLogSummary>;
  initialYesterdayUnfinished: number;
  initialTopics: TopicSetSummaryDTO[];
  libraryTotals: {
    topicCount: number;
    totalQuestions: number;
    totalSolved: number;
    totalCorrect: number;
  };
}

export function DashboardClient({
  userName,
  todayKey,
  yesterdayKey,
  initialTodos,
  initialMonthGoals,
  initialWeekGoals,
  initialLogs,
  initialYesterdayUnfinished,
  initialTopics,
  libraryTotals,
}: DashboardClientProps) {
  const tomorrowKey = useMemo(() => shiftDateKey(todayKey, 1), [todayKey]);

  const [activeDateKey, setActiveDateKey] = useState<string>(todayKey);
  const [todosByDate, setTodosByDate] = useState<Record<string, TodoDTO[]>>({
    [todayKey]: initialTodos,
  });
  const [loadingDate, setLoadingDate] = useState(false);
  const [logs, setLogs] = useState<Record<string, DailyLogSummary>>(initialLogs);
  const [monthKey, setMonthKey] = useState<string>(getMonthKey(todayKey));
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [yesterdayUnfinished, setYesterdayUnfinished] = useState(
    initialYesterdayUnfinished
  );

  const topicSuggestions = useMemo(
    () => initialTopics.map((t) => t.title).slice(0, 12),
    [initialTopics]
  );

  const syncSummary = useCallback((summary: DailyLogSummary) => {
    setLogs((prev) => ({
      ...prev,
      [summary.dateKey]: summary,
    }));
  }, []);

  const fetchMonth = useCallback(async (nextMonth: string) => {
    setMonthKey(nextMonth);
    setCalendarLoading(true);
    try {
      const res = await fetch(`/api/calendar?month=${encodeURIComponent(nextMonth)}`);
      if (!res.ok) return;
      const data = await res.json();
      setLogs((prev) => ({ ...prev, ...(data.logs ?? {}) }));
    } finally {
      setCalendarLoading(false);
    }
  }, []);

  const fetchTodosForDate = useCallback(
    async (dateKey: string) => {
      const res = await fetch(`/api/todos?dateKey=${encodeURIComponent(dateKey)}`);
      if (!res.ok) return;
      const data = await res.json();
      setTodosByDate((prev) => ({
        ...prev,
        [dateKey]: data.todos ?? [],
      }));
      if (data.summary) syncSummary(data.summary);
    },
    [syncSummary]
  );

  const handleChangeActiveDate = useCallback(
    async (nextDateKey: string) => {
      setActiveDateKey(nextDateKey);
      const nextMonth = getMonthKey(nextDateKey);
      if (nextMonth !== monthKey) {
        fetchMonth(nextMonth);
      }
      if (todosByDate[nextDateKey] === undefined) {
        setLoadingDate(true);
        try {
          await fetchTodosForDate(nextDateKey);
        } finally {
          setLoadingDate(false);
        }
      }
    },
    [todosByDate, fetchTodosForDate, monthKey, fetchMonth]
  );

  const activeTodos = todosByDate[activeDateKey] ?? [];
  const todayTodos = todosByDate[todayKey] ?? [];

  const handleAdd = async (payload: {
    title: string;
    tag: string | null;
    targetLabel: string | null;
    priority: TodoPriority;
  }) => {
    const targetDate = activeDateKey;
    const res = await fetch("/api/todos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dateKey: targetDate,
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Could not create task.");
    }
    setTodosByDate((prev) => ({
      ...prev,
      [targetDate]: [...(prev[targetDate] ?? []), data.todo],
    }));
    if (data.summary) syncSummary(data.summary);
  };

  const handleUpdate = async (
    id: string,
    payload: {
      title: string;
      tag: string | null;
      targetLabel: string | null;
      priority: TodoPriority;
    }
  ) => {
    const targetDate = activeDateKey;
    const res = await fetch(`/api/todos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Update failed.");
    }
    setTodosByDate((prev) => ({
      ...prev,
      [targetDate]: (prev[targetDate] ?? []).map((t) =>
        t.id === id ? data.todo : t
      ),
    }));
    if (data.summary) syncSummary(data.summary);
  };

  const handleToggle = async (id: string, nextCompleted: boolean) => {
    const targetDate = activeDateKey;
    const prevTodos = todosByDate[targetDate] ?? [];
    const nextTodos = prevTodos.map((t) =>
      t.id === id
        ? {
            ...t,
            isCompleted: nextCompleted,
            completedAt: nextCompleted ? new Date().toISOString() : null,
          }
        : t
    );
    setTodosByDate((prev) => ({ ...prev, [targetDate]: nextTodos }));

    const total = nextTodos.length;
    const completed = nextTodos.filter((t) => t.isCompleted).length;
    syncSummary({
      dateKey: targetDate,
      totalTasks: total,
      completedTasks: completed,
      allCompleted: total > 0 && completed === total,
      questionsSolvedCount: logs[targetDate]?.questionsSolvedCount ?? 0,
    });

    try {
      const res = await fetch(`/api/todos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: nextCompleted }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      if (data.summary) syncSummary(data.summary);
    } catch {
      setTodosByDate((prev) => ({ ...prev, [targetDate]: prevTodos }));
      const prevTotal = prevTodos.length;
      const prevCompleted = prevTodos.filter((t) => t.isCompleted).length;
      syncSummary({
        dateKey: targetDate,
        totalTasks: prevTotal,
        completedTasks: prevCompleted,
        allCompleted: prevTotal > 0 && prevCompleted === prevTotal,
        questionsSolvedCount: logs[targetDate]?.questionsSolvedCount ?? 0,
      });
    }
  };

  const handleDelete = async (id: string) => {
    const targetDate = activeDateKey;
    const prevTodos = todosByDate[targetDate] ?? [];
    const nextTodos = prevTodos.filter((t) => t.id !== id);
    setTodosByDate((prev) => ({ ...prev, [targetDate]: nextTodos }));

    const total = nextTodos.length;
    const completed = nextTodos.filter((t) => t.isCompleted).length;
    syncSummary({
      dateKey: targetDate,
      totalTasks: total,
      completedTasks: completed,
      allCompleted: total > 0 && completed === total,
      questionsSolvedCount: logs[targetDate]?.questionsSolvedCount ?? 0,
    });

    try {
      const res = await fetch(`/api/todos/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed.");
      if (data.summary) syncSummary(data.summary);
    } catch {
      setTodosByDate((prev) => ({ ...prev, [targetDate]: prevTodos }));
    }
  };

  const handleCarryOverFrom = async (sourceDateKey: string) => {
    const res = await fetch("/api/todos/carryover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceDateKey, targetDateKey: todayKey }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Carry over failed.");
    }
    await fetchTodosForDate(todayKey);
    if (sourceDateKey === yesterdayKey) {
      setYesterdayUnfinished(0);
    }
  };

  const handleRepeatPreviousDay = async (
    sourceDateKey: string,
    targetDateKey: string
  ) => {
    const res = await fetch("/api/todos/carryover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceDateKey,
        targetDateKey,
        includeCompleted: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Repeat failed.");
    }
    await fetchTodosForDate(targetDateKey);
    return {
      carriedCount: Number(data.carriedCount ?? 0),
      skippedCount: Number(data.skippedCount ?? 0),
      sourceCount: Number(data.sourceCount ?? 0),
    };
  };

  const todayCompleted = todayTodos.filter((t) => t.isCompleted).length;
  const todayTotal = todayTodos.length;
  const firstName = userName.trim().split(/\s+/)[0] || userName;
  const dailyQuote = useMemo(() => getDailyQuote(todayKey), [todayKey]);

  return (
    <div className="canvas-dots min-h-screen">
      <div className="mx-auto max-w-6xl p-4 sm:p-6 space-y-5">
        {/* Compact command header */}
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div className="min-w-0">
            <p className="font-mono-num text-[11px] uppercase tracking-wider text-[var(--fg-subtle)]">
              {formatReadableDate(todayKey, { weekday: true })} · {todayKey}
            </p>
            <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-[var(--fg)]">
              {firstName}
            </h1>
            <p className="mt-1 text-xs italic text-[var(--fg-muted)]">
              &ldquo;{dailyQuote.text}&rdquo;
              {dailyQuote.author !== "Anonymous" && (
                <span className="not-italic text-[var(--fg-subtle)]"> — {dailyQuote.author}</span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/history"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              History
            </Link>
            <Link
              href="/upload"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--primary)] px-3 text-xs font-medium text-[var(--primary-fg)] hover:bg-[var(--primary-hover)] transition-colors"
            >
              <FileUp className="h-3.5 w-3.5" />
              Upload PDF
            </Link>
          </div>
        </header>

        {/* Real telemetry strip (always anchored to Today) */}
        <MetricStrip
          todayKey={todayKey}
          logs={logs}
          todayCompleted={todayCompleted}
          todayTotal={todayTotal}
          libraryTotals={libraryTotals}
          onSelectDate={setSelectedDateKey}
        />

        {/* Main 2-column command grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-7 min-w-0 space-y-5">
            <TodoPanel
              dateKey={activeDateKey}
              todayKey={todayKey}
              tomorrowKey={tomorrowKey}
              todos={activeTodos}
              loadingDate={loadingDate}
              topicSuggestions={topicSuggestions}
              yesterdayKey={yesterdayKey}
              yesterdayUnfinishedCount={yesterdayUnfinished}
              onChangeDate={handleChangeActiveDate}
              onAdd={handleAdd}
              onUpdate={handleUpdate}
              onToggle={handleToggle}
              onDelete={handleDelete}
              onCarryOverYesterday={() => handleCarryOverFrom(yesterdayKey)}
              onRepeatPreviousDay={handleRepeatPreviousDay}
            />

            <GoalsPanel
              todayKey={todayKey}
              initialMonthGoals={initialMonthGoals}
              initialWeekGoals={initialWeekGoals}
            />

            <LibraryStrip topics={initialTopics} />
          </div>

          <div className="xl:col-span-5 min-w-0 space-y-5">
            <CompletionCalendar
              todayKey={todayKey}
              monthKey={monthKey}
              selectedDateKey={selectedDateKey}
              logs={logs}
              loading={calendarLoading}
              onMonthChange={fetchMonth}
              onSelectDate={setSelectedDateKey}
            />

            <ActivityHeatmap
              todayKey={todayKey}
              logs={logs}
              selectedDateKey={selectedDateKey}
              onSelectDate={setSelectedDateKey}
            />
          </div>
        </div>

        <DateDrawer
          dateKey={selectedDateKey}
          todayKey={todayKey}
          onClose={() => setSelectedDateKey(null)}
          onCarryOver={handleCarryOverFrom}
          onPlanDate={handleChangeActiveDate}
        />
      </div>
    </div>
  );
}
