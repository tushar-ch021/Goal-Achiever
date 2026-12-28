#!/usr/bin/env node
/**
 * Resumable, high-accuracy page-by-page structured transcription script
 * for "Vocab Prodigy by Nimisha Bansal".
 *
 * Reads lossless JPEG scans from data/books/vocab-prodigy/page-XXX.jpg
 * and writes structured per-page JSON to data/books/vocab-prodigy/pages-text/page-XXX.json.
 *
 * Uses exact book-faithful schemas per chapter (zero MCQ conversion; preserves
 * headings, Directions, Examples, Hindi glosses, Answer Keys, and exact wording).
 *
 * Skips the 2 verified duplicate scans (page-075 dup of p.77, page-278 skewed dup of p.281).
 *
 * Usage:
 *   node scripts/transcribe-book.mjs --chapters=1
 *   node scripts/transcribe-book.mjs --chapters=1-15 --concurrency=4
 *   node scripts/transcribe-book.mjs --pages=4,5,6 --force
 */

import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";

// Load .env manually (no dotenv dep required)
if (fs.existsSync(".env")) {
  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim().replace(/^"(.*)"$/, "$1");
    if (/^[A-Z_]+$/.test(k) && !process.env[k]) process.env[k] = v;
  }
}

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error("Missing GEMINI_API_KEY in .env");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: API_KEY });
const BOOK_DIR = path.join(process.cwd(), "data", "books", "vocab-prodigy");
const OUT_DIR = path.join(BOOK_DIR, "pages-text");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Verified duplicate scans to skip (we keep the cleaner scan: p.74 for book p.77, p.279 for book p.281)
const SKIP_DUP_PAGES = new Set([75, 278]);

// Chapter definitions matching src/lib/books/vocab-prodigy.ts
const CHAPTERS = [
  { num: 1, start: 4, end: 6, schema: "root-list" },
  { num: 2, start: 7, end: 42, schema: "root-groups" },
  { num: 3, start: 43, end: 85, schema: "editorial-vocab" },
  { num: 4, start: 86, end: 107, schema: "confusing-words" },
  { num: 5, start: 108, end: 136, schema: "ows-groups" },
  { num: 6, start: 137, end: 150, schema: "question-pages" },
  { num: 7, start: 151, end: 161, schema: "foreign-words" },
  { num: 8, start: 162, end: 191, schema: "question-pages" },
  { num: 9, start: 192, end: 201, schema: "question-pages" },
  { num: 10, start: 202, end: 214, schema: "question-pages" },
  { num: 11, start: 215, end: 224, schema: "question-pages" },
  { num: 12, start: 225, end: 234, schema: "question-pages" },
  { num: 13, start: 235, end: 257, schema: "idioms" },
  { num: 14, start: 258, end: 277, schema: "phrasal-verbs" },
  { num: 15, start: 279, end: 299, schema: "fixed-prepositions" },
];

const BASE_RULES = `
CRITICAL ACCURACY RULES:
- Read ALL columns left-to-right, top-to-bottom. Do NOT skip a single entry, row, option, footnote, heading, or continuation line from the previous page.
- Ignore running headers/footers like "Web : www.nimishabansal.com", "Whatsapp 9953592800", "DOWNLOAD APP :- NIMISHA BANSAL", "Youtube@nimishabansal", "JOIN TELEGRAM", "JOIN FACEBOOK", and the standalone printed page number at the bottom.
- Transcribe EXACTLY as printed in the book — preserve Hindi Devanagari text faithfully, preserve exact English spelling (CRITICAL for spelling error questions & book accuracy), and do NOT invent or complete cut-off words.
- If a word or line is faint, shadowed, or partially cut off, read it very carefully; if genuinely unreadable, mark it with "[unclear]" rather than guessing.
- Return ONLY valid JSON matching the exact schema requested. No markdown fences, no commentary.
`;

