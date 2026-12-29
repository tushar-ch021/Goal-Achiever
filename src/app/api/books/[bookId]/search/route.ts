import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { getBookById } from "@/lib/books/vocab-prodigy";
import { searchEntireBook } from "@/lib/books/content-loader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> }
) {
  try {
    await requireApiUser();
    const { bookId } = await context.params;
    const book = getBookById(bookId);
    if (!book) {
      return NextResponse.json({ error: "Book not found." }, { status: 404 });
    }

    const q = req.nextUrl.searchParams.get("q") || "";
    if (q.trim().length < 2) {
      return NextResponse.json({ query: q, results: [] });
    }

    const results = await searchEntireBook(book.id, q, 80);
    return NextResponse.json({ query: q, results });
  } catch (err) {
    return handleApiError(err);
  }
}
