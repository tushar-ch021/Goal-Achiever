import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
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

    let stat: fs.Stats | null = null;
    try {
      stat = await fs.promises.stat(filePath);
    } catch {
      stat = null;
    }

    if (stat) {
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
    }

    // Fallback to MongoDB (used on Render / hosts without local data/books).
    const ifNoneMatch = req.headers.get("if-none-match");
    if (ifNoneMatch) {
      const meta = await prisma.bookPage.findUnique({
        where: { bookId_pageNumber: { bookId: book.id, pageNumber: pageNum } },
        select: { byteSize: true, updatedAt: true },
      });
      if (!meta) {
        return NextResponse.json(
          { error: "Book page image not found." },
          { status: 404 }
        );
      }
      const etag = `"${book.id}-p${pageNum}-${meta.byteSize}-${meta.updatedAt.getTime()}"`;
      if (ifNoneMatch === etag) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            ETag: etag,
            "Cache-Control": "private, max-age=31536000, immutable",
          },
        });
      }
    }

    const dbPage = await prisma.bookPage.findUnique({
      where: { bookId_pageNumber: { bookId: book.id, pageNumber: pageNum } },
      select: {
        contentType: true,
        byteSize: true,
        updatedAt: true,
        data: true,
      },
    });
    if (!dbPage) {
      return NextResponse.json(
        {
          error:
            "Book page image is missing. Run `node scripts/extract-vocab-prodigy.mjs` and `node scripts/upload-book-to-db.mjs`.",
        },
        { status: 404 }
      );
    }

    const bytes = new Uint8Array(dbPage.data);
    const etag = `"${book.id}-p${pageNum}-${dbPage.byteSize}-${dbPage.updatedAt.getTime()}"`;
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": dbPage.contentType || "image/jpeg",
        "Content-Length": String(bytes.byteLength),
        ETag: etag,
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
