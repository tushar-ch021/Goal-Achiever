export interface TextChunk {
  chunkIndex: number;
  startIndex: number;
  endIndex: number;
  text: string;
}

export function chunkRawText(
  rawText: string,
  targetChars = 9000,
  overlapChars = 1200
): TextChunk[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  if (normalized.length <= targetChars) {
    return [{ chunkIndex: 0, startIndex: 0, endIndex: normalized.length, text: normalized }];
  }

  const chunks: TextChunk[] = [];
  let start = 0;
  let idx = 0;

  while (start < normalized.length) {
    let end = Math.min(normalized.length, start + targetChars);

    // Snap end to a paragraph or line boundary when possible
    if (end < normalized.length) {
      const windowStart = Math.max(start + Math.floor(targetChars * 0.7), end - 1200);
      const slice = normalized.slice(windowStart, end);
      const paraBreak = slice.lastIndexOf("\n\n");
      const lineBreak = slice.lastIndexOf("\n");
      if (paraBreak !== -1) {
        end = windowStart + paraBreak + 2;
      } else if (lineBreak !== -1) {
        end = windowStart + lineBreak + 1;
      }
    }

    chunks.push({
      chunkIndex: idx,
      startIndex: start,
      endIndex: end,
      text: normalized.slice(start, end),
    });

    if (end >= normalized.length) break;
    start = Math.max(start + 1, end - overlapChars);
    idx += 1;
  }

  return chunks;
}
