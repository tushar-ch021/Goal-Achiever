"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Grid,
  Moon,
  Sun,
  X,
} from "lucide-react";
import type { QuestionDTO, TopicSetDetailDTO } from "@/lib/types";
import { useTheme } from "@/components/theme-provider";
import { Button, ProgressBar, cn } from "@/components/ui/primitives";
import { ConceptDrawer } from "./concept-drawer";
import { EditQuestionDialog } from "./edit-question-dialog";
import { GeminiTutor } from "./gemini-tutor";
import { QuestionCard, type LanguageMode } from "./question-card";
import { QuestionPalette } from "./question-palette";
import { SolutionPanel } from "./solution-panel";

interface StudyClientProps {
  initialTopic: TopicSetDetailDTO;
  todayKey: string;
}

export function StudyClient({ initialTopic, todayKey }: StudyClientProps) {
  const { theme, toggleTheme } = useTheme();
  const [topic, setTopic] = useState<TopicSetDetailDTO>(initialTopic);
  const [questions, setQuestions] = useState<QuestionDTO[]>(initialTopic.questions);
  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    if (
      initialTopic.lastSolvedOrderIndex !== null &&
      initialTopic.lastSolvedOrderIndex < initialTopic.questions.length
    ) {
      return initialTopic.lastSolvedOrderIndex;
    }
    return 0;
  });
  const [language, setLanguage] = useState<LanguageMode>("both");
  const [conceptOpen, setConceptOpen] = useState(false);
  const [paletteDrawerOpen, setPaletteDrawerOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [solutionExpanded, setSolutionExpanded] = useState(false);
  const [savingAttempt, setSavingAttempt] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [pendingAutoNext, setPendingAutoNext] = useState(false);

  // Stored purely in a ref so 1s timer ticks never re-render StudyClient / MathText / QuestionPalette.
  const timersRef = useRef<Record<string, number>>({});
  const autoNextRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentQuestionIdRef = useRef<string | null>(null);
  const questionsRef = useRef<QuestionDTO[]>(questions);
  const currentIndexRef = useRef<number>(currentIndex);

  questionsRef.current = questions;
  currentIndexRef.current = currentIndex;
  const currentQuestion = questions[currentIndex] ?? null;
  currentQuestionIdRef.current = currentQuestion?.id ?? null;

  const clearAutoNext = useCallback(() => {
    if (autoNextRef.current) {
      clearTimeout(autoNextRef.current);
      autoNextRef.current = null;
    }
    setPendingAutoNext(false);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ga-auto-next");
      if (saved === "0") setAutoAdvance(false);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    clearAutoNext();
    setSolutionExpanded(Boolean(currentQuestion?.attempt?.selectedOption));
  }, [currentQuestion?.id, clearAutoNext]);

  useEffect(() => {
    if (conceptOpen || editOpen) {
      clearAutoNext();
    }
  }, [conceptOpen, editOpen, clearAutoNext]);

  useEffect(() => () => clearAutoNext(), [clearAutoNext]);

  const toggleAutoAdvance = useCallback(() => {
    setAutoAdvance((prev) => {
      const next = !prev;
      if (!next) clearAutoNext();
      try {
        localStorage.setItem("ga-auto-next", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, [clearAutoNext]);

  const navigate = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= questionsRef.current.length) return;
      clearAutoNext();
      setCurrentIndex(idx);
      setPaletteDrawerOpen(false);
    },
    [clearAutoNext]
  );

  const updateAttempt = useCallback(
    async (
      questionId: string,
      payload: {
        selectedOption?: "A" | "B" | "C" | "D" | null;
        isMarkedForReview?: boolean;
        isBookmarked?: boolean;
        userNote?: string | null;
      }
    ) => {
      const prevQuestion = questionsRef.current.find((q) => q.id === questionId);
      const prevAttempt = prevQuestion?.attempt ?? null;

      // Instant optimistic UI feedback for option selection, review, and bookmark toggles
      let optimisticIsCorrect: boolean | null = prevAttempt?.isCorrect ?? null;
      if (prevQuestion && payload.selectedOption !== undefined) {
        const nextOpt = payload.selectedOption;
        optimisticIsCorrect =
          nextOpt && prevQuestion.correctOption
            ? nextOpt === prevQuestion.correctOption
            : nextOpt === null
              ? null
              : prevAttempt?.isCorrect ?? null;

        const optimisticAttempt = {
          selectedOption: nextOpt,
          isCorrect: optimisticIsCorrect,
          isMarkedForReview: payload.isMarkedForReview ?? prevAttempt?.isMarkedForReview ?? false,
          isBookmarked: payload.isBookmarked ?? prevAttempt?.isBookmarked ?? false,
          userNote: payload.userNote !== undefined ? payload.userNote : prevAttempt?.userNote ?? null,
          updatedAt: new Date().toISOString(),
        };

        setQuestions((prev) =>
          prev.map((q) => (q.id === questionId ? { ...q, attempt: optimisticAttempt } : q))
        );

        if (nextOpt !== null) {
          setSolutionExpanded(true);
          if (
            autoAdvance &&
            optimisticIsCorrect === true &&
            currentIndexRef.current < questionsRef.current.length - 1
          ) {
            clearAutoNext();
            setPendingAutoNext(true);
            autoNextRef.current = setTimeout(() => {
              autoNextRef.current = null;
              setPendingAutoNext(false);
              if (currentQuestionIdRef.current === questionId) {
                setCurrentIndex((idx) =>
                  idx < questionsRef.current.length - 1 ? idx + 1 : idx
                );
              }
            }, 750);
          }
        } else {
          clearAutoNext();
        }
      } else if (prevQuestion && (payload.isMarkedForReview !== undefined || payload.isBookmarked !== undefined)) {
        const optimisticAttempt = {
          selectedOption: prevAttempt?.selectedOption ?? null,
          isCorrect: prevAttempt?.isCorrect ?? null,
          isMarkedForReview: payload.isMarkedForReview ?? prevAttempt?.isMarkedForReview ?? false,
          isBookmarked: payload.isBookmarked ?? prevAttempt?.isBookmarked ?? false,
          userNote: payload.userNote !== undefined ? payload.userNote : prevAttempt?.userNote ?? null,
          updatedAt: new Date().toISOString(),
        };
        setQuestions((prev) =>
          prev.map((q) => (q.id === questionId ? { ...q, attempt: optimisticAttempt } : q))
        );
      }

      setSavingAttempt(true);
      try {
        const res = await fetch(`/api/questions/${questionId}/attempt`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, dateKey: todayKey }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Could not save progress.");
        }

        setQuestions((prev) =>
          prev.map((q) => (q.id === questionId ? { ...q, attempt: data.attempt } : q))
        );

        if (data.topicStats) {
          setTopic((prev) => ({
            ...prev,
            totalQuestions: data.topicStats.totalQuestions,
            solvedQuestionsCount: data.topicStats.solvedQuestionsCount,
            correctQuestionsCount: data.topicStats.correctQuestionsCount,
            lastSolvedOrderIndex: data.topicStats.lastSolvedOrderIndex,
            lastPracticedAt: data.topicStats.lastPracticedAt,
          }));
        }

        if (payload.selectedOption && data.attempt?.isCorrect !== true) {
          clearAutoNext();
        }
      } catch {
        // Roll back optimistic state on server failure
        clearAutoNext();
        setQuestions((prev) =>
          prev.map((q) => (q.id === questionId ? { ...q, attempt: prevAttempt } : q))
        );
      } finally {
        setSavingAttempt(false);
      }
    },
    [todayKey, autoAdvance, clearAutoNext]
  );

  // Stable callbacks for memoized QuestionCard
  const handleSelectOption = useCallback(
    (opt: "A" | "B" | "C" | "D" | null) => {
      const qid = currentQuestionIdRef.current;
      if (qid) updateAttempt(qid, { selectedOption: opt });
    },
    [updateAttempt]
  );

  const handleToggleReview = useCallback(() => {
    const q = questionsRef.current[currentIndexRef.current];
    if (q) updateAttempt(q.id, { isMarkedForReview: !q.attempt?.isMarkedForReview });
  }, [updateAttempt]);

  const handleToggleBookmark = useCallback(() => {
    const q = questionsRef.current[currentIndexRef.current];
    if (q) updateAttempt(q.id, { isBookmarked: !q.attempt?.isBookmarked });
  }, [updateAttempt]);

  const handleSaveNote = useCallback(
    (note: string) => {
      const qid = currentQuestionIdRef.current;
      if (!qid) return Promise.resolve();
      return updateAttempt(qid, { userNote: note });
    },
    [updateAttempt]
  );

  const handleOpenEdit = useCallback(() => setEditOpen(true), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        editOpen ||
        conceptOpen ||
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT"
      ) {
        return;
      }
      if (e.key === "ArrowRight") navigate(currentIndex + 1);
      else if (e.key === "ArrowLeft") navigate(currentIndex - 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentIndex, navigate, editOpen, conceptOpen]);

  const handleCacheUpdate = useCallback(
    (
      questionId: string,
      patch: Partial<Pick<QuestionDTO, "aiExplanationCache" | "aiShortTrickCache">>
    ) => {
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, ...patch } : q))
      );
    },
    []
  );

  const handleQuestionSaved = useCallback((updated: QuestionDTO) => {
    setQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
  }, []);

  const solvedPct =
    topic.totalQuestions > 0
      ? Math.round((topic.solvedQuestionsCount / topic.totalQuestions) * 100)
      : 0;
  const accuracy =
    topic.solvedQuestionsCount > 0
      ? Math.round((topic.correctQuestionsCount / topic.solvedQuestionsCount) * 100)
      : 0;
  const uploadDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(topic.createdAt));

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      {/* Distraction-free Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/library"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
              aria-label="Back to Library"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-[var(--fg)] max-w-[200px] sm:max-w-xs md:max-w-md">
                {topic.title}
              </h1>
              <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                {uploadDate} · {topic.solvedQuestionsCount}/{topic.totalQuestions} ({solvedPct}%)
                {topic.solvedQuestionsCount > 0 ? ` · Acc ${accuracy}%` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Language toggle */}
            <div
              className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
              role="group"
              aria-label="Question language"
            >
              {(["en", "hi", "both"] as LanguageMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLanguage(mode)}
                  className={cn(
                    "rounded px-2 py-0.5 text-[11px] font-medium uppercase cursor-pointer transition-colors",
                    language === mode
                      ? "bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)] border border-transparent"
                  )}
                >
                  {mode === "en" ? "EN" : mode === "hi" ? "HI" : "Both"}
                </button>
              ))}
            </div>

            <Button
              variant={autoAdvance ? "accent" : "secondary"}
              size="sm"
              onClick={toggleAutoAdvance}
              title="Automatically jump to next question on a correct answer"
              aria-pressed={autoAdvance}
            >
              <span className="text-[11px]">Auto-next</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConceptOpen(true)}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Notes</span>
              <span className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                {topic.conceptNotes.length}
              </span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              className="lg:hidden"
              onClick={() => setPaletteDrawerOpen(true)}
              aria-label="Open question palette"
            >
              <Grid className="h-3.5 w-3.5" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <ProgressBar
          value={topic.solvedQuestionsCount}
          max={topic.totalQuestions}
          className="h-1 rounded-none border-x-0 border-b-0"
        />
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Main Question Workspace */}
        <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6">
          {questions.length === 0 ? (
            <div className="mx-auto max-w-xl rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[var(--fg)]">
                No questions available in this set.
              </p>
              {topic.extractionError && (
                <p className="text-xs text-[var(--danger)]">{topic.extractionError}</p>
              )}
              <Link
                href="/upload"
                className="inline-flex h-8 items-center rounded-md border border-[var(--border)] px-3 text-xs text-[var(--fg)] hover:bg-[var(--surface-hover)]"
              >
                Upload another PDF
              </Link>
            </div>
          ) : currentQuestion ? (
            <div className="mx-auto max-w-3xl space-y-4">
              <QuestionCard
                question={currentQuestion}
                language={language}
                savingAttempt={savingAttempt}
                timersRef={timersRef}
                timerAutoPause={conceptOpen || editOpen}
                pendingAutoNext={pendingAutoNext}
                onCancelAutoNext={clearAutoNext}
                onSelectOption={handleSelectOption}
                onToggleReview={handleToggleReview}
                onToggleBookmark={handleToggleBookmark}
                onSaveNote={handleSaveNote}
                onOpenEdit={handleOpenEdit}
              />

              <SolutionPanel
                question={currentQuestion}
                expanded={solutionExpanded}
                onToggle={() => setSolutionExpanded((v) => !v)}
              />

              <GeminiTutor
                question={currentQuestion}
                onCacheUpdate={handleCacheUpdate}
              />

              {/* Prev / Next Footer */}
              <div className="flex items-center justify-between pt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentIndex === 0}
                  onClick={() => navigate(currentIndex - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </Button>

                <span className="font-mono-num text-xs text-[var(--fg-subtle)]">
                  {currentIndex + 1} / {questions.length}
                </span>

                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentIndex >= questions.length - 1}
                  onClick={() => navigate(currentIndex + 1)}
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </main>

        {/* Desktop Question Palette Sidebar */}
        <aside className="hidden lg:block w-72 shrink-0 border-l border-[var(--border)] h-[calc(100vh-61px)] sticky top-[61px]">
          <QuestionPalette
            questions={questions}
            currentIndex={currentIndex}
            lastSolvedOrderIndex={topic.lastSolvedOrderIndex}
            onJump={navigate}
          />
        </aside>
      </div>

      {/* Mobile Palette Drawer */}
      {paletteDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setPaletteDrawerOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[90vw] h-full border-l border-[var(--border)] flex flex-col bg-[var(--surface)]">
            <div className="flex justify-end p-2 border-b border-[var(--border)]">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setPaletteDrawerOpen(false)}
                aria-label="Close palette"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex-1 min-h-0">
              <QuestionPalette
                questions={questions}
                currentIndex={currentIndex}
                lastSolvedOrderIndex={topic.lastSolvedOrderIndex}
                onJump={navigate}
              />
            </div>
          </aside>
        </div>
      )}

      <ConceptDrawer
        open={conceptOpen}
        notes={topic.conceptNotes}
        topicTitle={topic.title}
        onClose={() => setConceptOpen(false)}
      />

      {editOpen && currentQuestion && (
        <EditQuestionDialog
          question={currentQuestion}
          onClose={() => setEditOpen(false)}
          onSaved={handleQuestionSaved}
        />
      )}
    </div>
  );
}
