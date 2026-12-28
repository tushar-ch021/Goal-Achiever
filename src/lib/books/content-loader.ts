import fs from "node:fs";
import path from "node:path";
import type { BookContentSummary, CompiledChapterData } from "./content-types";
import { getBookDataDir } from "./page-dimensions";

interface CachedEntry<T> {
  mtimeMs: number;
  data: T;
}

const chapterCache = new Map<string, CachedEntry<CompiledChapterData>>();
const summaryCache = new Map<string, CachedEntry<BookContentSummary>>();

function getChaptersDir(bookId: string): string {
  return path.join(getBookDataDir(bookId), "chapters");
}

export function loadCompiledSummary(bookId: string): BookContentSummary | null {
  try {
    const filePath = path.join(getChaptersDir(bookId), "summary.json");
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    const cached = summaryCache.get(bookId);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.data;
    }
    const data = JSON.parse(fs.readFileSync(filePath, "utf8")) as BookContentSummary;
    summaryCache.set(bookId, { mtimeMs: stat.mtimeMs, data });
    return data;
  } catch {
    return null;
  }
}

export function loadCompiledChapter(
  bookId: string,
  chapterNumber: number
): CompiledChapterData | null {
  if (!Number.isInteger(chapterNumber) || chapterNumber < 1 || chapterNumber > 15) {
    return null;
  }
  const cacheKey = `${bookId}:ch${chapterNumber}`;
  try {
    const fileName = `chapter-${String(chapterNumber).padStart(2, "0")}.json`;
    const filePath = path.join(getChaptersDir(bookId), fileName);
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    const cached = chapterCache.get(cacheKey);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.data;
    }
    const data = JSON.parse(fs.readFileSync(filePath, "utf8")) as CompiledChapterData;
    chapterCache.set(cacheKey, { mtimeMs: stat.mtimeMs, data });
    return data;
  } catch {
    return null;
  }
}

export interface BookSearchResult {
  chapterNumber: number;
  chapterSlug: string;
  chapterTitle: string;
  heading: string;
  snippet: string;
  pdfPage: number;
}

export function searchEntireBook(
  bookId: string,
  rawQuery: string,
  limit = 60
): BookSearchResult[] {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return [];

  const results: BookSearchResult[] = [];
  for (let chNum = 1; chNum <= 15 && results.length < limit; chNum++) {
    const ch = loadCompiledChapter(bookId, chNum);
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
            const synHit = w.synonyms.filter((s) => s.text.toLowerCase().includes(q));
            const antHit = w.antonyms.filter((a) => a.text.toLowerCase().includes(q));
            if (grpMatch || wMatch || synHit.length > 0 || antHit.length > 0) {
              const parts: string[] = [];
              if (synHit.length) parts.push(`Syn: ${synHit.map((s) => s.text).join(", ")}`);
              if (antHit.length) parts.push(`Ant: ${antHit.map((a) => a.text).join(", ")}`);
              push(
                `${grp.rootHeading} → ${w.wordHeading}`,
                parts.join(" · ") || `${w.synonyms.length} syn, ${w.antonyms.length} ant`,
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
          const blob = `${e.word} ${e.meaningHi ?? ""} ${e.meaningEn ?? ""} ${e.synonyms ?? ""} ${e.antonyms ?? ""} ${e.example ?? ""}`.toLowerCase();
          if (blob.includes(q)) {
            push(
              `#${e.num} · ${e.word}`,
              [e.meaningHi, e.meaningEn || e.synonyms].filter(Boolean).join(" — "),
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
              push(`#${it.num} · ${it.word}`, `${it.phrase} (${cat.category})`, it.pdfPage);
            }
            if (results.length >= limit) break;
          }
          if (results.length >= limit) break;
        }
        break;
      case "question-pages":
        for (const b of ch.blocks) {
          if (b.type === "question") {
            const opts = b.options.map((o) => `${o.label}) ${o.text}`).join("  ");
            if (
              b.prompt.toLowerCase().includes(q) ||
              opts.toLowerCase().includes(q)
            ) {
              push(`Q.${b.num}`, `${b.prompt ? b.prompt + " — " : ""}${opts}`, b.pdfPage);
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
            push(r.phrase, `${r.meaning}${r.example ? " — " + r.example : ""}`, r.pdfPage);
          }
          if (results.length >= limit) break;
        }
        break;
    }
  }

  return results;
}
