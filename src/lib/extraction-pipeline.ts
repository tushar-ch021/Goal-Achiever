import { prisma } from "./db";
import { getGeminiConfig } from "./env";
import {
  extractQuestionsFromPdfChunk,
  extractQuestionsFromTextChunk,
  type ExtractedQuestionRaw,
} from "./gemini";
import { computeChunkRanges, loadPdfMetadata, slicePdfChunkBase64 } from "./pdf-utils";
import { chunkRawText } from "./text-chunker";
import type { ConceptNote, ExtractionProgress } from "./types";

function normalizeStem(text: string): string {
  return text
    .toLowerCase()
    .replace(/\$+/g, "")
    .replace(/[^a-z0-9\u0900-\u097f]/g, "")
    .slice(0, 56);
}

function normalizeDisplayNum(num: string): string {
  return num.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function questionQualityScore(q: ExtractedQuestionRaw): number {
  let score = 0;
  score += q.options.length * 10;
  if (q.correctOption) score += 25;
  if (q.questionHi) score += 15;
  if (q.pyqTag) score += 5;
  score += Math.min(q.pdfSolution.length, 400) / 10;
  score += q.alternateMethods.length * 12;
  score += Math.min(q.questionEn.length, 300) / 30;
  return score;
}

function mergeQuestions(
  existing: ExtractedQuestionRaw[],
  incoming: ExtractedQuestionRaw[]
): ExtractedQuestionRaw[] {
  const result = [...existing];
  const byStem = new Map<string, number>();
  const byNumAndPrefix = new Map<string, number>();

  result.forEach((q, idx) => {
    const stem = normalizeStem(q.questionEn);
    const numKey = `${normalizeDisplayNum(q.displayNumber)}::${stem.slice(0, 20)}`;
    if (stem.length >= 16) byStem.set(stem, idx);
    if (normalizeDisplayNum(q.displayNumber)) byNumAndPrefix.set(numKey, idx);
  });

  for (const q of incoming) {
    const stem = normalizeStem(q.questionEn);
    const numKey = `${normalizeDisplayNum(q.displayNumber)}::${stem.slice(0, 20)}`;

    const matchedIdx =
      (stem.length >= 16 ? byStem.get(stem) : undefined) ??
      (normalizeDisplayNum(q.displayNumber) ? byNumAndPrefix.get(numKey) : undefined);

    if (matchedIdx !== undefined) {
      const prev = result[matchedIdx];
      if (questionQualityScore(q) > questionQualityScore(prev)) {
        result[matchedIdx] = {
          ...q,
          pyqTag: q.pyqTag || prev.pyqTag,
          questionHi: q.questionHi || prev.questionHi,
          pdfSolution: q.pdfSolution.length >= prev.pdfSolution.length ? q.pdfSolution : prev.pdfSolution,
          correctOption: q.correctOption || prev.correctOption,
          alternateMethods:
            q.alternateMethods.length >= prev.alternateMethods.length
              ? q.alternateMethods
              : prev.alternateMethods,
          options: q.options.length >= prev.options.length ? q.options : prev.options,
        };
      } else if (!prev.pyqTag && q.pyqTag) {
        result[matchedIdx] = { ...prev, pyqTag: q.pyqTag };
      }
      continue;
    }

    const newIdx = result.length;
    result.push(q);
    if (stem.length >= 16) byStem.set(stem, newIdx);
    if (normalizeDisplayNum(q.displayNumber)) byNumAndPrefix.set(numKey, newIdx);
  }

  return result;
}

function mergeConceptNotes(existing: ConceptNote[], incoming: ConceptNote[]): ConceptNote[] {
  const seen = new Set(
    existing.map((c) => `${c.title.toLowerCase().trim()}::${normalizeStem(c.content)}`)
  );
  const out = [...existing];
  for (const note of incoming) {
    const key = `${note.title.toLowerCase().trim()}::${normalizeStem(note.content)}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(note);
    }
  }
  return out;
}

async function persistTopicSnapshot(params: {
  topicSetId: string;
  userId: string;
  conceptNotes: ConceptNote[];
  questions: ExtractedQuestionRaw[];
  status: "processing" | "completed" | "partial" | "failed";
  progress: ExtractionProgress;
  error?: string | null;
}) {
  await prisma.topicSet.updateMany({
    where: { id: params.topicSetId, userId: params.userId },
    data: {
      conceptNotesJson: JSON.stringify(params.conceptNotes),
      totalQuestions: params.questions.length,
      extractionStatus: params.status,
      extractionProgressJson: JSON.stringify(params.progress),
      extractionError: params.error ?? null,
    },
  });
}

async function replaceQuestionsInDb(
  topicSetId: string,
  userId: string,
  questions: ExtractedQuestionRaw[]
) {
  await prisma.question.deleteMany({
    where: { topicSetId, userId },
  });

  if (questions.length === 0) return;

  await prisma.question.createMany({
    data: questions.map((q, index) => ({
      userId,
      topicSetId,
      orderIndex: index,
      displayNumber: q.displayNumber || String(index + 1),
      subTopic: q.subTopic || "General",
      pyqTag: q.pyqTag ?? null,
      questionEn: q.questionEn || q.questionHi || "",
      questionHi: q.questionHi,
      optionsJson: JSON.stringify(q.options),
      correctOption: q.correctOption || "",
      pdfSolution: q.pdfSolution || "",
      alternateMethodsJson: JSON.stringify(q.alternateMethods),
      hasDiagramWarning: q.hasDiagramWarning,
    })),
  });
}

export async function runPdfExtractionPipeline(params: {
  topicSetId: string;
  userId: string;
  title: string;
  pdfBuffer: Buffer;
  customInstructions?: string | null;
  emit: (event: ExtractionProgress) => void;
}): Promise<{
  status: "completed" | "partial" | "failed";
  totalQuestions: number;
  totalConcepts: number;
  error?: string;
}> {
  const { chunkSize, chunkOverlap } = getGeminiConfig();

  const { doc, pageCount } = await loadPdfMetadata(params.pdfBuffer);
  const ranges = computeChunkRanges(pageCount, chunkSize, chunkOverlap);

  let questions: ExtractedQuestionRaw[] = [];
  let conceptNotes: ConceptNote[] = [];
  let failedChunks = 0;
  let lastError: string | null = null;

  const prepProgress: ExtractionProgress = {
    stage: "chunking",
    currentChunk: 0,
    totalChunks: ranges.length,
    startPage: 1,
    endPage: Math.min(pageCount, chunkSize),
    totalPages: pageCount,
    extractedQuestions: 0,
    extractedConcepts: 0,
    message: `Split ${pageCount} pages into ${ranges.length} batches (overlap ${chunkOverlap}p)`,
  };
  params.emit(prepProgress);
  await persistTopicSnapshot({
    topicSetId: params.topicSetId,
    userId: params.userId,
    conceptNotes,
    questions,
    status: "processing",
    progress: prepProgress,
  });

  for (const range of ranges) {
    const startProgress: ExtractionProgress = {
      stage: "extracting",
      currentChunk: range.chunkIndex + 1,
      totalChunks: ranges.length,
      startPage: range.startPage,
      endPage: range.endPage,
      totalPages: pageCount,
      extractedQuestions: questions.length,
      extractedConcepts: conceptNotes.length,
      message: `Processing pages ${range.startPage}–${range.endPage} of ${pageCount} • ${questions.length} questions extracted`,
    };
    params.emit(startProgress);
    await persistTopicSnapshot({
      topicSetId: params.topicSetId,
      userId: params.userId,
      conceptNotes,
      questions,
      status: "processing",
      progress: startProgress,
    });

    try {
      const pendingSlices: number[][] = [range.indices];
      while (pendingSlices.length > 0) {
        const indices = pendingSlices.shift()!;
        const pdfBase64 = await slicePdfChunkBase64(doc, indices);

        // Stay comfortably below Gemini inlineData ~20MB JSON payload limit for heavy scanned pages
        if (pdfBase64.length > 18_000_000 && indices.length > 1) {
          const mid = Math.ceil(indices.length / 2);
          pendingSlices.unshift(indices.slice(mid));
          pendingSlices.unshift(indices.slice(0, mid));
          continue;
        }

        const subStart = indices[0] + 1;
        const subEnd = indices[indices.length - 1] + 1;
        const chunkResult = await extractQuestionsFromPdfChunk({
          pdfBase64,
          startPage: subStart,
          endPage: subEnd,
          totalPages: pageCount,
          topicTitle: params.title,
          customInstructions: params.customInstructions,
          onRetry: (attempt, delayMs) => {
            params.emit({
              ...startProgress,
              message: `Rate limit hit on pages ${subStart}–${subEnd}. Retrying (${attempt}) in ${Math.ceil(delayMs / 1000)}s...`,
            });
          },
        });

        conceptNotes = mergeConceptNotes(conceptNotes, chunkResult.conceptNotes);
        questions = mergeQuestions(questions, chunkResult.questions);
      }

      const postProgress: ExtractionProgress = {
        stage: "extracting",
        currentChunk: range.chunkIndex + 1,
        totalChunks: ranges.length,
        startPage: range.startPage,
        endPage: range.endPage,
        totalPages: pageCount,
        extractedQuestions: questions.length,
        extractedConcepts: conceptNotes.length,
        message: `Completed pages ${range.startPage}–${range.endPage} of ${pageCount} • ${questions.length} questions extracted`,
      };
      params.emit(postProgress);
      await persistTopicSnapshot({
        topicSetId: params.topicSetId,
        userId: params.userId,
        conceptNotes,
        questions,
        status: "processing",
        progress: postProgress,
      });
    } catch (err) {
      failedChunks += 1;
      lastError = err instanceof Error ? err.message : "Extraction chunk failed.";
      const lower = lastError.toLowerCase();
      if (lower.includes("gemini_api_key") || lower.includes("api key not valid") || lower.includes("per day") || lower.includes("perday")) {
        break;
      }
    }
  }

  const saveProgress: ExtractionProgress = {
    stage: "saving",
    currentChunk: ranges.length,
    totalChunks: ranges.length,
    startPage: 1,
    endPage: pageCount,
    totalPages: pageCount,
    extractedQuestions: questions.length,
    extractedConcepts: conceptNotes.length,
    message: `Saving ${questions.length} questions and ${conceptNotes.length} concept sheets...`,
  };
  params.emit(saveProgress);

  await replaceQuestionsInDb(params.topicSetId, params.userId, questions);

  let finalStatus: "completed" | "partial" | "failed" = "completed";
  if (failedChunks > 0 && questions.length > 0) {
    finalStatus = "partial";
  } else if (failedChunks > 0 && questions.length === 0) {
    finalStatus = "failed";
  }

  const doneProgress: ExtractionProgress = {
    stage: finalStatus,
    currentChunk: ranges.length,
    totalChunks: ranges.length,
    startPage: 1,
    endPage: pageCount,
    totalPages: pageCount,
    extractedQuestions: questions.length,
    extractedConcepts: conceptNotes.length,
    message:
      finalStatus === "completed"
        ? `Done. Extracted ${questions.length} questions and ${conceptNotes.length} concept notes.`
        : finalStatus === "partial"
          ? `Partially completed: saved ${questions.length} questions (${failedChunks} batch failed).`
          : `Extraction failed: ${lastError ?? "No questions could be extracted."}`,
  };

  await persistTopicSnapshot({
    topicSetId: params.topicSetId,
    userId: params.userId,
    conceptNotes,
    questions,
    status: finalStatus,
    progress: doneProgress,
    error: finalStatus === "completed" ? null : lastError,
  });

  params.emit(doneProgress);
  return {
    status: finalStatus,
    totalQuestions: questions.length,
    totalConcepts: conceptNotes.length,
    error: lastError ?? undefined,
  };
}

export async function runTextExtractionPipeline(params: {
  topicSetId: string;
  userId: string;
  title: string;
  rawText: string;
  customInstructions?: string | null;
  emit: (event: ExtractionProgress) => void;
}): Promise<{
  status: "completed" | "partial" | "failed";
  totalQuestions: number;
  totalConcepts: number;
  error?: string;
}> {
  const chunks = chunkRawText(params.rawText);
  let questions: ExtractedQuestionRaw[] = [];
  let conceptNotes: ConceptNote[] = [];
  let failedChunks = 0;
  let lastError: string | null = null;

  for (const chunk of chunks) {
    const startProgress: ExtractionProgress = {
      stage: "extracting",
      currentChunk: chunk.chunkIndex + 1,
      totalChunks: chunks.length,
      startPage: chunk.chunkIndex + 1,
      endPage: chunk.chunkIndex + 1,
      totalPages: chunks.length,
      extractedQuestions: questions.length,
      extractedConcepts: conceptNotes.length,
      message: `Processing text batch ${chunk.chunkIndex + 1} of ${chunks.length} • ${questions.length} questions extracted`,
    };
    params.emit(startProgress);

    try {
      const result = await extractQuestionsFromTextChunk({
        text: chunk.text,
        chunkIndex: chunk.chunkIndex,
        totalChunks: chunks.length,
        topicTitle: params.title,
        customInstructions: params.customInstructions,
        onRetry: (attempt, delayMs) => {
          params.emit({
            ...startProgress,
            message: `Rate limit hit on batch ${chunk.chunkIndex + 1}. Retrying (${attempt}) in ${Math.ceil(delayMs / 1000)}s...`,
          });
        },
      });
      conceptNotes = mergeConceptNotes(conceptNotes, result.conceptNotes);
      questions = mergeQuestions(questions, result.questions);
    } catch (err) {
      failedChunks += 1;
      lastError = err instanceof Error ? err.message : "Text extraction failed.";
      const lower = lastError.toLowerCase();
      if (lower.includes("gemini_api_key") || lower.includes("api key not valid")) {
        break;
      }
    }
  }

  await replaceQuestionsInDb(params.topicSetId, params.userId, questions);

  let finalStatus: "completed" | "partial" | "failed" = "completed";
  if (failedChunks > 0 && questions.length > 0) finalStatus = "partial";
  else if (failedChunks > 0 && questions.length === 0) finalStatus = "failed";

  const doneProgress: ExtractionProgress = {
    stage: finalStatus,
    currentChunk: chunks.length,
    totalChunks: chunks.length,
    startPage: 1,
    endPage: chunks.length,
    totalPages: chunks.length,
    extractedQuestions: questions.length,
    extractedConcepts: conceptNotes.length,
    message:
      finalStatus === "completed"
        ? `Done. Extracted ${questions.length} questions and ${conceptNotes.length} concept notes.`
        : finalStatus === "partial"
          ? `Partially completed: saved ${questions.length} questions.`
          : `Extraction failed: ${lastError ?? "No questions extracted."}`,
  };

  await persistTopicSnapshot({
    topicSetId: params.topicSetId,
    userId: params.userId,
    conceptNotes,
    questions,
    status: finalStatus,
    progress: doneProgress,
    error: finalStatus === "completed" ? null : lastError,
  });

  params.emit(doneProgress);
  return {
    status: finalStatus,
    totalQuestions: questions.length,
    totalConcepts: conceptNotes.length,
    error: lastError ?? undefined,
  };
}
