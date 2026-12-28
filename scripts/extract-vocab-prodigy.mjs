#!/usr/bin/env node
/**
 * Extracts all 300 scanned pages of "Vocab Prodigy by Nimisha Bansal"
 * losslessly as individual JPEG files (no re-encoding, zero OCR errors).
 *
 * Each page in the source PDF stores its own JPEG scan as XObject /R<page*6+3>
 * (verified against the content stream's last `/R<N> Do` draw command).
 * Extracting the foreground JPEG directly also strips the tiny ~6pt bleed
 * sliver of the previous page that appeared at the top of merged PDF pages.
 *
 * Usage:
 *   node scripts/extract-vocab-prodigy.mjs "path/to/vocab-prodigy-by-nimisha-mam.pdf"
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { PDFDocument, PDFName } from "pdf-lib";

const DEFAULT_PDF_PATH =
  "C:\\Users\\Tushar Chaudhary\\Downloads\\vocab-prodigy-by-nimisha-mam.pdf";
const OUT_DIR = path.join(process.cwd(), "data", "books", "vocab-prodigy");

function readJpegDimensions(buf) {
  let offset = 2;
  while (offset < buf.length - 9) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2) break;
    offset += 2 + segLen;
  }
  return null;
}

function getLastDrawnXObjectName(src, page) {
  const contents = page.node.Contents();
  if (!contents) return null;

  const decodeStream = (refOrStream) => {
    const s = src.context.lookup(refOrStream);
    if (!s || !s.contents) return "";
    const raw = Buffer.from(s.contents);
    const filter = s.dict.get(PDFName.of("Filter"))?.toString() || "";
    if (filter.includes("FlateDecode")) {
      try {
        return zlib.inflateSync(raw).toString("latin1");
      } catch {
        return "";
      }
    }
    return raw.toString("latin1");
  };

  let text = "";
  if (typeof contents.asArray === "function") {
    for (const part of contents.asArray()) {
      text += decodeStream(part) + "\n";
    }
  } else {
    text = decodeStream(contents);
  }

  const matches = [...text.matchAll(/\/(R\d+)\s+Do/g)];
  if (matches.length === 0) return null;
  return matches[matches.length - 1][1];
}

async function main() {
  const pdfPath = process.argv[2] || DEFAULT_PDF_PATH;
  if (!fs.existsSync(pdfPath)) {
    console.error(`Source PDF not found: ${pdfPath}`);
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(`Loading PDF: ${pdfPath}`);
  const pdfBytes = fs.readFileSync(pdfPath);
  const src = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const totalPages = src.getPageCount();
  console.log(`Total pages: ${totalPages}`);

  const seenHashes = new Map();
  const dimensions = {};
  let totalOutBytes = 0;
  let fallbackCount = 0;

  for (let i = 0; i < totalPages; i++) {
    const pageNum = i + 1;
    const page = src.getPage(i);
    const xobjDict = page.node.Resources()?.lookup(PDFName.of("XObject"));
    if (!xobjDict || typeof xobjDict.entries !== "function") {
      throw new Error(`Page ${pageNum}: missing XObject dictionary`);
    }

    const expectedName = `R${pageNum * 6 + 3}`;
    const drawnName = getLastDrawnXObjectName(src, page);
    let chosenName = drawnName;

    if (!chosenName) {
      // Pages whose FlateDecode content stream has a non-standard wrapper (e.g. 70, 272)
      // still follow the exact R<page*6+3> naming scheme.
      if (!xobjDict.get(PDFName.of(expectedName))) {
        throw new Error(
          `Page ${pageNum}: could not parse draw stream and ${expectedName} missing`
        );
      }
      chosenName = expectedName;
      fallbackCount++;
    } else if (chosenName !== expectedName) {
      console.warn(
        `Page ${pageNum}: drawn XObject ${chosenName} differs from pattern ${expectedName} (using drawn)`
      );
    }

    const ref = xobjDict.get(PDFName.of(chosenName));
    const stream = src.context.lookup(ref);
    if (!stream || !stream.contents) {
      throw new Error(`Page ${pageNum}: XObject ${chosenName} stream missing`);
    }

    const filter = stream.dict.get(PDFName.of("Filter"))?.toString() || "";
    if (filter !== "/DCTDecode") {
      throw new Error(
        `Page ${pageNum}: expected /DCTDecode JPEG, got ${filter}`
      );
    }

    const raw = Buffer.from(stream.contents);
    const isJpeg =
      raw.length > 4 &&
      raw[0] === 0xff &&
      raw[1] === 0xd8 &&
      raw[raw.length - 2] === 0xff &&
      raw[raw.length - 1] === 0xd9;

    if (!isJpeg) {
      throw new Error(`Page ${pageNum}: invalid JPEG magic bytes`);
    }

    const dictW = Number(stream.dict.get(PDFName.of("Width"))?.toString() || 0);
    const dictH = Number(stream.dict.get(PDFName.of("Height"))?.toString() || 0);
    const sof = readJpegDimensions(raw);
    if (!sof || sof.width !== dictW || sof.height !== dictH) {
      throw new Error(
        `Page ${pageNum}: dimension mismatch dict=${dictW}x${dictH} sof=${JSON.stringify(sof)}`
      );
    }

    const hash = crypto.createHash("sha256").update(raw).digest("hex");
    if (seenHashes.has(hash)) {
      throw new Error(
        `Page ${pageNum}: exact duplicate JPEG stream of page ${seenHashes.get(hash)}`
      );
    }
    seenHashes.set(hash, pageNum);

    const fileName = `page-${String(pageNum).padStart(3, "0")}.jpg`;
    fs.writeFileSync(path.join(OUT_DIR, fileName), raw);
    dimensions[pageNum] = [sof.width, sof.height];
    totalOutBytes += raw.length;
  }

  // Write exact dimensions manifest so the web reader reserves exact aspect ratios
  const manifestPath = path.join(OUT_DIR, "manifest.json");
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        bookId: "vocab-prodigy",
        totalPages,
        extractedAt: new Date().toISOString(),
        dimensions,
      },
      null,
      2
    )
  );

  console.log(`Extracted ${totalPages} lossless JPEG pages to ${OUT_DIR}`);
  console.log(
    `Total size: ${(totalOutBytes / 1024 / 1024).toFixed(2)} MB | Fallbacks: ${fallbackCount} | Unique SHA-256: ${seenHashes.size}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
