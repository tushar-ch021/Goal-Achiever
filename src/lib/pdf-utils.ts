import { PDFDocument } from "pdf-lib";
import { HttpError } from "./errors";

const PDF_MAGIC = Buffer.from("%PDF-", "ascii");

export function validatePdfUpload(
  file: File,
  buffer: Buffer,
  maxUploadMb: number
): void {
  const maxBytes = maxUploadMb * 1024 * 1024;
  if (buffer.byteLength === 0) {
    throw new HttpError(400, "Uploaded PDF file is empty.");
  }
  if (buffer.byteLength > maxBytes) {
    throw new HttpError(413, `PDF exceeds maximum allowed size of ${maxUploadMb} MB.`);
  }

  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith(".pdf")) {
    throw new HttpError(400, "Only .pdf files are allowed.");
  }

  // Some browsers send application/octet-stream, so verify magic bytes strictly AND reject obviously wrong MIME types.
  const mime = (file.type || "").toLowerCase();
  if (mime && mime !== "application/pdf" && mime !== "application/octet-stream") {
    throw new HttpError(400, "Invalid file MIME type. Expected application/pdf.");
  }

  // Check %PDF- signature within the first 1024 bytes per PDF spec.
  const headerWindow = buffer.subarray(0, Math.min(1024, buffer.byteLength));
  if (headerWindow.indexOf(PDF_MAGIC) === -1) {
    throw new HttpError(400, "File signature check failed. This is not a valid PDF.");
  }
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() || "document.pdf";
  return base.replace(/[^\w.\-\s()]/g, "").trim().slice(0, 140) || "document.pdf";
}

export function suggestTopicTitle(fileName: string): string {
  const clean = sanitizeFileName(fileName)
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.slice(0, 120) || "Untitled Topic";
}

export interface PdfChunkRange {
  chunkIndex: number;
  startPage: number; // 1-based inclusive
  endPage: number;   // 1-based inclusive
  indices: number[]; // 0-based page indices
}

export function computeChunkRanges(
  totalPages: number,
  chunkSize: number,
  overlap: number
): PdfChunkRange[] {
  if (totalPages <= 0) return [];
  const safeSize = Math.max(1, chunkSize);
  const safeOverlap = Math.min(Math.max(0, overlap), safeSize - 1);
  const step = Math.max(1, safeSize - safeOverlap);

  const ranges: PdfChunkRange[] = [];
  let start = 0;
  let chunkIndex = 0;

  while (start < totalPages) {
    const end = Math.min(totalPages, start + safeSize);
    const indices: number[] = [];
    for (let i = start; i < end; i++) {
      indices.push(i);
    }
    ranges.push({
      chunkIndex,
      startPage: start + 1,
      endPage: end,
      indices,
    });
    if (end >= totalPages) break;
    start += step;
    chunkIndex += 1;
  }

  return ranges;
}

export async function loadPdfMetadata(buffer: Buffer) {
  try {
    const doc = await PDFDocument.load(buffer, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const pageCount = doc.getPageCount();
    if (pageCount === 0) {
      throw new HttpError(400, "The uploaded PDF contains zero pages.");
    }
    if (pageCount > 200) {
      throw new HttpError(400, "PDF exceeds the 200-page processing limit.");
    }
    return { doc, pageCount };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, "Unable to parse PDF. The file may be corrupted or encrypted.");
  }
}

export async function slicePdfChunkBase64(
  sourceDoc: PDFDocument,
  indices: number[]
): Promise<string> {
  const chunkDoc = await PDFDocument.create();
  const copied = await chunkDoc.copyPages(sourceDoc, indices);
  for (const page of copied) {
    chunkDoc.addPage(page);
  }
  const bytes = await chunkDoc.save({ useObjectStreams: true });
  return Buffer.from(bytes).toString("base64");
}
