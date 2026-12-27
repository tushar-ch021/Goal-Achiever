"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, MessageSquare, Send, Zap, ListOrdered } from "lucide-react";
import type { QuestionDTO, TutorDoubtDTO } from "@/lib/types";
import { MathText } from "@/components/math-text";
import { Button, Input, cn } from "@/components/ui/primitives";

interface GeminiTutorProps {
  question: QuestionDTO;
  onCacheUpdate: (
    questionId: string,
    patch: Partial<Pick<QuestionDTO, "aiExplanationCache" | "aiShortTrickCache">>
  ) => void;
}

type ActivePanel = "explain" | "shortcut" | "doubt" | null;

export function GeminiTutor({ question, onCacheUpdate }: GeminiTutorProps) {
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [loadingMode, setLoadingMode] = useState<ActivePanel>(null);
  const [error, setError] = useState<string | null>(null);
  const [cachedFlag, setCachedFlag] = useState<{ explain?: boolean; shortcut?: boolean }>({});
  const [doubts, setDoubts] = useState<TutorDoubtDTO[]>([]);
  const [doubtsLoadedFor, setDoubtsLoadedFor] = useState<string | null>(null);
  const [doubtInput, setDoubtInput] = useState("");

  useEffect(() => {
    setError(null);
    setDoubtInput("");
    setDoubts([]);
    setDoubtsLoadedFor(null);
    setActivePanel(null);
    setCachedFlag({
      explain: Boolean(question.aiExplanationCache),
      shortcut: Boolean(question.aiShortTrickCache),
    });
  }, [question.id, question.aiExplanationCache, question.aiShortTrickCache]);

  const triggerMode = async (mode: "explain" | "shortcut") => {
    setActivePanel(mode);
    setError(null);

    const cached =
      mode === "explain" ? question.aiExplanationCache : question.aiShortTrickCache;
    if (cached) {
      setCachedFlag((prev) => ({ ...prev, [mode]: true }));
      return;
    }

    setLoadingMode(mode);
    try {
      const res = await fetch(`/api/questions/${question.id}/tutor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Tutor request failed.");
      }

      if (mode === "explain") {
        onCacheUpdate(question.id, { aiExplanationCache: data.content });
      } else {
        onCacheUpdate(question.id, { aiShortTrickCache: data.content });
      }
      setCachedFlag((prev) => ({ ...prev, [mode]: Boolean(data.cached) }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate response.");
    } finally {
      setLoadingMode(null);
    }
  };

  const openDoubtPanel = async () => {
    setActivePanel("doubt");
    setError(null);
    if (doubtsLoadedFor === question.id) return;
    try {
      const res = await fetch(`/api/questions/${question.id}/tutor`);
      if (res.ok) {
        const data = await res.json();
        setDoubts(data.doubts ?? []);
        setDoubtsLoadedFor(question.id);
      }
    } catch {
      // Ignore silent history fetch failures
    }
  };

  const handleAskDoubt = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = doubtInput.trim();
    if (!trimmed) return;
    setLoadingMode("doubt");
    setError(null);

    try {
      const res = await fetch(`/api/questions/${question.id}/tutor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "doubt", doubt: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not answer doubt.");
      }
      setDoubts((prev) => [...prev, ...(data.messages ?? [])]);
      setDoubtInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Doubt request failed.");
    } finally {
      setLoadingMode(null);
    }
  };

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border)]">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
          AI Tutor
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant={activePanel === "explain" ? "primary" : "secondary"}
            size="sm"
            onClick={() => triggerMode("explain")}
            disabled={loadingMode !== null}
          >
            {loadingMode === "explain" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ListOrdered className="h-3.5 w-3.5" />
            )}
            <span>Explain Step-by-Step</span>
            {question.aiExplanationCache && (
              <span className="font-mono-num text-[10px] opacity-70">cached</span>
            )}
          </Button>

          <Button
            variant={activePanel === "shortcut" ? "primary" : "secondary"}
            size="sm"
            onClick={() => triggerMode("shortcut")}
            disabled={loadingMode !== null}
          >
            {loadingMode === "shortcut" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span>1-Line Short Trick</span>
            {question.aiShortTrickCache && (
              <span className="font-mono-num text-[10px] opacity-70">cached</span>
            )}
          </Button>

          <Button
            variant={activePanel === "doubt" ? "primary" : "secondary"}
            size="sm"
            onClick={openDoubtPanel}
            disabled={loadingMode !== null}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Ask a Doubt</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-4 my-3 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {activePanel === "explain" && (
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--fg-subtle)]">
            <span className="font-medium uppercase tracking-wider">Step-by-Step Explanation</span>
            {cachedFlag.explain && <span className="font-mono-num">Served from DB cache</span>}
          </div>
          {loadingMode === "explain" ? (
            <p className="text-xs text-[var(--fg-subtle)]">Generating explanation...</p>
          ) : question.aiExplanationCache ? (
            <MathText content={question.aiExplanationCache} className="text-sm text-[var(--fg)]" />
          ) : null}
        </div>
      )}

      {activePanel === "shortcut" && (
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--fg-subtle)]">
            <span className="font-medium uppercase tracking-wider">1-Line Short Trick</span>
            {cachedFlag.shortcut && <span className="font-mono-num">Served from DB cache</span>}
          </div>
          {loadingMode === "shortcut" ? (
            <p className="text-xs text-[var(--fg-subtle)]">Generating shortcut...</p>
          ) : question.aiShortTrickCache ? (
            <MathText content={question.aiShortTrickCache} className="text-sm text-[var(--fg)]" />
          ) : null}
        </div>
      )}

      {activePanel === "doubt" && (
        <div className="p-4 space-y-3">
          {doubts.length > 0 && (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {doubts.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    "rounded-md border px-3 py-2 text-sm",
                    m.role === "user"
                      ? "border-[var(--border)] bg-[var(--surface-muted)] ml-6"
                      : "border-[var(--border)] bg-[var(--bg)] mr-2"
                  )}
                >
                  <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
                    {m.role === "user" ? "You" : "Tutor"}
                  </p>
                  <MathText content={m.content} className="text-xs sm:text-sm text-[var(--fg)]" />
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAskDoubt} className="flex gap-2">
            <Input
              value={doubtInput}
              onChange={(e) => setDoubtInput(e.target.value)}
              placeholder="Ask a doubt about this question..."
              maxLength={800}
              disabled={loadingMode === "doubt"}
              className="text-xs"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={loadingMode === "doubt" || !doubtInput.trim()}
              className="h-9 px-3"
            >
              {loadingMode === "doubt" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
            </Button>
          </form>
        </div>
      )}
    </section>
  );
}
