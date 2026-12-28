export interface BookPageNote {
  pdfPage: number;
  severity: "info" | "warning";
  message: string;
}

export interface BookChapter {
  slug: string;
  chapterNumber: number | null; // null for front/back matter
  title: string;
  shortTitle: string;
  indexListedRange?: string; // if different from actual content
  pdfStart: number;
  pdfEnd: number;
  printedPageLabel: string;
  summary: string;
  pageCount: number;
  badge?: string;
  notes?: BookPageNote[];
  /** Returns the printed book page number (or label) for a given 1-based PDF page */
  getBookPageLabel: (pdfPage: number) => string;
}

export interface BookDefinition {
  id: string;
  title: string;
  shortTitle: string;
  author: string;
  subject: string;
  isbn: string;
  totalPdfPages: number;
  basePath: string;
  chapters: BookChapter[];
  frontMatter: BookChapter;
  backCover: BookChapter;
  auditNotes: {
    chapterLabel: string;
    severity: "info" | "warning";
    text: string;
  }[];
}

function makeChapter(
  config: Omit<BookChapter, "pageCount">
): BookChapter {
  return {
    ...config,
    pageCount: config.pdfEnd - config.pdfStart + 1,
  };
}

export const VOCAB_PRODIGY_BOOK: BookDefinition = {
  id: "vocab-prodigy",
  title: "Vocab Prodigy by Nimisha Bansal",
  shortTitle: "Vocab Prodigy",
  author: "Nimisha Bansal",
  subject: "English",
  isbn: "978-93-90251-02-5",
  totalPdfPages: 300,
  basePath: "/english/vocab-prodigy",
  frontMatter: makeChapter({
    slug: "front-matter",
    chapterNumber: null,
    title: "Cover, Title Page & Index",
    shortTitle: "Book Index",
    pdfStart: 1,
    pdfEnd: 3,
    printedPageLabel: "Front Matter",
    summary: "Original book cover, title page, and the 15-chapter Index.",
    getBookPageLabel: (p) =>
      p === 1 ? "Cover" : p === 2 ? "Title Page" : "Index",
  }),
  backCover: makeChapter({
    slug: "back-cover",
    chapterNumber: null,
    title: "Back Cover",
    shortTitle: "Back Cover",
    pdfStart: 300,
    pdfEnd: 300,
    printedPageLabel: "Back Cover",
    summary: "Original book back cover with ISBN and edition details.",
    getBookPageLabel: () => "Back Cover",
  }),
  chapters: [
    makeChapter({
      slug: "chapter-1",
      chapterNumber: 1,
      title: "List of 220 Root Words",
      shortTitle: "List of 220 Root Words",
      pdfStart: 4,
      pdfEnd: 6,
      printedPageLabel: "p. 7–9",
      summary: "4-column quick reference table of Greek/Latin root words and their core meanings.",
      getBookPageLabel: (p) => `p. ${p + 3}`,
    }),
    makeChapter({
      slug: "chapter-2",
      chapterNumber: 2,
      title: "Most Important 3000 Words",
      shortTitle: "Most Important 3000 Words",
      pdfStart: 7,
      pdfEnd: 42,
      printedPageLabel: "p. 10–45",
      summary: "3016 high-frequency words grouped under 104 root families (A/AN through VOR).",
      getBookPageLabel: (p) => `p. ${p + 3}`,
    }),
    makeChapter({
      slug: "chapter-3",
      chapterNumber: 3,
      title: 'Most Important Vocabulary From "The Hindu" Editorial',
      shortTitle: "The Hindu Editorial Vocab",
      pdfStart: 43,
      pdfEnd: 85,
      printedPageLabel: "p. 46–87",
      badge: "Dup p. 77",
      summary: "1211 editorial words with English & Hindi meanings, synonyms, antonyms, and usage examples.",
      notes: [
        {
          pdfPage: 74,
          severity: "info",
          message:
            "Source PDF contains printed p. 77 twice (PDF p. 74 and PDF p. 75, items 747–783). Both scans are preserved intact.",
        },
        {
          pdfPage: 75,
          severity: "info",
          message:
            "Duplicate scan of printed p. 77 (same items 747–783 as the previous page; slightly wider scan).",
        },
      ],
      getBookPageLabel: (p) => {
        if (p <= 74) return `p. ${p + 3}`;
        if (p === 75) return "p. 77 (dup scan)";
        return `p. ${p + 2}`;
      },
    }),
    makeChapter({
      slug: "chapter-4",
      chapterNumber: 4,
      title: "Most Commonly Used Confusing Words",
      shortTitle: "Confusing Words",
      pdfStart: 86,
      pdfEnd: 107,
      printedPageLabel: "p. 88–109",
      summary: "181 groups of homophones, paronyms, and frequently confused word pairs/sets.",
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-5",
      chapterNumber: 5,
      title: "One Word Substitution",
      shortTitle: "One Word Substitution",
      pdfStart: 108,
      pdfEnd: 136,
      printedPageLabel: "p. 110–138",
      summary: "996 one-word substitutions organized by theme (Person, Group, Study, Phobia, Mania, etc.).",
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-6",
      chapterNumber: 6,
      title: "Most Important Spelling Error Questions",
      shortTitle: "Spelling Error Questions",
      pdfStart: 137,
      pdfEnd: 150,
      printedPageLabel: "p. 139–152",
      summary: "395 spelling error practice questions followed by the complete answer key at the end.",
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-7",
      chapterNumber: 7,
      title: "Foreign Words",
      shortTitle: "Foreign Words",
      pdfStart: 151,
      pdfEnd: 161,
      printedPageLabel: "p. 153–163",
      summary: "243 foreign words & expressions with language of origin and English meaning.",
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-8",
      chapterNumber: 8,
      title: "Most Important Questions Based On Previous Years",
      shortTitle: "Previous Years Questions",
      pdfStart: 162,
      pdfEnd: 191,
      printedPageLabel: "p. 164–193",
      summary: "687 previous-year vocabulary questions with the complete answer key at the end.",
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-9",
      chapterNumber: 9,
      title: "Practice Sets 1-10",
      shortTitle: "Practice Sets 1-10",
      pdfStart: 192,
      pdfEnd: 201,
      printedPageLabel: "p. 194–203",
      summary: "Practice Sets 1 through 10, each followed directly by its answer box.",
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-10",
      chapterNumber: 10,
      title: "Practice Sets 11-20",
      shortTitle: "Practice Sets 11-20",
      indexListedRange: "Index says 11–20; includes Sets 21–22",
      pdfStart: 202,
      pdfEnd: 214,
      printedPageLabel: "p. 204–216",
      badge: "+21–22",
      summary: "Practice Sets 11 through 22 (Sets 21 & 22 are placed at the end of this chapter before Ch. 11).",
      notes: [
        {
          pdfPage: 214,
          severity: "info",
          message:
            "Note: Although the book Index titles Chapter 10 'Practice Sets 11-20', Practice Sets 21 and 22 appear here at the end of Chapter 10 (Practice Set 22 is on p. 216).",
        },
      ],
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-11",
      chapterNumber: 11,
      title: "Practice Sets 23-32",
      shortTitle: "Practice Sets 23-32",
      pdfStart: 215,
      pdfEnd: 224,
      printedPageLabel: "p. 217–226",
      summary: "Practice Sets 23 through 32, each paired with its answer key.",
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-12",
      chapterNumber: 12,
      title: "Practice Sets 33-43",
      shortTitle: "Practice Sets 33-43",
      pdfStart: 225,
      pdfEnd: 234,
      printedPageLabel: "p. 227–236",
      summary: "Practice Sets 33 through 43, each paired with its answer key.",
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-13",
      chapterNumber: 13,
      title: "Idioms and Phrases",
      shortTitle: "Idioms and Phrases",
      pdfStart: 235,
      pdfEnd: 257,
      printedPageLabel: "p. 237–259",
      summary: "Theme-based idioms (Red, Black, etc.) and alphabetical idioms & phrases.",
      notes: [
        {
          pdfPage: 257,
          severity: "warning",
          message:
            'The bottom line of idiom 180 ("Nip in the bud") ends at "Issues are easier to" and is truncated in the original source scan.',
        },
      ],
      getBookPageLabel: (p) => `p. ${p + 2}`,
    }),
    makeChapter({
      slug: "chapter-14",
      chapterNumber: 14,
      title: "Most Important Phrasal Verbs",
      shortTitle: "Most Important Phrasal Verbs",
      pdfStart: 258,
      pdfEnd: 277,
      printedPageLabel: "p. 260–280",
      badge: "Missing p. 279",
      summary: "Alphabetical 3-column table of Phrasal Verb, Definition, and Example sentence.",
      notes: [
        {
          pdfPage: 276,
          severity: "warning",
          message:
            "Printed p. 279 is missing in the original source PDF — the next page jumps directly from p. 278 ('turn around') to p. 280 ('wake up').",
        },
        {
          pdfPage: 277,
          severity: "warning",
          message:
            "This is printed p. 280. Printed p. 279 (entries between 'turn around' and 'wake up') is missing from the source PDF.",
        },
      ],
      getBookPageLabel: (p) => (p <= 276 ? `p. ${p + 2}` : `p. ${p + 3}`),
    }),
    makeChapter({
      slug: "chapter-15",
      chapterNumber: 15,
      title: "Fixed Prepositions",
      shortTitle: "Fixed Prepositions",
      pdfStart: 278,
      pdfEnd: 299,
      printedPageLabel: "p. 281–301",
      badge: "Dup p. 281",
      summary: "Alphabetical fixed prepositions from 'Abhorrence of' through 'Zeal for'.",
      notes: [
        {
          pdfPage: 278,
          severity: "info",
          message:
            "Source PDF contains printed p. 281 twice (PDF p. 278 has a slightly skewed top edge; the next page, PDF p. 279, is a cleaner re-scan of the exact same page).",
        },
        {
          pdfPage: 279,
          severity: "info",
          message:
            "Cleaner re-scan of printed p. 281 (same content as PDF p. 278).",
        },
      ],
      getBookPageLabel: (p) => {
        if (p === 278) return "p. 281 (skewed scan)";
        if (p === 279) return "p. 281 (clean scan)";
        return `p. ${p + 2}`;
      },
    }),
  ],
  auditNotes: [
    {
      chapterLabel: "Source Fidelity",
      severity: "info",
      text: "All 300 pages are served as lossless JPEG scans extracted directly from your PDF (zero OCR, zero transcription errors, exact tables, Hindi text, highlights, and answer keys preserved). The thin previous-page bleed sliver visible in the PDF wrapper is cleanly removed.",
    },
    {
      chapterLabel: "Chapter 3 · p. 77",
      severity: "info",
      text: "Printed page 77 (items 747–783) is scanned twice in the source PDF (PDF p. 74 & p. 75). Both scans are kept so nothing is lost.",
    },
    {
      chapterLabel: "Chapter 10 · Sets 21–22",
      severity: "info",
      text: "The printed Index lists Chapter 10 as 'Practice Sets 11-20' and Chapter 11 as '23-32', but Practice Sets 21 and 22 are actually present at the end of Chapter 10 (through printed p. 216).",
    },
    {
      chapterLabel: "Chapter 13 · p. 259",
      severity: "warning",
      text: 'The final entry (180. "Nip in the bud") has its last line cut off at "Issues are easier to" in the original source scan.',
    },
    {
      chapterLabel: "Chapter 14 · Missing p. 279",
      severity: "warning",
      text: "Printed page 279 is physically missing from the source PDF (jumps from p. 278 'turn around' to p. 280 'wake up'). Keep another source handy for phrasal verbs between 'turn around' and 'wake up'.",
    },
    {
      chapterLabel: "Chapter 15 · p. 281",
      severity: "info",
      text: "Printed page 281 ('Abhorrence of' – 'Addicted to') is scanned twice in the source PDF (PDF p. 278 skewed, PDF p. 279 clean).",
    },
    {
      chapterLabel: "Original Book Typos",
      severity: "info",
      text: "Because pages are shown exactly as printed, a few publisher typos from the book itself appear unchanged — e.g., on p. 7 'San' printed as 'Sun' / 'mon/monit' printed as 'mohit', and on p. 67 '403. Bolster' carries an incorrect Hindi gloss '(सिलेंडर)'.",
    },
  ],
};

export const BOOKS_BY_ID: Record<string, BookDefinition> = {
  [VOCAB_PRODIGY_BOOK.id]: VOCAB_PRODIGY_BOOK,
};

export function getBookById(bookId: string): BookDefinition | null {
  return BOOKS_BY_ID[bookId] ?? null;
}

export function getBookSectionBySlug(
  book: BookDefinition,
  slug: string
): BookChapter | null {
  if (slug === book.frontMatter.slug) return book.frontMatter;
  if (slug === book.backCover.slug) return book.backCover;
  return book.chapters.find((c) => c.slug === slug) ?? null;
}

export function getAllOrderedSections(book: BookDefinition): BookChapter[] {
  return [book.frontMatter, ...book.chapters, book.backCover];
}

export function getAdjacentSections(
  book: BookDefinition,
  slug: string
): { prev: BookChapter | null; next: BookChapter | null } {
  const ordered = getAllOrderedSections(book);
  const idx = ordered.findIndex((s) => s.slug === slug);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? ordered[idx - 1] : null,
    next: idx < ordered.length - 1 ? ordered[idx + 1] : null,
  };
}
