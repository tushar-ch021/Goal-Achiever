import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";
import type { BookContentSummary, CompiledChapterData } from "./content-types";
import { getBookDataDir, loadBookManifest } from "./page-dimensions";

interface CachedEntry<T> {
  mtimeMs?: number;
  expiresAt?: number;
  data: T;
}

const TOTAL_CHAPTERS = 15;
const NEGATIVE_CACHE_TTL_MS = 30_000;

const chapterCache = new Map<string, CachedEntry<CompiledChapterData | null>>();
const summaryCache = new Map<string, CachedEntry<BookContentSummary | null>>();
const inflightAllChapters = new Map<string, Promise<void>>();

function getChaptersDir(bookId: string): string {
  return path.join(getBookDataDir(bookId), "chapters");
}

function getChapterFilePath(bookId: string, chapterNumber: number): string {
  const fileName = `chapter-${String(chapterNumber).padStart(2, "0")}.json`;
  return path.join(getChaptersDir(bookId), fileName);
}

export async function loadCompiledSummary(
  bookId: string
): Promise<BookContentSummary | null> {
  // 1. Prefer local disk file if present.
  try {
    const filePath = path.join(getChaptersDir(bookId), "summary.json");
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      const cached = summaryCache.get(bookId);
      if (cached && cached.mtimeMs === stat.mtimeMs) {
        return cached.data;
      }
      const data = JSON.parse(
        fs.readFileSync(filePath, "utf8")
      ) as BookContentSummary;
      summaryCache.set(bookId, { mtimeMs: stat.mtimeMs, data });
      return data;
    }
  } catch {
    // Fall through to DB lookup.
  }

  // 2. Fallback to summaryJson stored inside BookManifest in MongoDB.
  const cached = summaryCache.get(bookId);
  if (cached && cached.mtimeMs === undefined) {
    if (cached.expiresAt === undefined || cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  try {
    const manifest = await loadBookManifest(bookId);
    if (!manifest?.summaryJson) {
      summaryCache.set(bookId, {
        data: null,
        expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS,
      });
      return null;
    }
    const data = JSON.parse(manifest.summaryJson) as BookContentSummary;
    summaryCache.set(bookId, { data });
    return data;
  } catch (err) {
    console.error(`Failed to load BookContentSummary for ${bookId}:`, err);
    return null;
  }
}

function readChapterFromDisk(
  bookId: string,
  chapterNumber: number
): CompiledChapterData | null {
  const cacheKey = `${bookId}:ch${chapterNumber}`;
  try {
    const filePath = getChapterFilePath(bookId, chapterNumber);
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    const cached = chapterCache.get(cacheKey);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.data;
    }
    const data = JSON.parse(
      fs.readFileSync(filePath, "utf8")
    ) as CompiledChapterData;
    chapterCache.set(cacheKey, { mtimeMs: stat.mtimeMs, data });
    return data;
  } catch {
    return null;
  }
}

