import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { getBookById } from "@/lib/books/vocab-prodigy";
import { getBookDataDir } from "@/lib/books/page-dimensions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bookId: string; page: string }> }
) {
  try {
    await requireApiUser();

    const { bookId, page } = await context.params;
    const book = getBookById(bookId);
    if (!book) {
      return NextResponse.json({ error: "Book not found." }, { status: 404 });
    }

    if (!/^\d{1,3}$/.test(page)) {
      return NextResponse.json({ error: "Invalid page number." }, { status: 400 });
    }

    const pageNum = Number.parseInt(page, 10);
    if (
      !Number.isInteger(pageNum) ||
      pageNum < 1 ||
      pageNum > book.totalPdfPages
    ) {
      return NextResponse.json({ error: "Page out of range." }, { status: 404 });
    }

    const fileName = `page-${String(pageNum).padStart(3, "0")}.jpg`;
    const filePath = path.join(getBookDataDir(book.id), fileName);

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(filePath);
    } catch {
      return NextResponse.json(
        {
          error:
            "Book page image is missing locally. Run `node scripts/extract-vocab-prodigy.mjs` to extract pages.",
        },
        { status: 404 }
      );
    }

    const etag = `"${book.id}-p${pageNum}-${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "private, max-age=31536000, immutable",
        },
      });
    }

    const buf = await fs.promises.readFile(filePath);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(buf.length),
        ETag: etag,
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