function getPrompt(schema) {
  switch (schema) {
    case "root-list":
      return `This page is from Chapter 1 "List of 220 Root Words" (4-column numbered list).
${BASE_RULES}
Return JSON object:
{
  "schema": "root-list",
  "printedPage": number | null,
  "items": [{ "num": "string", "root": "string", "meaning": "string" }]
}`;

    case "root-groups":
      return `This page is from Chapter 2 "Most Important 3000 Words" (4-column layout with dark root-family banner headers like "01 AC, ACR = Sharp, Sour, Bitter", bold word headings like "01. ACUTE", subheadings "SYNONYMS" / "ANTONYMS", and numbered words like "01. Severe").
${BASE_RULES}
Emit EVERY element in exact top-to-bottom, left-to-right reading order as flat typed blocks so page-break continuations are never lost!
Return JSON object:
{
  "schema": "root-groups",
  "printedPage": number | null,
  "blocks": [
    // Allowed block types:
    // { "type": "root", "label": "01 AC, ACR = Sharp, Sour, Bitter" }
    // { "type": "word", "label": "01. ACUTE" }
    // { "type": "sub", "label": "SYNONYMS" | "ANTONYMS" }
    // { "type": "item", "num": "01", "text": "Severe" }
  ]
}`;

    case "editorial-vocab":
      return `This page is from Chapter 3 "Most Important Vocabulary From 'The Hindu' Editorial".
Note: Earlier pages list entries with Synonyms / Antonyms / Example (and sometimes Meaning). Later pages list entries like "614. Retrospective: (पूर्वप्रभावी): looking back on or dealing with past events or situations."
Preserve ALL text verbatim including Hindi Devanagari glosses! If an entry starts mid-definition at the top of the page (continued from the previous page), use type "continuation".
${BASE_RULES}
Return JSON object:
{
  "schema": "editorial-vocab",
  "printedPage": number | null,
  "blocks": [
    // { "type": "entry", "num": "01", "word": "Fiscal", "meaningHi": "string|null", "meaningEn": "string|null", "synonyms": "string|null", "antonyms": "string|null", "example": "string|null" }
    // { "type": "continuation", "text": "string (any leftover text at very top of page before the first numbered entry)" }
  ]
}`;

    case "confusing-words":
      return `This page is from Chapter 4 "Most Commonly Used Confusing Words" (2-column layout with numbered headings like "1. Among/Amongst" followed by explanation paragraphs).
If the top of a column continues a paragraph from the previous page before the first numbered heading, emit it as type "text" first!
${BASE_RULES}
Return JSON object:
{
  "schema": "confusing-words",
  "printedPage": number | null,
  "blocks": [
    // { "type": "heading", "num": "1", "title": "Among/Amongst" }
    // { "type": "text", "text": "exact paragraph text" }
  ]
}`;

    case "ows-groups":
      return `This page is from Chapter 5 "One Word Substitution" (2-column layout with dark category headers like "Person/ People/ Individual Character" and numbered items "01. One who is not sure about God's existence - Agnostic").
${BASE_RULES}
Return JSON object:
{
  "schema": "ows-groups",
  "printedPage": number | null,
  "blocks": [
    // { "type": "category", "title": "string" }
    // { "type": "item", "num": "01", "phrase": "string", "word": "string" }
    // { "type": "text", "text": "any note or unsplit line" }
  ]
}`;

    case "question-pages":
      return `This page is from a question/practice/answer-key chapter (Chapters 6, 8, 9, 10, 11, or 12).
Preserve EVERY heading (e.g., "Practice set - 1", "Answers", "Answer Key", "Q.(1-143)..."), Direction box, Example + Ans, numbered Question with ALL options EXACTLY AS SPELLED (especially spelling questions — NEVER auto-correct misspelled options!), and Answer Key grid!
Keep exact reading order left-to-right column by column. If a question is continued at the top from the previous page, emit it cleanly with type "text" or as a question block.
${BASE_RULES}
Return JSON object:
{
  "schema": "question-pages",
  "printedPage": number | null,
  "blocks": [
    // { "type": "heading", "text": "Practice set - 1" }
    // { "type": "direction", "text": "exact direction text" }
    // { "type": "example", "text": "exact example and Ans text" }
    // { "type": "question", "num": "1", "prompt": "exact prompt (empty string if spelling-only options)", "options": [{ "label": "a", "text": "exact spelling" }] }
    // { "type": "answers", "title": "Answers", "items": [{ "num": "1", "answer": "c" }] }
    // { "type": "text", "text": "any other line or explanation" }
  ]
}`;

    case "foreign-words":
      return `This page is from Chapter 7 "Foreign Words" (3-column table: Foreign words | Source | Meaning).
${BASE_RULES}
Return JSON object:
{
  "schema": "foreign-words",
  "printedPage": number | null,
  "rows": [{ "num": "1", "word": "ad Valorem", "source": "Latin", "meaning": "exact meaning" }]
}`;

    case "idioms":
      return `This page is from Chapter 13 "Idioms and Phrases" (2-column layout with section/theme headers like "RED IDIOMS", numbered idioms with meanings in parentheses, and "Ex:-" example lines).
Preserve exact continuation lines at top of page if an example wraps across pages!
${BASE_RULES}
Return JSON object:
{
  "schema": "idioms",
  "printedPage": number | null,
  "blocks": [
    // { "type": "heading", "text": "RED IDIOMS" }
    // { "type": "item", "num": "1", "idiom": "string", "meaning": "string", "example": "string|null" }
    // { "type": "continuation", "text": "string" }
  ]
}`;

    case "phrasal-verbs":
      return `This page is from Chapter 14 "Most Important Phrasal Verbs" (3-column table: Phrasal Verb | Definition | Example, with alphabetical letter divider rows like "Q").
${BASE_RULES}
Return JSON object:
{
  "schema": "phrasal-verbs",
  "printedPage": number | null,
  "blocks": [
    // { "type": "letter", "letter": "Q" }
    // { "type": "row", "verb": "quiet down", "definition": "be quiet, or cause to be quiet", "example": "exact example" }
  ]
}`;

    case "fixed-prepositions":
      return `This page is from Chapter 15 "Fixed Prepositions" (2-column table: left cell has "Phrase (meaning)", right cell has "Example sentence").
Separate the phrase and its parenthetical meaning accurately when clear; if there is no space between words due to tight printing (e.g. "Acquitof"), keep spaces readable naturally ONLY if obviously word boundaries, otherwise preserve exact wording.
${BASE_RULES}
Return JSON object:
{
  "schema": "fixed-prepositions",
  "printedPage": number | null,
  "rows": [{ "phrase": "Abhorrence of", "meaning": "A strong feeling of hatred with a strong feeling of loathing", "example": "As a pacifist, I have a strong abhorrence of violence." }]
}`;

    default:
      throw new Error(`Unknown schema: ${schema}`);
  }
}

