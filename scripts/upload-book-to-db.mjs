#!/usr/bin/env node
/**
 * Uploads local extracted book data (data/books/vocab-prodigy/) into MongoDB
 * so Render free tier (ephemeral disk) can serve all chapters, search, and
 * scanned page images without committing copyrighted book files to a public repo.
 *
 * Idempotent: safe to re-run; skips pages whose byteSize already matches.
 *
 * Usage:
 *   node scripts/upload-book-to-db.mjs [bookId]
 */

import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const BOOK_ID = process.argv[2] || "vocab-prodigy";
const BOOK_DIR = path.join(process.cwd(), "data", "books", BOOK_ID);
const CHAPTERS_DIR = path.join(BOOK_DIR, "chapters");
const CONCURRENCY = 5;
const MAX_RETRIES = 3;

function loadDotEnvIfNeeded() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function withRetry(label, fn) {
  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES) {
        const delayMs = 600 * attempt;
        console.warn(
          `Retry ${attempt}/${MAX_RETRIES} for ${label} after error: ${err.message}`
        );
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastErr;
}

async function runPool(items, concurrency, worker) {
  let index = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (true) {
        const i = index++;
        if (i >= items.length) break;
        await worker(items[i], i);
      }
    }
  );
  await Promise.all(workers);
}

async function main() {
  loadDotEnvIfNeeded();

  const manifestPath = path.join(BOOK_DIR, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `Missing ${manifestPath}. Run scripts/extract-vocab-prodigy.mjs first.`
    );
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const totalPages = Number(manifest.totalPages);
  if (!Number.isInteger(totalPages) || totalPages <= 0) {
    throw new Error(`Invalid totalPages in manifest.json: ${manifest.totalPages}`);
  }

  const summaryPath = path.join(CHAPTERS_DIR, "summary.json");
  const summaryJson = fs.existsSync(summaryPath)
    ? fs.readFileSync(summaryPath, "utf8")
    : null;

  const prisma = new PrismaClient();
  try {
    // 1. Upload compiled chapters (1..15)
    const chapterFiles = fs
      .readdirSync(CHAPTERS_DIR)
      .filter((f) => /^chapter-\d{2}\.json$/.test(f))
      .sort();

    console.log(`Uploading ${chapterFiles.length} chapters for "${BOOK_ID}"...`);
    let chapterBytes = 0;
    for (const fileName of chapterFiles) {
      const filePath = path.join(CHAPTERS_DIR, fileName);
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw);
      const chapterNumber = Number(parsed.chapterNumber);
      const slug = String(parsed.slug || `chapter-${String(chapterNumber).padStart(2, "0")}`);
      chapterBytes += Buffer.byteLength(raw, "utf8");

      await withRetry(fileName, () =>
        prisma.bookChapter.upsert({
          where: { bookId_chapterNumber: { bookId: BOOK_ID, chapterNumber } },
          create: {
            bookId: BOOK_ID,
            chapterNumber,
            slug,
            contentJson: raw,
          },
          update: {
            slug,
            contentJson: raw,
          },
        })
      );
    }
    console.log(
      `Uploaded ${chapterFiles.length} chapters (${(chapterBytes / 1024 / 1024).toFixed(2)} MB).`
    );

    // 2. Check existing page sizes to skip unchanged uploads
    const existingPages = await prisma.bookPage.findMany({
      where: { bookId: BOOK_ID },
      select: { pageNumber: true, byteSize: true },
    });
    const existingMap = new Map(
      existingPages.map((p) => [p.pageNumber, p.byteSize])
    );

    const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);
    const toUpload = [];
    for (const pageNum of pageNumbers) {
      const fileName = `page-${String(pageNum).padStart(3, "0")}.jpg`;
      const filePath = path.join(BOOK_DIR, fileName);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Missing scanned page image: ${filePath}`);
      }
      const stat = fs.statSync(filePath);
      if (existingMap.get(pageNum) !== stat.size) {
        toUpload.push({ pageNum, filePath, size: stat.size });
      }
    }

    const skipped = totalPages - toUpload.length;
    console.log(
      `Pages: ${totalPages} total, ${skipped} already uploaded, ${toUpload.length} to upload.`
    );

    let uploadedCount = 0;
    let uploadedBytes = 0;
    await runPool(toUpload, CONCURRENCY, async (item) => {
      const buf = fs.readFileSync(item.filePath);
      await withRetry(`page-${item.pageNum}`, () =>
        prisma.bookPage.upsert({
          where: {
            bookId_pageNumber: { bookId: BOOK_ID, pageNumber: item.pageNum },
          },
          create: {
            bookId: BOOK_ID,
            pageNumber: item.pageNum,
            contentType: "image/jpeg",
            byteSize: buf.length,
            data: new Uint8Array(buf),
          },
          update: {
            contentType: "image/jpeg",
            byteSize: buf.length,
            data: new Uint8Array(buf),
          },
        })
      );
      uploadedCount++;
      uploadedBytes += buf.length;
      if (uploadedCount % 50 === 0 || uploadedCount === toUpload.length) {
        console.log(
          `  Pages progress: ${uploadedCount}/${toUpload.length} (${(uploadedBytes / 1024 / 1024).toFixed(2)} MB sent)`
        );
      }
    });

    // 3. Write BookManifest LAST so the app marks the book extracted only when complete.
    const dimensionsJson = JSON.stringify(manifest.dimensions ?? {});
    await withRetry("manifest", () =>
      prisma.bookManifest.upsert({
        where: { bookId: BOOK_ID },
        create: {
          bookId: BOOK_ID,
          totalPages,
          dimensionsJson,
          summaryJson,
        },
        update: {
          totalPages,
          dimensionsJson,
          summaryJson,
        },
      })
    );

    // 4. Verify DB counts
    const [dbChapters, dbPages, dbManifest] = await Promise.all([
      prisma.bookChapter.count({ where: { bookId: BOOK_ID } }),
      prisma.bookPage.count({ where: { bookId: BOOK_ID } }),
      prisma.bookManifest.findUnique({
        where: { bookId: BOOK_ID },
        select: { totalPages: true },
      }),
    ]);

    console.log(
      `Verification: chapters=${dbChapters}/${chapterFiles.length}, pages=${dbPages}/${totalPages}, manifestTotalPages=${dbManifest?.totalPages ?? "missing"}`
    );
    if (
      dbChapters !== chapterFiles.length ||
      dbPages !== totalPages ||
      dbManifest?.totalPages !== totalPages
    ) {
      throw new Error("Verification failed: DB counts do not match local files.");
    }
    console.log("Done! Book data is now stored in MongoDB.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Upload failed:", err);
  process.exit(1);
});
