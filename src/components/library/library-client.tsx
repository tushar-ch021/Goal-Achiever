"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, FileUp, Pencil, Search, Trash2, X } from "lucide-react";
import { formatRelativeTime } from "@/lib/date";
import type { TopicSetSummaryDTO } from "@/lib/types";
import { Button, Input, ProgressBar, cn } from "@/components/ui/primitives";

interface LibraryClientProps {
  initialTopics: TopicSetSummaryDTO[];
}

export function LibraryClient({ initialTopics }: LibraryClientProps) {
  const [topics, setTopics] = useState<TopicSetSummaryDTO[]>(initialTopics);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.sourceFileName?.toLowerCase().includes(q) ?? false)
    );
  }, [topics, query]);

  const startRename = (topic: TopicSetSummaryDTO) => {
    setEditingId(topic.id);
    setEditingTitle(topic.title);
    setError(null);
  };

  const saveRename = async (topicId: string) => {
    const next = editingTitle.trim();
    if (!next) return;
    setBusyId(topicId);
    setError(null);
    try {
      const res = await fetch(`/api/topics/${topicId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rename failed.");
      setTopics((prev) =>
        prev.map((t) => (t.id === topicId ? { ...t, title: data.topic.title } : t))
      );
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (topic: TopicSetSummaryDTO) => {
    const confirmed = window.confirm(
      `Delete "${topic.title}" and all ${topic.totalQuestions} questions/attempts?`
    );
    if (!confirmed) return;

    setBusyId(topic.id);
    setError(null);
    try {
      const res = await fetch(`/api/topics/${topic.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Delete failed.");
      }
      setTopics((prev) => prev.filter((t) => t.id !== topic.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-base font-semibold tracking-tight text-[var(--fg)]">
            Study Library
          </h1>
          <span className="font-mono-num text-xs text-[var(--fg-subtle)]">
            {topics.length} {topics.length === 1 ? "set" : "sets"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-subtle)]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter topics..."
              className="h-8 w-44 sm:w-56 pl-8 text-xs"
            />
          </div>
          <Link
            href="/upload"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--primary)] px-3 text-xs font-medium text-[var(--primary-fg)] hover:bg-[var(--primary-hover)]"
          >
            <FileUp className="h-3.5 w-3.5" />
            Upload
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-12 text-center text-xs text-[var(--fg-subtle)]">
          {topics.length === 0
            ? "No topic sets uploaded yet."
            : "No topics match your filter."}
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
          {filtered.map((topic) => {
            const pct =
              topic.totalQuestions > 0
                ? Math.round((topic.solvedQuestionsCount / topic.totalQuestions) * 100)
                : 0;
            const accuracy =
              topic.solvedQuestionsCount > 0
                ? Math.round(
                    (topic.correctQuestionsCount / topic.solvedQuestionsCount) * 100
                  )
                : null;
            const dateAdded = new Intl.DateTimeFormat("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }).format(new Date(topic.createdAt));

            return (
              <div
                key={topic.id}
                className="flex flex-col md:flex-row md:items-center gap-4 px-4 py-3.5 hover:bg-[var(--surface-muted)]/50 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  {editingId === topic.id ? (
                    <div className="flex items-center gap-1.5 max-w-md">
                      <Input
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        className="h-8 text-xs"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveRename(topic.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                      <Button
                        variant="accent"
                        size="icon"
                        disabled={busyId === topic.id}
                        onClick={() => saveRename(topic.id)}
                        aria-label="Save title"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/study/${topic.id}`}
                        className="text-sm font-medium text-[var(--fg)] hover:underline underline-offset-2"
                      >
                        {topic.title}
                      </Link>
                      <span className="font-mono-num text-[10px] rounded border border-[var(--border)] px-1.5 py-0.5 text-[var(--fg-subtle)]">
                        {topic.sourceType}
                      </span>
                      {topic.extractionStatus !== "completed" && (
                        <span
                          className={cn(
                            "text-[10px] rounded border px-1.5 py-0.5 capitalize",
                            topic.extractionStatus === "partial"
                              ? "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn)]"
                              : topic.extractionStatus === "failed"
                                ? "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]"
                                : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-muted)]"
                          )}
                        >
                          {topic.extractionStatus}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num text-[11px] text-[var(--fg-subtle)]">
                    <span>Added {dateAdded}</span>
                    <span>Last practiced: {formatRelativeTime(topic.lastPracticedAt)}</span>
                    {accuracy !== null && <span>Accuracy {accuracy}%</span>}
                    {topic.sourceFileName && (
                      <span className="truncate max-w-[200px]">{topic.sourceFileName}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 pt-0.5">
                    <ProgressBar
                      value={topic.solvedQuestionsCount}
                      max={topic.totalQuestions}
                      className="max-w-xs"
                    />
                    <span className="font-mono-num text-xs text-[var(--fg-muted)]">
                      {topic.solvedQuestionsCount} / {topic.totalQuestions} solved · {pct}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Link
                    href={`/study/${topic.id}`}
                    className="inline-flex h-8 items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
                  >
                    Continue
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => startRename(topic)}
                    aria-label={`Rename ${topic.title}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={busyId === topic.id}
                    onClick={() => handleDelete(topic)}
                    aria-label={`Delete ${topic.title}`}
                    className="hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
