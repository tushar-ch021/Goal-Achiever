import Link from "next/link";
import { ArrowRight, FileText, FileUp } from "lucide-react";
import { formatRelativeTime } from "@/lib/date";
import type { TopicSetSummaryDTO } from "@/lib/types";
import { ProgressBar, cn } from "@/components/ui/primitives";

interface LibraryStripProps {
  topics: TopicSetSummaryDTO[];
}

export function LibraryStrip({ topics }: LibraryStripProps) {
  return (
    <section className="card-elevated rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--fg)]">
            Study Library
          </h2>
          <span className="font-mono-num rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] text-[var(--fg-muted)]">
            {topics.length}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/upload"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg)] hover:opacity-75"
          >
            <FileUp className="h-3.5 w-3.5" />
            Upload
          </Link>
          <Link
            href="/library"
            className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
          >
            View all
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {topics.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-8 text-xs text-[var(--fg-subtle)]">
          <span>No PDF or text question sets uploaded yet.</span>
          <Link
            href="/upload"
            className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1.5 font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
          >
            Upload first set
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
          {topics.slice(0, 6).map((topic) => {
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
            const isComplete = topic.totalQuestions > 0 && pct === 100;

            return (
              <Link
                key={topic.id}
                href={`/study/${topic.id}`}
                className={cn(
                  "group flex flex-col justify-between gap-3 rounded-lg border p-3.5 transition-all",
                  isComplete
                    ? "border-[var(--accent-border)] bg-[var(--accent-bg)]/40 hover:border-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]/60"
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--fg-subtle)]" />
                      <h3 className="truncate text-sm font-medium text-[var(--fg)]">
                        {topic.title}
                      </h3>
                    </div>
                    <span className="font-mono-num shrink-0 text-[10px] rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[var(--fg-subtle)]">
                      {topic.sourceType}
                    </span>
                  </div>

                  <div className="flex items-center justify-between font-mono-num text-[11px] text-[var(--fg-muted)]">
                    <span>
                      {topic.solvedQuestionsCount} / {topic.totalQuestions} solved
                    </span>
                    <span className={cn(isComplete && "text-[var(--accent-text)] font-medium")}>
                      {pct}%
                    </span>
                  </div>

                  <ProgressBar
                    value={topic.solvedQuestionsCount}
                    max={topic.totalQuestions}
                    className="h-1.5"
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[var(--border)]/70">
                  <span className="font-mono-num text-[var(--fg-subtle)]">
                    {accuracy !== null
                      ? `Acc ${accuracy}%`
                      : formatRelativeTime(topic.lastPracticedAt)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--fg)] group-hover:translate-x-0.5 transition-transform">
                    Continue
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
