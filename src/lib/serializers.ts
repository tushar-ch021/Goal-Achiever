import type {
  AlternateMethod,
  ConceptNote,
  ExtractionProgress,
  GoalDTO,
  GoalScope,
  QuestionDTO,
  QuestionOption,
  TodoDTO,
  TodoPriority,
  TopicSetSummaryDTO,
} from "./types";

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function serializeTodo(item: {
  id: string;
  dateKey: string;
  title: string;
  tag: string | null;
  targetLabel: string | null;
  priority: string;
  isCompleted: boolean;
  completedAt: Date | null;
  carriedFromDateKey: string | null;
  createdAt: Date;
}): TodoDTO {
  const priority: TodoPriority =
    item.priority === "high" || item.priority === "low" ? item.priority : "medium";
  return {
    id: item.id,
    dateKey: item.dateKey,
    title: item.title,
    tag: item.tag,
    targetLabel: item.targetLabel,
    priority,
    isCompleted: item.isCompleted,
    completedAt: item.completedAt ? item.completedAt.toISOString() : null,
    carriedFromDateKey: item.carriedFromDateKey,
    createdAt: item.createdAt.toISOString(),
  };
}

export function serializeGoal(item: {
  id: string;
  scope: string;
  periodKey: string;
  title: string;
  targetLabel: string | null;
  isCompleted: boolean;
  completedAt: Date | null;
  createdAt: Date;
}): GoalDTO {
  const scope: GoalScope = item.scope === "week" ? "week" : "month";
  return {
    id: item.id,
    scope,
    periodKey: item.periodKey,
    title: item.title,
    targetLabel: item.targetLabel,
    isCompleted: item.isCompleted,
    completedAt: item.completedAt ? item.completedAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
  };
}

export function serializeTopicSummary(topic: {
  id: string;
  title: string;
  sourceType: string;
  sourceFileName: string | null;
  customInstructions?: string | null;
  totalQuestions: number;
  solvedQuestionsCount: number;
  correctQuestionsCount: number;
  extractionStatus: string;
  extractionError: string | null;
  lastSolvedOrderIndex: number | null;
  createdAt: Date;
  lastPracticedAt: Date | null;
}): TopicSetSummaryDTO {
  return {
    id: topic.id,
    title: topic.title,
    sourceType: topic.sourceType === "TEXT" ? "TEXT" : "PDF",
    sourceFileName: topic.sourceFileName,
    customInstructions: topic.customInstructions ?? null,
    totalQuestions: topic.totalQuestions,
    solvedQuestionsCount: topic.solvedQuestionsCount,
    correctQuestionsCount: topic.correctQuestionsCount,
    extractionStatus:
      topic.extractionStatus === "processing" ||
      topic.extractionStatus === "partial" ||
      topic.extractionStatus === "failed"
        ? topic.extractionStatus
        : "completed",
    extractionError: topic.extractionError,
    lastSolvedOrderIndex: topic.lastSolvedOrderIndex,
    createdAt: topic.createdAt.toISOString(),
    lastPracticedAt: topic.lastPracticedAt ? topic.lastPracticedAt.toISOString() : null,
  };
}

export function serializeQuestion(
  q: {
    id: string;
    orderIndex: number;
    displayNumber: string;
    subTopic: string;
    pyqTag?: string | null;
    questionEn: string;
    questionHi: string | null;
    optionsJson: string;
    correctOption: string;
    pdfSolution: string;
    alternateMethodsJson: string;
    hasDiagramWarning: boolean;
    aiExplanationCache: string | null;
    aiShortTrickCache: string | null;
  },
  attempt?: {
    selectedOption: string | null;
    isCorrect: boolean | null;
    isMarkedForReview: boolean;
    isBookmarked: boolean;
    userNote: string | null;
    updatedAt: Date;
  } | null
): QuestionDTO {
  const options = safeJsonParse<QuestionOption[]>(q.optionsJson, []);
  const alternateMethods = safeJsonParse<AlternateMethod[]>(q.alternateMethodsJson, []);
  const correctOption =
    q.correctOption === "A" ||
    q.correctOption === "B" ||
    q.correctOption === "C" ||
    q.correctOption === "D"
      ? q.correctOption
      : "";

  const selectedOption =
    attempt?.selectedOption === "A" ||
    attempt?.selectedOption === "B" ||
    attempt?.selectedOption === "C" ||
    attempt?.selectedOption === "D"
      ? attempt.selectedOption
      : null;

  return {
    id: q.id,
    orderIndex: q.orderIndex,
    displayNumber: q.displayNumber,
    subTopic: q.subTopic,
    pyqTag: q.pyqTag ?? null,
    questionEn: q.questionEn,
    questionHi: q.questionHi,
    options,
    correctOption,
    pdfSolution: q.pdfSolution,
    alternateMethods,
    hasDiagramWarning: q.hasDiagramWarning,
    aiExplanationCache: q.aiExplanationCache,
    aiShortTrickCache: q.aiShortTrickCache,
    attempt: attempt
      ? {
          selectedOption,
          isCorrect: attempt.isCorrect,
          isMarkedForReview: attempt.isMarkedForReview,
          isBookmarked: attempt.isBookmarked,
          userNote: attempt.userNote,
          updatedAt: attempt.updatedAt.toISOString(),
        }
      : null,
  };
}

export function parseConceptNotes(raw: string): ConceptNote[] {
  return safeJsonParse<ConceptNote[]>(raw, []);
}

export function parseExtractionProgress(raw: string | null): ExtractionProgress | null {
  return safeJsonParse<ExtractionProgress | null>(raw, null);
}