const MODELS_ORDER = [
  "gemini-3.1-flash-lite-preview",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
];

// Track exhausted daily quotas per model
const exhaustedModels = new Set();
const noThinkingModels = new Set();

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function getChapterForPage(pdfPage) {
  return CHAPTERS.find((c) => pdfPage >= c.start && pdfPage <= c.end) || null;
}

async function callGeminiWithRetry(pdfPage, schema) {
  const imgPath = path.join(BOOK_DIR, `page-${String(pdfPage).padStart(3, "0")}.jpg`);
  const imgBase64 = fs.readFileSync(imgPath).toString("base64");
  const prompt = getPrompt(schema);

  let lastErr = null;
  for (let attempt = 1; attempt <= 6; attempt++) {
    const availableModels = MODELS_ORDER.filter((m) => !exhaustedModels.has(m));
    if (availableModels.length === 0) {
      throw new Error("All Gemini models exhausted quota for today.");
    }
    const model = availableModels[0];

    try {
      const config = {
        responseMimeType: "application/json",
        temperature: 0,
        maxOutputTokens: 16384,
      };
      if (!noThinkingModels.has(model)) {
        if (model.startsWith("gemini-2.5-flash")) {
          config.thinkingConfig = { thinkingBudget: 0 };
        }
      }

      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), 35000);
      let res;
      try {
        res = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType: "image/jpeg", data: imgBase64 } },
                { text: prompt },
              ],
            },
          ],
          config: { ...config, abortSignal: controller.signal },
        });
      } finally {
        clearTimeout(timeoutHandle);
      }

      const finishReason = res.candidates?.[0]?.finishReason || "UNKNOWN";
      const text = (res.text || "").trim();
      if (!text) {
        throw new Error(`Empty response (finishReason=${finishReason})`);
      }

      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (jsonErr) {
        // Attempt basic strip of stray code fences
        const cleaned = text.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
        parsed = JSON.parse(cleaned);
      }

      if (finishReason === "MAX_TOKENS") {
        throw new Error(`Truncated output (MAX_TOKENS) on page ${pdfPage}`);
      }

      return {
        pdfPage,
        chapterNumber: getChapterForPage(pdfPage)?.num ?? null,
        model,
        finishReason,
        usage: res.usageMetadata || null,
        extractedAt: new Date().toISOString(),
        data: parsed,
      };
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || err);
      const status = err?.status;
      if (/PerDay|GenerateRequestsPerDay/i.test(msg)) {
        console.warn(`  [p.${pdfPage}] Model ${model} hit daily quota — switching model`);
        exhaustedModels.add(model);
        continue;
      }
      if (status === 400 && /thinking/i.test(msg)) {
        console.warn(`  [p.${pdfPage}] ${model} rejected thinkingConfig, retrying without`);
        noThinkingModels.add(model);
        continue;
      }
      if (status === 429 || status === 503 || status === 500 || /UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded/i.test(msg)) {
        const retryMatch = msg.match(/retry in\s+([\d.]+)s/i);
        const suggestedMs = retryMatch ? Math.ceil(Number(retryMatch[1]) * 1000) + 1000 : 0;
        const waitMs = Math.min(45000, Math.max(suggestedMs, 3500 * attempt + Math.floor(Math.random() * 1500)));
        console.warn(`  [p.${pdfPage}] ${model} transient (${status || msg.slice(0, 60)}), retry ${attempt}/6 in ${waitMs}ms`);
        await sleep(waitMs);
        continue;
      }
      if (attempt < 3) {
        console.warn(`  [p.${pdfPage}] ${model} parse/error (${msg.slice(0, 100)}), retry ${attempt}`);
        await sleep(1500);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function parseArgs() {
  const args = process.argv.slice(2);
  let chaptersArg = null;
  let pagesArg = null;
  let concurrency = 3;
  let force = false;
  let delayMs = 200;
  let preferModel = null;

  for (const a of args) {
    if (a.startsWith("--chapters=")) chaptersArg = a.slice(11);
    else if (a.startsWith("--pages=")) pagesArg = a.slice(8);
    else if (a.startsWith("--concurrency=")) concurrency = Math.max(1, Math.min(8, Number(a.slice(14)) || 3));
    else if (a.startsWith("--delay=")) delayMs = Math.max(0, Number(a.slice(8)) || 0);
    else if (a.startsWith("--model=")) preferModel = a.slice(8).trim();
    else if (a === "--force") force = true;
  }

  if (preferModel) {
    const idx = MODELS_ORDER.indexOf(preferModel);
    if (idx !== -1) MODELS_ORDER.splice(idx, 1);
    MODELS_ORDER.unshift(preferModel);
  }

  const pageSet = new Set();
  if (pagesArg) {
    for (const part of pagesArg.split(",")) {
      const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
      if (!m) continue;
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : a;
      for (let p = a; p <= b; p++) pageSet.add(p);
    }
  } else if (chaptersArg) {
    const chSet = new Set();
    for (const part of chaptersArg.split(",")) {
      const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
      if (!m) continue;
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : a;
      for (let c = a; c <= b; c++) chSet.add(c);
    }
    for (const ch of CHAPTERS) {
      if (chSet.has(ch.num)) {
        for (let p = ch.start; p <= ch.end; p++) pageSet.add(p);
      }
    }
  } else {
    for (const ch of CHAPTERS) {
      for (let p = ch.start; p <= ch.end; p++) pageSet.add(p);
    }
  }

  const pages = [...pageSet].filter((p) => !SKIP_DUP_PAGES.has(p)).sort((a, b) => a - b);
  return { pages, concurrency, force, delayMs };
}

async function main() {
  const { pages, concurrency, force, delayMs } = parseArgs();
  const todo = pages.filter((p) => {
    if (force) return true;
    const outPath = path.join(OUT_DIR, `page-${String(p).padStart(3, "0")}.json`);
    return !fs.existsSync(outPath);
  });

  console.log(`Target pages: ${pages.length} | Already done: ${pages.length - todo.length} | To transcribe: ${todo.length} | Concurrency: ${concurrency}`);
  if (todo.length === 0) return;

  let nextIdx = 0;
  let ok = 0;
  let failed = [];
  const tStart = Date.now();

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= todo.length) return;
      const pdfPage = todo[idx];
      const ch = getChapterForPage(pdfPage);
      if (!ch) continue;
      const t0 = Date.now();
      try {
        const result = await callGeminiWithRetry(pdfPage, ch.schema);
        const outPath = path.join(OUT_DIR, `page-${String(pdfPage).padStart(3, "0")}.json`);
        fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
        ok++;
        const count =
          result.data?.items?.length ??
          result.data?.rows?.length ??
          result.data?.blocks?.length ??
          0;
        console.log(
          `[${ok + failed.length}/${todo.length}] Ch${String(ch.num).padStart(2, "0")} p.${String(pdfPage).padStart(3, "0")} (${result.model}) -> ${count} items in ${((Date.now() - t0) / 1000).toFixed(1)}s`
        );
      } catch (err) {
        failed.push({ pdfPage, error: String(err?.message || err).slice(0, 140) });
        console.error(`[FAIL] p.${pdfPage}: ${String(err?.message || err).slice(0, 140)}`);
        if (/All Gemini models exhausted/i.test(String(err))) return;
      }
      if (delayMs > 0) await sleep(delayMs);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log(
    `\nDONE in ${((Date.now() - tStart) / 1000).toFixed(1)}s | OK: ${ok} | Failed: ${failed.length}`
  );
  if (failed.length > 0) {
    console.log("Failed pages:", JSON.stringify(failed, null, 2));
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
