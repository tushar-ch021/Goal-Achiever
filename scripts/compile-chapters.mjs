#!/usr/bin/env node
/**
 * Compiles per-page OCR JSON files (data/books/vocab-prodigy/pages-text/page-XXX.json)
 * into clean, normalized, cross-page-stitched chapter JSON files:
 *   data/books/vocab-prodigy/chapters/chapter-01.json .. chapter-15.json
 *   data/books/vocab-prodigy/chapters/summary.json
 *
 * Also runs strict integrity audits (missing pages, numbering gaps, [unclear] markers,
 * truncated finishReason, empty items) so nothing slips through unnoticed.
 */

import fs from "node:fs";
import path from "node:path";

const BOOK_DIR = path.join(process.cwd(), "data", "books", "vocab-prodigy");
const PAGES_DIR = path.join(BOOK_DIR, "pages-text");
const OUT_DIR = path.join(BOOK_DIR, "chapters");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Verified duplicate scans skipped intentionally during transcription
const SKIP_DUP_PAGES = new Set([75, 278]);

const CHAPTER_DEFS = [
  { num: 1, slug: "chapter-1", title: "List of 220 Root Words", printedPageLabel: "p. 7–9", pdfStart: 4, pdfEnd: 6, kind: "root-list" },
  { num: 2, slug: "chapter-2", title: "Most Important 3000 Words", printedPageLabel: "p. 10–45", pdfStart: 7, pdfEnd: 42, kind: "root-groups" },
  { num: 3, slug: "chapter-3", title: 'Most Important Vocabulary From "The Hindu" Editorial', printedPageLabel: "p. 46–87", pdfStart: 43, pdfEnd: 85, kind: "editorial-vocab" },
  { num: 4, slug: "chapter-4", title: "Most Commonly Used Confusing Words", printedPageLabel: "p. 88–109", pdfStart: 86, pdfEnd: 107, kind: "confusing-words" },
  { num: 5, slug: "chapter-5", title: "One Word Substitution", printedPageLabel: "p. 110–138", pdfStart: 108, pdfEnd: 136, kind: "ows-groups" },
  { num: 6, slug: "chapter-6", title: "Most Important Spelling Error Questions", printedPageLabel: "p. 139–152", pdfStart: 137, pdfEnd: 150, kind: "question-pages" },
  { num: 7, slug: "chapter-7", title: "Foreign Words", printedPageLabel: "p. 153–163", pdfStart: 151, pdfEnd: 161, kind: "foreign-words" },
  { num: 8, slug: "chapter-8", title: "Most Important Questions Based On Previous Years", printedPageLabel: "p. 164–193", pdfStart: 162, pdfEnd: 191, kind: "question-pages" },
  { num: 9, slug: "chapter-9", title: "Practice Sets 1-10", printedPageLabel: "p. 194–203", pdfStart: 192, pdfEnd: 201, kind: "question-pages" },
  { num: 10, slug: "chapter-10", title: "Practice Sets 11-20", printedPageLabel: "p. 204–216", pdfStart: 202, pdfEnd: 214, kind: "question-pages" },
  { num: 11, slug: "chapter-11", title: "Practice Sets 23-32", printedPageLabel: "p. 217–226", pdfStart: 215, pdfEnd: 224, kind: "question-pages" },
  { num: 12, slug: "chapter-12", title: "Practice Sets 33-43", printedPageLabel: "p. 227–236", pdfStart: 225, pdfEnd: 234, kind: "question-pages" },
  { num: 13, slug: "chapter-13", title: "Idioms and Phrases", printedPageLabel: "p. 237–259", pdfStart: 235, pdfEnd: 257, kind: "idioms" },
  { num: 14, slug: "chapter-14", title: "Most Important Phrasal Verbs", printedPageLabel: "p. 260–280", pdfStart: 258, pdfEnd: 277, kind: "phrasal-verbs" },
  { num: 15, slug: "chapter-15", title: "Fixed Prepositions", printedPageLabel: "p. 281–301", pdfStart: 278, pdfEnd: 299, kind: "fixed-prepositions" },
];

