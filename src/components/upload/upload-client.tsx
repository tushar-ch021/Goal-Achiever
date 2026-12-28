"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import Link from "next/link";
import { AlertTriangle, Check, FileText, FileUp, Loader2, X } from "lucide-react";
import type { ExtractionProgress } from "@/lib/types";
import { Button, Input, ProgressBar, Textarea, cn } from "@/components/ui/primitives";

type UploadMode = "pdf" | "text";

const INSTRUCTION_PRESETS = [
  "Skip theory pages",
  "Keep solutions concise",
  "Only extract MCQs",
  "Focus on hard / Tier-2 questions",
];

function suggestNameFromFile(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

interface DoneResult {
  topicSetId: string;
  status: "completed" | "partial" | "failed";
  totalQuestions: number;
  totalConcepts: number;
  error?: string;
}

export function UploadClient({ maxUploadMb = 100 }: { maxUploadMb?: number }) {
  const [mode, setMode] = useState<UploadMode>("pdf");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [customInstructions, setCustomInstructions] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [result, setResult] = useState<DoneResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectFile = (candidate: File | null) => {
    setError(null);
    setResult(null);
    if (!candidate) {
      setFile(null);
      return;
    }
    if (!candidate.name.toLowerCase().endsWith(".pdf")) {
      setError("Only .pdf files are supported.");
      return;
    }
    if (candidate.size > maxUploadMb * 1024 * 1024) {
      const sizeMb = (candidate.size / (1024 * 1024)).toFixed(1);
      setError(
        `File is ${sizeMb} MB, exceeding the ${maxUploadMb} MB upload limit.`
      );
      return;
    }
    setFile(candidate);
    if (!title.trim()) {
      setTitle(suggestNameFromFile(candidate.name));
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] ?? null;
    selectFile(dropped);
  };

  const consumeSse = async (response: Response) => {
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("Streaming response unavailable.");
    }
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() ?? "";

      for (const block of chunks) {
        const lines = block.split("\n");
        let eventType = "message";
        let dataRaw = "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataRaw += line.slice(5).trim();
          }
        }
        if (!dataRaw) continue;
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(dataRaw);
        } catch {
          continue;
        }

        if (eventType === "init") {
          setActiveTopicId(String(payload.topicSetId ?? ""));
        } else if (eventType === "progress") {
          setProgress(payload as unknown as ExtractionProgress);
        } else if (eventType === "done") {
          setResult(payload as unknown as DoneResult);
        } else if (eventType === "error") {
          setError(String(payload.error ?? "Extraction failed."));
        }
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setProgress(null);
    setActiveTopicId(null);

    if (mode === "pdf") {
      if (!file) {
        setError("Select a PDF file first.");
        return;
      }
      setProcessing(true);
      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("title", title.trim() || suggestNameFromFile(file.name));
        if (customInstructions.trim()) {
          formData.append("customInstructions", customInstructions.trim());
        }

        const res = await fetch("/api/topics/upload", {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || `Upload failed (${res.status}).`);
        }

        await consumeSse(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "PDF extraction failed.");
      } finally {
        setProcessing(false);
      }
      return;
    }

    // Raw text mode
    const trimmedTitle = title.trim();
    const trimmedText = rawText.trim();
    if (!trimmedTitle) {
      setError("Enter a topic name.");
      return;
    }
    if (trimmedText.length < 20) {
      setError("Paste at least 20 characters of question content.");
      return;
    }

    setProcessing(true);
    try {
      const res = await fetch("/api/topics/upload-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          rawText: trimmedText,
          customInstructions: customInstructions.trim() || null,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Extraction failed (${res.status}).`);
      }

      await consumeSse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Text extraction failed.");
    } finally {
      setProcessing(false);
    }
  };

  const progressPct =
    progress && progress.totalChunks > 0
      ? Math.round((progress.currentChunk / progress.totalChunks) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <h1 className="text-base font-semibold tracking-tight text-[var(--fg)]">
          Upload Study Sheet
        </h1>
        <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
          <button
            type="button"
            disabled={processing}
            onClick={() => {
              setMode("pdf");
              setError(null);
            }}
            className={cn(
              "rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              mode === "pdf"
                ? "bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)] border border-transparent"
            )}
          >
            PDF Upload
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => {
              setMode("text");
              setError(null);
            }}
            className={cn(
              "rounded px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              mode === "text"
                ? "bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)] border border-transparent"
            )}
          >
            Raw Text
          </button>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
      >
        <div className="space-y-1.5">
          <label htmlFor="topic-title" className="block text-xs font-medium text-[var(--fg-muted)]">
            Topic Name
          </label>
          <Input
            id="topic-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Ratio & Proportion (SSC Sheet)"
            maxLength={140}
            disabled={processing}
          />
        </div>

        {mode === "pdf" ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--fg-muted)]">
              PDF File (.pdf, max {maxUploadMb} MB)
            </span>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => !processing && fileInputRef.current?.click()}
              className={cn(
                "flex flex-col items-center justify-center rounded-md border border-dashed px-4 py-8 text-center transition-colors cursor-pointer",
                dragActive
                  ? "border-[var(--fg)] bg-[var(--surface-muted)]"
                  : "border-[var(--border-strong)] bg-[var(--bg)] hover:bg-[var(--surface-muted)]/60",
                processing && "pointer-events-none opacity-60"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
              />
              {file ? (
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-[var(--fg-muted)]" />
                  <div className="text-left">
                    <p className="text-sm font-medium text-[var(--fg)]">{file.name}</p>
                    <p className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                      {(file.size / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectFile(null);
                    }}
                    aria-label="Remove file"
                    className="rounded p-1 text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <FileUp className="h-5 w-5 text-[var(--fg-subtle)] mb-2" />
                  <p className="text-sm text-[var(--fg)]">Drop PDF here or click to browse</p>
                  <p className="mt-1 font-mono-num text-[11px] text-[var(--fg-subtle)]">
                    Chunked in 5-page batches · 1-page overlap · 429 retry queue
                  </p>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="raw-text"
                className="block text-xs font-medium text-[var(--fg-muted)]"
              >
                Question Content
              </label>
              <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
                {rawText.length.toLocaleString()} chars
              </span>
            </div>
            <Textarea
              id="raw-text"
              rows={12}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste bilingual questions, options, formulas, and solutions..."
              className="font-mono-num text-xs leading-relaxed"
              disabled={processing}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="custom-instructions"
              className="block text-xs font-medium text-[var(--fg-muted)]"
            >
              Custom Instructions{" "}
              <span className="font-normal text-[var(--fg-subtle)]">(optional)</span>
            </label>
            <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
              {customInstructions.length} / 2000
            </span>
          </div>
          <Textarea
            id="custom-instructions"
            rows={3}
            maxLength={2000}
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            placeholder="Tell the AI how to analyze this sheet (e.g., skip solved examples, extract only questions 1–50, keep solutions concise, include exact exam/year PYQ tags)..."
            className="text-xs leading-relaxed"
            disabled={processing}
          />
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {INSTRUCTION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={processing}
                onClick={() =>
                  setCustomInstructions((prev) => {
                    const trimmed = prev.trim();
                    if (!trimmed) return preset;
                    if (trimmed.toLowerCase().includes(preset.toLowerCase())) return prev;
                    const sep = /[.!?;]$/.test(trimmed) ? " " : ". ";
                    return `${trimmed}${sep}${preset}`.slice(0, 2000);
                  })
                }
                className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer disabled:opacity-50"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="font-mono-num text-[11px] text-[var(--fg-subtle)]">
            {mode === "pdf" ? "Raw file discarded after extraction" : "Max 300,000 chars"}
          </span>
          <Button type="submit" variant="primary" disabled={processing}>
            {processing && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{processing ? "Extracting..." : "Start Extraction"}</span>
          </Button>
        </div>
      </form>

      {/* Live Extraction Status Bar */}
      {(progress || processing) && !result && (
        <section
          aria-live="polite"
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--fg)] flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--fg-muted)]" />
              {progress?.message ?? "Uploading and preparing PDF..."}
            </span>
            <span className="font-mono-num text-[var(--fg-muted)]">{progressPct}%</span>
          </div>
          <ProgressBar
            value={progress?.currentChunk ?? 0}
            max={Math.max(1, progress?.totalChunks ?? 1)}
          />
          {progress && (
            <div className="flex flex-wrap gap-4 font-mono-num text-[11px] text-[var(--fg-subtle)]">
              <span>
                Batch {progress.currentChunk}/{progress.totalChunks}
              </span>
              <span>Pages {progress.startPage}–{progress.endPage} / {progress.totalPages}</span>
              <span>{progress.extractedQuestions} questions</span>
              <span>{progress.extractedConcepts} concept notes</span>
            </div>
          )}
        </section>
      )}

      {/* Result Banner */}
      {result && (
        <section
          className={cn(
            "rounded-lg border p-4 space-y-3",
            result.status === "completed"
              ? "border-[var(--accent-border)] bg-[var(--accent-bg)]"
              : result.status === "partial"
                ? "border-[var(--warn-border)] bg-[var(--warn-bg)]"
                : "border-[var(--danger-border)] bg-[var(--danger-bg)]"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--fg)]">
              {result.status === "completed" ? (
                <Check className="h-4 w-4 text-[var(--accent-text)] stroke-[2.5]" />
              ) : (
                <AlertTriangle className="h-4 w-4" />
              )}
              <span>
                {result.status === "completed"
                  ? "Extraction complete"
                  : result.status === "partial"
                    ? "Partially extracted"
                    : "Extraction failed"}
              </span>
            </div>
            <span className="font-mono-num text-xs text-[var(--fg-muted)]">
              {result.totalQuestions} questions · {result.totalConcepts} concept notes
            </span>
          </div>

          {result.error && (
            <p className="text-xs text-[var(--fg-muted)]">{result.error}</p>
          )}

          <div className="flex items-center gap-2">
            {(result.topicSetId || activeTopicId) && result.totalQuestions > 0 && (
              <Link
                href={`/study/${result.topicSetId || activeTopicId}`}
                className="inline-flex h-8 items-center rounded-md bg-[var(--primary)] px-3 text-xs font-medium text-[var(--primary-fg)] hover:bg-[var(--primary-hover)]"
              >
                Open Study Environment
              </Link>
            )}
            <Link
              href="/library"
              className="inline-flex h-8 items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)]"
            >
              View Library
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
