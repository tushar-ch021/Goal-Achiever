export type TodoPriority = "low" | "medium" | "high";

export type GoalScope = "month" | "week";

export interface GoalDTO {
  id: string;
  scope: GoalScope;
  periodKey: string;
  title: string;
  targetLabel: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface TodoDTO {
  id: string;
  dateKey: string;
  title: string;
  tag: string | null;
  targetLabel: string | null;
  priority: TodoPriority;
  isCompleted: boolean;
  completedAt: string | null;
  carriedFromDateKey: string | null;
  createdAt: string;
}

export interface DailyLogSummary {
  dateKey: string;
  totalTasks: number;
  completedTasks: number;
  allCompleted: boolean;
  questionsSolvedCount: number;
}

export interface DailyPracticeDTO {
  topicSetId: string;
  topicTitle: string;
  attemptedCount: number;
  correctCount: number;
}

export interface QuestionOption {
  label: "A" | "B" | "C" | "D";
  text: string;
}

export interface AlternateMethod {
  label: string;
  steps: string;
}

export interface WorkedExample {
  problem: string;
  solution: string;
}

export interface ConceptNote {
  title: string;
  subTopic: string;
  content: string;
  formulas: string[];
  workedExamples: WorkedExample[];
}

export interface ExtractionProgress {
  stage: "preparing" | "chunking" | "extracting" | "saving" | "completed" | "partial" | "failed";
  currentChunk: number;
  totalChunks: number;
  startPage: number;
  endPage: number;
  totalPages: number;
  extractedQuestions: number;
  extractedConcepts: number;
  message?: string;
}

export interface TopicSetSummaryDTO {
  id: string;
  title: string;
  sourceType: "PDF" | "TEXT";
  sourceFileName: string | null;
  customInstructions: string | null;
  totalQuestions: number;
  solvedQuestionsCount: number;
  correctQuestionsCount: number;
  extractionStatus: "processing" | "completed" | "partial" | "failed";
  extractionError: string | null;
  lastSolvedOrderIndex: number | null;
  createdAt: string;
  lastPracticedAt: string | null;
}

export interface QuestionAttemptDTO {
  selectedOption: "A" | "B" | "C" | "D" | null;
  isCorrect: boolean | null;
  isMarkedForReview: boolean;
  isBookmarked: boolean;
  userNote: string | null;
  updatedAt: string;
}

export interface TutorDoubtDTO {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface QuestionDTO {
  id: string;
  orderIndex: number;
  displayNumber: string;
  subTopic: string;
  pyqTag: string | null;
  questionEn: string;
  questionHi: string | null;
  options: QuestionOption[];
  correctOption: "" | "A" | "B" | "C" | "D";
  pdfSolution: string;
  alternateMethods: AlternateMethod[];
  hasDiagramWarning: boolean;
  aiExplanationCache: string | null;
  aiShortTrickCache: string | null;
  attempt: QuestionAttemptDTO | null;
}

export interface TopicSetDetailDTO extends TopicSetSummaryDTO {
  conceptNotes: ConceptNote[];
  extractionProgress: ExtractionProgress | null;
  questions: QuestionDTO[];
}
