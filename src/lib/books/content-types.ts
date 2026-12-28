/**
 * Shared TypeScript types for structured digital content of
 * "Vocab Prodigy by Nimisha Bansal" (all 15 chapters, book-faithful layout).
 */

export type BookContentKind =
  | "root-list"
  | "root-groups"
  | "editorial-vocab"
  | "confusing-words"
  | "ows-groups"
  | "question-pages"
  | "foreign-words"
  | "idioms"
  | "phrasal-verbs"
  | "fixed-prepositions";

export interface RootListItem {
  num: string;
  root: string;
  meaning: string;
  pdfPage: number;
}

export interface RootGroupSubBlock {
  type: "root" | "word" | "sub" | "item";
  label?: string;
  num?: string;
  text?: string;
  pdfPage: number;
}

export interface RootGroupWordEntry {
  wordHeading: string;
  pdfPage: number;
  synonyms: { num: string; text: string; pdfPage: number }[];
  antonyms: { num: string; text: string; pdfPage: number }[];
  other: { num: string; text: string; pdfPage: number }[];
}

export interface RootFamilyGroup {
  rootHeading: string;
  pdfPage: number;
  words: RootGroupWordEntry[];
}

export interface EditorialVocabEntry {
  num: string;
  word: string;
  meaningHi?: string | null;
  meaningEn?: string | null;
  synonyms?: string | null;
  antonyms?: string | null;
  example?: string | null;
  continuation?: string[];
  pdfPage: number;
}

export interface ConfusingWordGroup {
  num: string;
  title: string;
  paragraphs: string[];
  pdfPage: number;
}

export interface OwsItem {
  num: string;
  phrase: string;
  word: string;
  pdfPage: number;
}

export interface OwsCategoryGroup {
  category: string;
  pdfPage: number;
  items: OwsItem[];
  notes: string[];
}

export type QuestionPageBlock =
  | { type: "heading"; text: string; pdfPage: number }
  | { type: "direction"; text: string; pdfPage: number }
  | { type: "example"; text: string; pdfPage: number }
  | {
      type: "question";
      num: string;
      prompt: string;
      options: { label: string; text: string }[];
      pdfPage: number;
    }
  | {
      type: "answers";
      title: string;
      items: { num: string; answer: string }[];
      pdfPage: number;
    }
  | { type: "text"; text: string; pdfPage: number };

export interface ForeignWordRow {
  num: string;
  word: string;
  source: string;
  meaning: string;
  pdfPage: number;
}

export interface IdiomItem {
  num: string;
  idiom: string;
  meaning: string;
  example?: string | null;
  pdfPage: number;
}

export interface IdiomGroup {
  heading: string;
  pdfPage: number;
  items: IdiomItem[];
}

export interface PhrasalVerbRow {
  letter?: string;
  verb: string;
  definition: string;
  example: string;
  pdfPage: number;
}

export interface PhrasalVerbGroup {
  letter: string;
  rows: PhrasalVerbRow[];
}

export interface FixedPrepositionRow {
  phrase: string;
  meaning: string;
  example: string;
  pdfPage: number;
}

export interface CompiledChapterBase {
  chapterNumber: number;
  slug: string;
  kind: BookContentKind;
  title: string;
  printedPageLabel: string;
  pdfStart: number;
  pdfEnd: number;
  expectedPages: number;
  transcribedPages: number;
  missingPages: number[];
  itemCount: number;
  unclearCount: number;
  modelsUsed: string[];
  compiledAt: string;
}

export type CompiledChapterData =
  | (CompiledChapterBase & { kind: "root-list"; items: RootListItem[] })
  | (CompiledChapterBase & { kind: "root-groups"; groups: RootFamilyGroup[] })
  | (CompiledChapterBase & { kind: "editorial-vocab"; entries: EditorialVocabEntry[]; leadingNotes: string[] })
  | (CompiledChapterBase & { kind: "confusing-words"; groups: ConfusingWordGroup[]; leadingNotes: string[] })
  | (CompiledChapterBase & { kind: "ows-groups"; categories: OwsCategoryGroup[] })
  | (CompiledChapterBase & { kind: "question-pages"; blocks: QuestionPageBlock[] })
  | (CompiledChapterBase & { kind: "foreign-words"; rows: ForeignWordRow[] })
  | (CompiledChapterBase & { kind: "idioms"; groups: IdiomGroup[]; leadingNotes: string[] })
  | (CompiledChapterBase & { kind: "phrasal-verbs"; groups: PhrasalVerbGroup[] })
  | (CompiledChapterBase & { kind: "fixed-prepositions"; rows: FixedPrepositionRow[] });

export interface BookContentSummary {
  bookId: string;
  compiledAt: string;
  totalExpectedPages: number;
  totalTranscribedPages: number;
  totalItems: number;
  totalUnclear: number;
  chapters: {
    chapterNumber: number;
    slug: string;
    kind: BookContentKind;
    expectedPages: number;
    transcribedPages: number;
    missingPages: number[];
    itemCount: number;
    unclearCount: number;
  }[];
}
