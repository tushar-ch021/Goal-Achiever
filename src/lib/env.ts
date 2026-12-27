function readPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  return {
    apiKey,
    model,
    chunkSize: Math.min(Math.max(readPositiveInt("PDF_CHUNK_SIZE", 5), 2), 8),
    chunkOverlap: Math.min(Math.max(readPositiveInt("PDF_CHUNK_OVERLAP", 1), 0), 2),
    minIntervalMs: readPositiveInt("GEMINI_MIN_INTERVAL_MS", 4500),
    maxRetries: Math.min(readPositiveInt("GEMINI_MAX_RETRIES", 5), 8),
    maxPdfUploadMb: Math.min(readPositiveInt("MAX_PDF_UPLOAD_MB", 100), 100),
  };
}

export function getAppOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}
