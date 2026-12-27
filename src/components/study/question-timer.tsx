"use client";

import { memo, useEffect, useState, type MutableRefObject } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { cn } from "@/components/ui/primitives";

interface QuestionTimerProps {
  questionId: string;
  timersRef: MutableRefObject<Record<string, number>>;
  autoPause: boolean;
}

export function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const QuestionTimer = memo(function QuestionTimer({
  questionId,
  timersRef,
  autoPause,
}: QuestionTimerProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(
    () => timersRef.current[questionId] ?? 0
  );
  const [manualPaused, setManualPaused] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    setElapsedSeconds(timersRef.current[questionId] ?? 0);
    setManualPaused(false);
  }, [questionId, timersRef]);

  useEffect(() => {
    const onVisibility = () => {
      setTabVisible(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const running = !manualPaused && !autoPause && tabVisible;

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      const next = (timersRef.current[questionId] ?? 0) + 1;
      timersRef.current[questionId] = next;
      setElapsedSeconds(next);
    }, 1000);
    return () => clearInterval(interval);
  }, [running, questionId, timersRef]);

  const handleReset = () => {
    timersRef.current[questionId] = 0;
    setElapsedSeconds(0);
  };

  const tone =
    elapsedSeconds >= 120
      ? "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]"
      : elapsedSeconds >= 60
        ? "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn)]"
        : running
          ? "border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--fg)]"
          : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)]";

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 transition-colors",
        tone
      )}
      aria-label={`Question timer ${formatTimer(elapsedSeconds)}`}
    >
      <span className="font-mono-num text-[11px] font-medium px-1 min-w-[38px] text-center">
        {formatTimer(elapsedSeconds)}
      </span>
      <button
        type="button"
        onClick={() => setManualPaused((p) => !p)}
        aria-label={running ? "Pause timer" : "Resume timer"}
        title={running ? "Pause timer" : "Resume timer"}
        className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        {running ? (
          <Pause className="h-3 w-3" />
        ) : (
          <Play className="h-3 w-3" />
        )}
      </button>
      {elapsedSeconds > 0 && (
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset timer"
          title="Reset timer"
          className="inline-flex h-5 w-5 items-center justify-center rounded opacity-75 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <RotateCcw className="h-2.5 w-2.5" />
        </button>
      )}
    </div>
  );
});
