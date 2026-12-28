import fs from "node:fs";
import path from "node:path";

interface ManifestShape {
  bookId: string;
  totalPages: number;
  dimensions: Record<string, [number, number]>;
}

const manifestCache = new Map<string, ManifestShape | null>();

export function getBookDataDir(bookId: string): string {
  // Callers must validate bookId against BOOKS_BY_ID before calling.
  return path.join(process.cwd(), "data", "books", bookId);
}

export function getBookPageDimensions(
  bookId: string,
  pdfStart: number,
  pdfEnd: number
): Record<number, [number, number]> {
  let manifest = manifestCache.get(bookId);
  if (manifest === undefined) {
    try {
      const filePath = path.join(getBookDataDir(bookId), "manifest.json");
      const raw = fs.readFileSync(filePath, "utf8");
      manifest = JSON.parse(raw) as ManifestShape;
    } catch {
      manifest = null;
    }
    manifestCache.set(bookId, manifest);
  }

  const out: Record<number, [number, number]> = {};
  for (let p = pdfStart; p <= pdfEnd; p++) {
    out[p] = manifest?.dimensions?.[String(p)] ?? [904, 1219];
  }
  return out;
}

export function isBookExtracted(bookId: string): boolean {
  try {
    const manifestPath = path.join(getBookDataDir(bookId), "manifest.json");
    return fs.existsSync(manifestPath);
  } catch {
    return false;
  }
}