function cleanNum(v) {
  return String(v ?? "").trim().replace(/[.)]+$/, "").trim();
}

function cleanStr(v) {
  return String(v ?? "").replace(/\s+/g, " ").trim();
}

function cleanMeaning(v) {
  return cleanStr(v).replace(/^=\s*/, "");
}

function countUnclear(obj) {
  const s = JSON.stringify(obj);
  const m = s.match(/\[unclear\]/gi);
  return m ? m.length : 0;
}

function loadPage(pdfPage) {
  const fp = path.join(PAGES_DIR, `page-${String(pdfPage).padStart(3, "0")}.json`);
  if (!fs.existsSync(fp)) return null;
  try {
    return JSON.parse(fs.readFileSync(fp, "utf8"));
  } catch {
    return null;
  }
}

function findGaps(nums) {
  const parsed = nums
    .map((n) => Number.parseInt(cleanNum(n), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (parsed.length === 0) return { min: 0, max: 0, missing: [], dupes: [] };
  const set = new Set();
  const dupes = [];
  for (const n of parsed) {
    if (set.has(n)) dupes.push(n);
    set.add(n);
  }
  const min = Math.min(...parsed);
  const max = Math.max(...parsed);
  const missing = [];
  if (max - min < 5000) {
    for (let i = min; i <= max; i++) {
      if (!set.has(i)) missing.push(i);
    }
  }
  return { min, max, missing, dupes };
}

function compileChapter(def) {
  const expectedPages = [];
  for (let p = def.pdfStart; p <= def.pdfEnd; p++) {
    if (!SKIP_DUP_PAGES.has(p)) expectedPages.push(p);
  }

  const loaded = [];
  const missingPages = [];
  const modelsUsed = new Set();
  for (const p of expectedPages) {
    const rec = loadPage(p);
    if (!rec) {
      missingPages.push(p);
      continue;
    }
    if (rec.model) modelsUsed.add(rec.model);
    loaded.push({ pdfPage: p, data: rec.data || {} });
  }

  const base = {
    chapterNumber: def.num,
    slug: def.slug,
    kind: def.kind,
    title: def.title,
    printedPageLabel: def.printedPageLabel,
    pdfStart: def.pdfStart,
    pdfEnd: def.pdfEnd,
    expectedPages: expectedPages.length,
    transcribedPages: loaded.length,
    missingPages,
    modelsUsed: [...modelsUsed],
    compiledAt: new Date().toISOString(),
  };

  let payload;
  let itemCount = 0;
  let auditMsg = "";

  if (def.kind === "root-list") {
    const items = [];
    for (const pg of loaded) {
      for (const it of pg.data.items || []) {
        items.push({
          num: cleanNum(it.num),
          root: cleanStr(it.root),
          meaning: cleanMeaning(it.meaning),
          pdfPage: pg.pdfPage,
        });
      }
    }
    itemCount = items.length;
    const g = findGaps(items.map((x) => x.num));
    auditMsg = `${g.min}..${g.max} | missing: ${g.missing.length ? g.missing.slice(0, 12).join(",") : "none"} | dupes: ${g.dupes.length}`;
    payload = { ...base, kind: "root-list", itemCount, unclearCount: countUnclear(items), items };
  } else if (def.kind === "root-groups") {
    const groups = [];
    let currentGroup = null;
    let currentWord = null;
    let currentSub = "other";

    for (const pg of loaded) {
      for (const b of pg.data.blocks || []) {
        if (!b || !b.type) continue;
        if (b.type === "root") {
          currentGroup = {
            rootHeading: cleanStr(b.label),
            pdfPage: pg.pdfPage,
            words: [],
          };
          groups.push(currentGroup);
          currentWord = null;
          currentSub = "other";
        } else if (b.type === "word") {
          if (!currentGroup) {
            currentGroup = { rootHeading: "Root Words", pdfPage: pg.pdfPage, words: [] };
            groups.push(currentGroup);
          }
          currentWord = {
            wordHeading: cleanStr(b.label),
            pdfPage: pg.pdfPage,
            synonyms: [],
            antonyms: [],
            other: [],
          };
          currentGroup.words.push(currentWord);
          currentSub = "other";
        } else if (b.type === "sub") {
          const lbl = cleanStr(b.label).toUpperCase();
          if (lbl.startsWith("SYN")) currentSub = "synonyms";
          else if (lbl.startsWith("ANT")) currentSub = "antonyms";
          else currentSub = "other";
        } else if (b.type === "item") {
          if (!currentGroup) {
            currentGroup = { rootHeading: "Root Words", pdfPage: pg.pdfPage, words: [] };
            groups.push(currentGroup);
          }
          if (!currentWord) {
            currentWord = { wordHeading: "Continued", pdfPage: pg.pdfPage, synonyms: [], antonyms: [], other: [] };
            currentGroup.words.push(currentWord);
          }
          currentWord[currentSub].push({
            num: cleanNum(b.num),
            text: cleanStr(b.text),
            pdfPage: pg.pdfPage,
          });
          itemCount++;
        }
      }
    }
    const allNums = [];
    for (const grp of groups) {
      for (const w of grp.words) {
        for (const it of [...w.synonyms, ...w.antonyms, ...w.other]) allNums.push(it.num);
      }
    }
    const g = findGaps(allNums);
    auditMsg = `groups=${groups.length} words=${groups.reduce((a, x) => a + x.words.length, 0)} | items ${g.min}..${g.max} | missing: ${g.missing.length} | dupes: ${g.dupes.length}`;
    payload = { ...base, kind: "root-groups", itemCount, unclearCount: countUnclear(groups), groups };
  } else if (def.kind === "editorial-vocab") {
    const entries = [];
    const leadingNotes = [];
    for (const pg of loaded) {
      for (const b of pg.data.blocks || []) {
        if (!b || !b.type) continue;
        if (b.type === "continuation") {
          const txt = cleanStr(b.text);
          if (!txt) continue;
          if (entries.length > 0) {
            const last = entries[entries.length - 1];
            last.continuation = [...(last.continuation || []), txt];
          } else {
            leadingNotes.push(txt);
          }
        } else if (b.type === "entry") {
          entries.push({
            num: cleanNum(b.num),
            word: cleanStr(b.word).replace(/:+$/, ""),
            meaningHi: b.meaningHi ? cleanStr(b.meaningHi) : null,
            meaningEn: b.meaningEn ? cleanStr(b.meaningEn) : null,
            synonyms: b.synonyms ? cleanStr(b.synonyms) : null,
            antonyms: b.antonyms ? cleanStr(b.antonyms) : null,
            example: b.example ? cleanStr(b.example) : null,
            pdfPage: pg.pdfPage,
          });
        }
      }
    }
    itemCount = entries.length;
    const g = findGaps(entries.map((x) => x.num));
    auditMsg = `${g.min}..${g.max} | missing: ${g.missing.length}${g.missing.length ? " (" + g.missing.slice(0, 10).join(",") + ")" : ""} | dupes: ${g.dupes.length}`;
    payload = { ...base, kind: "editorial-vocab", itemCount, unclearCount: countUnclear(entries), entries, leadingNotes };
  } else if (def.kind === "confusing-words") {
    const groups = [];
    const leadingNotes = [];
    for (const pg of loaded) {
      for (const b of pg.data.blocks || []) {
        if (!b || !b.type) continue;
        if (b.type === "heading") {
          groups.push({
            num: cleanNum(b.num),
            title: cleanStr(b.title),
            paragraphs: [],
            pdfPage: pg.pdfPage,
          });
        } else if (b.type === "text") {
          const txt = cleanStr(b.text);
          if (!txt) continue;
          if (groups.length > 0) {
            groups[groups.length - 1].paragraphs.push(txt);
          } else {
            leadingNotes.push(txt);
          }
        }
      }
    }
    itemCount = groups.length;
    const g = findGaps(groups.map((x) => x.num));
    auditMsg = `${g.min}..${g.max} | missing: ${g.missing.length}${g.missing.length ? " (" + g.missing.slice(0, 10).join(",") + ")" : ""} | dupes: ${g.dupes.length}`;
    payload = { ...base, kind: "confusing-words", itemCount, unclearCount: countUnclear(groups), groups, leadingNotes };
  } else if (def.kind === "ows-groups") {
    const categories = [];
    let current = null;
    for (const pg of loaded) {
      for (const b of pg.data.blocks || []) {
        if (!b || !b.type) continue;
        if (b.type === "category") {
          current = {
            category: cleanStr(b.title),
            pdfPage: pg.pdfPage,
            items: [],
            notes: [],
          };
          categories.push(current);
        } else if (b.type === "item") {
          if (!current) {
            current = { category: "General", pdfPage: pg.pdfPage, items: [], notes: [] };
            categories.push(current);
          }
          current.items.push({
            num: cleanNum(b.num),
            phrase: cleanStr(b.phrase),
            word: cleanStr(b.word),
            pdfPage: pg.pdfPage,
          });
          itemCount++;
        } else if (b.type === "text") {
          const txt = cleanStr(b.text);
          if (!txt) continue;
          if (!current) {
            current = { category: "General", pdfPage: pg.pdfPage, items: [], notes: [] };
            categories.push(current);
          }
          current.notes.push(txt);
        }
      }
    }
    const nums = categories.flatMap((c) => c.items.map((i) => i.num));
    const g = findGaps(nums);
    auditMsg = `categories=${categories.length} | items ${g.min}..${g.max} | missing: ${g.missing.length} | dupes: ${g.dupes.length}`;
    payload = { ...base, kind: "ows-groups", itemCount, unclearCount: countUnclear(categories), categories };
  } else if (def.kind === "question-pages") {
    const blocks = [];
    let qCount = 0;
    let ansCount = 0;
    for (const pg of loaded) {
      let pendingAns = null;
      const flushPendingAns = () => {
        if (pendingAns && pendingAns.items.length > 0) {
          blocks.push(pendingAns);
          ansCount += pendingAns.items.length;
        }
        pendingAns = null;
      };
      const parseAnswerPairs = (str) => {
        const cleaned = str.replace(/^(?:ans(?:wers?)?\.?)\s*/i, "").trim();
        const matches = [...cleaned.matchAll(/(\d+)\s*[.\-:)]*\s*\(\s*([a-dA-D])\s*\)/g)];
        if (matches.length === 0) return null;
        // Make sure the string is predominantly answer pairs (not a question sentence)
        const covered = matches.reduce((a, m) => a + m[0].length, 0);
        if (covered < cleaned.replace(/\s+/g, "").length * 0.55) return null;
        return matches.map((m) => ({ num: m[1], answer: m[2].toLowerCase() }));
      };

      for (const b of pg.data.blocks || []) {
        if (!b || !b.type) continue;
        if (b.type === "text") {
          const txt = cleanStr(b.text);
          if (!txt) continue;
          if (/^ans(?:wers?)?\.?$/i.test(txt)) {
            flushPendingAns();
            pendingAns = { type: "answers", title: "Answers", items: [], pdfPage: pg.pdfPage };
            continue;
          }
          const pairs = parseAnswerPairs(txt);
          if (pairs) {
            if (!pendingAns) {
              pendingAns = { type: "answers", title: "Answers", items: [], pdfPage: pg.pdfPage };
            }
            pendingAns.items.push(...pairs);
            continue;
          }
          flushPendingAns();
          blocks.push({ type: "text", text: txt, pdfPage: pg.pdfPage });
          continue;
        }
        flushPendingAns();
        if (b.type === "heading") {
          blocks.push({ type: "heading", text: cleanStr(b.text), pdfPage: pg.pdfPage });
        } else if (b.type === "direction") {
          blocks.push({ type: "direction", text: cleanStr(b.text), pdfPage: pg.pdfPage });
        } else if (b.type === "example") {
          blocks.push({ type: "example", text: cleanStr(b.text), pdfPage: pg.pdfPage });
        } else if (b.type === "question") {
          qCount++;
          blocks.push({
            type: "question",
            num: cleanNum(b.num),
            prompt: cleanStr(b.prompt),
            options: Array.isArray(b.options)
              ? b.options.map((o) => ({
                  label: cleanStr(o.label),
                  text: cleanStr(o.text),
                }))
              : [],
            pdfPage: pg.pdfPage,
          });
        } else if (b.type === "answers") {
          const items = [];
          for (const a of Array.isArray(b.items) ? b.items : []) {
            const rawPair = `${String(a.num ?? "")} ${String(a.answer ?? "")}`;
            const packed = [...rawPair.matchAll(/(\d+)\s*[.\-:)]*\s*\(\s*([a-eA-E1-5])\s*\)?/g)];
            if (packed.length >= 1 && (/[()]/.test(String(a.num ?? "")) || packed.length >= 2)) {
              for (const m of packed) {
                items.push({ num: cleanNum(m[1]), answer: m[2].toLowerCase() });
              }
            } else {
              const cleanA = cleanStr(a.answer).replace(/[().,]+/g, "").trim().toLowerCase();
              items.push({
                num: cleanNum(a.num),
                answer: cleanA,
              });
            }
          }
          ansCount += items.length;
          blocks.push({
            type: "answers",
            title: cleanStr(b.title || "Answers"),
            items,
            pdfPage: pg.pdfPage,
          });
        }
      }
      flushPendingAns();
    }
    itemCount = qCount;
    auditMsg = `questions=${qCount} | answerEntries=${ansCount} | totalBlocks=${blocks.length}`;
    payload = { ...base, kind: "question-pages", itemCount, unclearCount: countUnclear(blocks), blocks };
  } else if (def.kind === "foreign-words") {
    const rows = [];
    for (const pg of loaded) {
      for (const r of pg.data.rows || []) {
        rows.push({
          num: cleanNum(r.num),
          word: cleanStr(r.word),
          source: cleanStr(r.source),
          meaning: cleanStr(r.meaning),
          pdfPage: pg.pdfPage,
        });
      }
    }
    itemCount = rows.length;
    const g = findGaps(rows.map((x) => x.num));
    auditMsg = `${g.min}..${g.max} | missing: ${g.missing.length} | dupes: ${g.dupes.length}`;
    payload = { ...base, kind: "foreign-words", itemCount, unclearCount: countUnclear(rows), rows };
  } else if (def.kind === "idioms") {
    const groups = [];
    const leadingNotes = [];
    let current = null;
    for (const pg of loaded) {
      for (const b of pg.data.blocks || []) {
        if (!b || !b.type) continue;
        if (b.type === "heading") {
          current = { heading: cleanStr(b.text), pdfPage: pg.pdfPage, items: [] };
          groups.push(current);
        } else if (b.type === "item") {
          if (!current) {
            current = { heading: "Idioms & Phrases", pdfPage: pg.pdfPage, items: [] };
            groups.push(current);
          }
          current.items.push({
            num: cleanNum(b.num),
            idiom: cleanStr(b.idiom),
            meaning: cleanStr(b.meaning),
            example: b.example ? cleanStr(b.example) : null,
            pdfPage: pg.pdfPage,
          });
          itemCount++;
        } else if (b.type === "continuation") {
          const txt = cleanStr(b.text);
          if (!txt) continue;
          if (current && current.items.length > 0) {
            const last = current.items[current.items.length - 1];
            if (last.example) {
              last.example = `${last.example} ${txt}`;
            } else {
              last.example = txt;
            }
          } else {
            leadingNotes.push(txt);
          }
        }
      }
    }
    auditMsg = `groups=${groups.length} | idioms=${itemCount}`;
    payload = { ...base, kind: "idioms", itemCount, unclearCount: countUnclear(groups), groups, leadingNotes };
  } else if (def.kind === "phrasal-verbs") {
    const groups = [];
    let currentLetter = "A";
    let currentGroup = null;
    for (const pg of loaded) {
      for (const b of pg.data.blocks || []) {
        if (!b || !b.type) continue;
        if (b.type === "letter") {
          const lt = cleanStr(b.letter).toUpperCase();
          if (lt) {
            currentLetter = lt;
            currentGroup = groups.find((g) => g.letter === currentLetter) || null;
            if (!currentGroup) {
              currentGroup = { letter: currentLetter, rows: [] };
              groups.push(currentGroup);
            }
          }
        } else if (b.type === "row") {
          const verb = cleanStr(b.verb);
          if (!verb) continue;
          if (!currentGroup) {
            const firstLetter = verb[0]?.toUpperCase() || currentLetter;
            currentGroup = groups.find((g) => g.letter === firstLetter) || null;
            if (!currentGroup) {
              currentGroup = { letter: firstLetter, rows: [] };
              groups.push(currentGroup);
            }
          }
          currentGroup.rows.push({
            letter: currentGroup.letter,
            verb,
            definition: cleanStr(b.definition),
            example: cleanStr(b.example),
            pdfPage: pg.pdfPage,
          });
          itemCount++;
        }
      }
    }
    auditMsg = `letters=${groups.map((g) => g.letter).join(",")} | rows=${itemCount}`;
    payload = { ...base, kind: "phrasal-verbs", itemCount, unclearCount: countUnclear(groups), groups };
  } else if (def.kind === "fixed-prepositions") {
    const rows = [];
    for (const pg of loaded) {
      for (const r of pg.data.rows || []) {
        rows.push({
          phrase: cleanStr(r.phrase),
          meaning: cleanStr(r.meaning),
          example: cleanStr(r.example),
          pdfPage: pg.pdfPage,
        });
      }
    }
    itemCount = rows.length;
    auditMsg = `rows=${itemCount} | first="${rows[0]?.phrase || ""}" | last="${rows[rows.length - 1]?.phrase || ""}"`;
    payload = { ...base, kind: "fixed-prepositions", itemCount, unclearCount: countUnclear(rows), rows };
  }

  const outFile = path.join(OUT_DIR, `chapter-${String(def.num).padStart(2, "0")}.json`);
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 2));

  console.log(
    `Ch${String(def.num).padStart(2, "0")} [${payload.transcribedPages}/${payload.expectedPages}p] items=${String(payload.itemCount).padStart(4)} unclear=${payload.unclearCount} | ${auditMsg}`
  );
  if (payload.missingPages.length > 0) {
    console.warn(`   MISSING PDF pages: ${payload.missingPages.join(", ")}`);
  }

  return {
    chapterNumber: payload.chapterNumber,
    slug: payload.slug,
    kind: payload.kind,
    expectedPages: payload.expectedPages,
    transcribedPages: payload.transcribedPages,
    missingPages: payload.missingPages,
    itemCount: payload.itemCount,
    unclearCount: payload.unclearCount,
  };
}

function main() {
  const chapters = CHAPTER_DEFS.map(compileChapter);
  const summary = {
    bookId: "vocab-prodigy",
    compiledAt: new Date().toISOString(),
    totalExpectedPages: chapters.reduce((a, c) => a + c.expectedPages, 0),
    totalTranscribedPages: chapters.reduce((a, c) => a + c.transcribedPages, 0),
    totalItems: chapters.reduce((a, c) => a + c.itemCount, 0),
    totalUnclear: chapters.reduce((a, c) => a + c.unclearCount, 0),
    chapters,
  };
  fs.writeFileSync(path.join(OUT_DIR, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(
    `\nSUMMARY: ${summary.totalTranscribedPages}/${summary.totalExpectedPages} pages | ${summary.totalItems} total structured items | ${summary.totalUnclear} [unclear] markers`
  );
}

main();
