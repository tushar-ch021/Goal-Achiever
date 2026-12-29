import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";

export interface BookManifestData {
  bookId: string;
  totalPages: number;
  dimensions: Record<string, [number, number]>;
  summaryJson?: string | null;
}

interface TimedCacheEntry<T> {
  value: T;
  mtimeMs?: number;
  expiresAt?: number;
}

const NEGATIVE_CACHE_TTL_MS = 30_000;
const manifestCache = new Map<string, TimedCacheEntry<BookManifestData | null>>();
const inflightManifests = new Map<string, Promise<BookManifestData | null>>();

export function getBookDataDir(bookId: string): string {
  // Callers must validate bookId against BOOKS_BY_ID before calling.
  return path.join(process.cwd(), "data", "books", bookId);
}

export async function loadBookManifest(
  bookId: string
): Promise<BookManifestData | null> {
  // 1. Prefer local disk manifest if present (instant local dev).
  try {
    const filePath = path.join(getBookDataDir(bookId), "manifest.json");
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      const cached = manifestCache.get(bookId);
      if (cached && cached.mtimeMs === stat.mtimeMs) {
        return cached.value;
      }
      const parsed = JSON.parse(
        fs.readFileSync(filePath, "utf8")
      ) as BookManifestData;
      manifestCache.set(bookId, { value: parsed, mtimeMs: stat.mtimeMs });
      return parsed;
    }
  } catch {
    // Fall through to DB lookup.
  }

  // 2. Fallback to MongoDB (used on Render / hosts without local data/books).
  const cached = manifestCache.get(bookId);
  if (cached && cached.mtimeMs === undefined) {
    if (cached.expiresAt === undefined || cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  const inflight = inflightManifests.get(bookId);
  if (inflight) return inflight;

  const task = (async (): Promise<BookManifestData | null> => {
    try {
      const row = await prisma.bookManifest.findUnique({
        where: { bookId },
        select: {
          bookId: true,
          totalPages: true,
          dimensionsJson: true,
          summaryJson: true,
        },
      });
      if (!row || row.totalPages <= 0) {
        manifestCache.set(bookId, {
          value: null,
          expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS,
        });
        return null;
      }
      const dimensions = JSON.parse(row.dimensionsJson) as Record<
        string,
        [number, number]
      >;
      const data: BookManifestData = {
        bookId: row.bookId,
        totalPages: row.totalPages,
        dimensions,
        summaryJson: row.summaryJson,
      };
      manifestCache.set(bookId, { value: data });
      return data;
    } catch (err) {
      console.error(`Failed to load BookManifest for ${bookId}:`, err);
      return null;
    } finally {
      inflightManifests.delete(bookId);
    }
  })();

  inflightManifests.set(bookId, task);
  return task;
}

export async function getBookPageDimensions(
  bookId: string,
  pdfStart: number,
  pdfEnd: number
): Promise<Record<number, [number, number]>> {
  const manifest = await loadBookManifest(bookId);
  const out: Record<number, [number, number]> = {};
  for (let p = pdfStart; p <= pdfEnd; p++) {
    out[p] = manifest?.dimensions?.[String(p)] ?? [904, 1219];
  }
  return out;
}

export async function isBookExtracted(bookId: string): Promise<boolean> {
  const manifest = await loadBookManifest(bookId);
  return Boolean(manifest && manifest.totalPages > 0);
}