export async function loadCompiledChapter(
  bookId: string,
  chapterNumber: number
): Promise<CompiledChapterData | null> {
  if (
    !Number.isInteger(chapterNumber) ||
    chapterNumber < 1 ||
    chapterNumber > TOTAL_CHAPTERS
  ) {
    return null;
  }

  // 1. Prefer local disk file if present.
  const diskData = readChapterFromDisk(bookId, chapterNumber);
  if (diskData) return diskData;

  // 2. Fallback to MongoDB (cached in memory for fast subsequent reads).
  const cacheKey = `${bookId}:ch${chapterNumber}`;
  const cached = chapterCache.get(cacheKey);
  if (cached && cached.mtimeMs === undefined) {
    if (cached.expiresAt === undefined || cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  try {
    const row = await prisma.bookChapter.findUnique({
      where: {
        bookId_chapterNumber: { bookId, chapterNumber },
      },
      select: { contentJson: true },
    });
    if (!row) {
      chapterCache.set(cacheKey, {
        data: null,
        expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS,
      });
      return null;
    }
    const data = JSON.parse(row.contentJson) as CompiledChapterData;
    chapterCache.set(cacheKey, { data });
    return data;
  } catch (err) {
    console.error(
      `Failed to load BookChapter ${bookId}#${chapterNumber}:`,
      err
    );
    return null;
  }
}

async function ensureAllChaptersLoaded(
  bookId: string
): Promise<(CompiledChapterData | null)[]> {
  const collect = () => {
    const results: (CompiledChapterData | null)[] = new Array(
      TOTAL_CHAPTERS
    ).fill(null);
    const missingNums: number[] = [];
    const now = Date.now();

    for (let chNum = 1; chNum <= TOTAL_CHAPTERS; chNum++) {
      const disk = readChapterFromDisk(bookId, chNum);
      if (disk) {
        results[chNum - 1] = disk;
        continue;
      }
      const cached = chapterCache.get(`${bookId}:ch${chNum}`);
      if (
        cached &&
        cached.mtimeMs === undefined &&
        (cached.expiresAt === undefined || cached.expiresAt > now)
      ) {
        results[chNum - 1] = cached.data;
        continue;
      }
      missingNums.push(chNum);
    }
    return { results, missingNums };
  };

  let state = collect();
  if (state.missingNums.length === 0) return state.results;

  const existing = inflightAllChapters.get(bookId);
  if (existing) {
    await existing;
    state = collect();
    if (state.missingNums.length === 0) return state.results;
  }

  const toFetch = state.missingNums;
  const loader = (async () => {
    try {
      const rows = await prisma.bookChapter.findMany({
        where: { bookId, chapterNumber: { in: toFetch } },
        select: { chapterNumber: true, contentJson: true },
      });
      const found = new Set<number>();
      for (const row of rows) {
        found.add(row.chapterNumber);
        const data = JSON.parse(row.contentJson) as CompiledChapterData;
        chapterCache.set(`${bookId}:ch${row.chapterNumber}`, { data });
      }
      const expiresAt = Date.now() + NEGATIVE_CACHE_TTL_MS;
      for (const chNum of toFetch) {
        if (!found.has(chNum)) {
          chapterCache.set(`${bookId}:ch${chNum}`, {
            data: null,
            expiresAt,
          });
        }
      }
    } catch (err) {
      console.error(`Failed to batch-load BookChapters for ${bookId}:`, err);
    } finally {
      inflightAllChapters.delete(bookId);
    }
  })();

  inflightAllChapters.set(bookId, loader);
  await loader;
  return collect().results;
}

export interface BookSearchResult {
  chapterNumber: number;
  chapterSlug: string;
  chapterTitle: string;
  heading: string;
  snippet: string;
  pdfPage: number;
}

export async function searchEntireBook(
  bookId: string,
  rawQuery: string,
  limit = 60
): Promise<BookSearchResult[]> {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return [];

  const chapters = await ensureAllChaptersLoaded(bookId);
  const results: BookSearchResult[] = [];
  for (let i = 0; i < chapters.length && results.length < limit; i++) {
    const ch = chapters[i];
    if (!ch) continue;

    const push = (heading: string, snippet: string, pdfPage: number) => {
      if (results.length >= limit) return;
      results.push({
        chapterNumber: ch.chapterNumber,
        chapterSlug: ch.slug,
        chapterTitle: ch.title,
        heading,
        snippet,
        pdfPage,
      });
    };

    switch (ch.kind) {
      case "root-list":
        for (const it of ch.items) {
          if (
            it.root.toLowerCase().includes(q) ||
            it.meaning.toLowerCase().includes(q)
          ) {
            push(`#${it.num} · ${it.root}`, it.meaning, it.pdfPage);
          }
          if (results.length >= limit) break;
        }
        break;
      case "root-groups":
        for (const grp of ch.groups) {
          const grpMatch = grp.rootHeading.toLowerCase().includes(q);
          for (const w of grp.words) {
            const wMatch = w.wordHeading.toLowerCase().includes(q);
            const synHit = w.synonyms.filter((s) =>
              s.text.toLowerCase().includes(q)
            );
            const antHit = w.antonyms.filter((a) =>
              a.text.toLowerCase().includes(q)
            );
            if (grpMatch || wMatch || synHit.length > 0 || antHit.length > 0) {
              const parts: string[] = [];
              if (synHit.length)
                parts.push(`Syn: ${synHit.map((s) => s.text).join(", ")}`);
              if (antHit.length)
                parts.push(`Ant: ${antHit.map((a) => a.text).join(", ")}`);
              push(
                `${grp.rootHeading} → ${w.wordHeading}`,
                parts.join(" · ") ||
                  `${w.synonyms.length} syn, ${w.antonyms.length} ant`,
                w.pdfPage
              );
            }
            if (results.length >= limit) break;
          }
          if (results.length >= limit) break;
        }
        break;
      case "editorial-vocab":
        for (const e of ch.entries) {
          const blob =
            `${e.word} ${e.meaningHi ?? ""} ${e.meaningEn ?? ""} ${e.synonyms ?? ""} ${e.antonyms ?? ""} ${e.example ?? ""}`.toLowerCase();
          if (blob.includes(q)) {
            push(
              `#${e.num} · ${e.word}`,
              [e.meaningHi, e.meaningEn || e.synonyms]
                .filter(Boolean)
                .join(" — "),
              e.pdfPage
            );
          }
          if (results.length >= limit) break;
        }
        break;
      case "confusing-words":
        for (const grp of ch.groups) {
          const text = grp.paragraphs.join(" ");
          if (
            grp.title.toLowerCase().includes(q) ||
            text.toLowerCase().includes(q)
          ) {
            push(`#${grp.num} · ${grp.title}`, text.slice(0, 220), grp.pdfPage);
          }
          if (results.length >= limit) break;
        }
        break;
      case "ows-groups":
        for (const cat of ch.categories) {
          for (const it of cat.items) {
            if (
              it.word.toLowerCase().includes(q) ||
              it.phrase.toLowerCase().includes(q)
            ) {
              push(
                `#${it.num} · ${it.word}`,
                `${it.phrase} (${cat.category})`,
                it.pdfPage
              );
            }
            if (results.length >= limit) break;
          }
          if (results.length >= limit) break;
        }
        break;
      case "question-pages":
        for (const b of ch.blocks) {
          if (b.type === "question") {
            const opts = b.options
              .map((o) => `${o.label}) ${o.text}`)
              .join("  ");
            if (
              b.prompt.toLowerCase().includes(q) ||
              opts.toLowerCase().includes(q)
            ) {
              push(
                `Q.${b.num}`,
                `${b.prompt ? b.prompt + " — " : ""}${opts}`,
                b.pdfPage
              );
            }
          }
          if (results.length >= limit) break;
        }
        break;
      case "foreign-words":
        for (const r of ch.rows) {
          if (
            r.word.toLowerCase().includes(q) ||
            r.source.toLowerCase().includes(q) ||
            r.meaning.toLowerCase().includes(q)
          ) {
            push(`#${r.num} · ${r.word} (${r.source})`, r.meaning, r.pdfPage);
          }
          if (results.length >= limit) break;
        }
        break;
      case "idioms":
        for (const grp of ch.groups) {
          for (const it of grp.items) {
            if (
              it.idiom.toLowerCase().includes(q) ||
              it.meaning.toLowerCase().includes(q) ||
              (it.example ?? "").toLowerCase().includes(q)
            ) {
              push(`#${it.num} · ${it.idiom}`, it.meaning, it.pdfPage);
            }
            if (results.length >= limit) break;
          }
          if (results.length >= limit) break;
        }
        break;
      case "phrasal-verbs":
        for (const grp of ch.groups) {
          for (const r of grp.rows) {
            if (
              r.verb.toLowerCase().includes(q) ||
              r.definition.toLowerCase().includes(q) ||
              r.example.toLowerCase().includes(q)
            ) {
              push(r.verb, `${r.definition} — ${r.example}`, r.pdfPage);
            }
            if (results.length >= limit) break;
          }
          if (results.length >= limit) break;
        }
        break;
      case "fixed-prepositions":
        for (const r of ch.rows) {
          if (
            r.phrase.toLowerCase().includes(q) ||
            r.meaning.toLowerCase().includes(q) ||
            r.example.toLowerCase().includes(q)
          ) {
            push(
              r.phrase,
              `${r.meaning}${r.example ? " — " + r.example : ""}`,
              r.pdfPage
            );
          }
          if (results.length >= limit) break;
        }
        break;
    }
  }

  return results;
}
