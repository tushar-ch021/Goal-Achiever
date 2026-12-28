import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { getGeminiConfig } from "@/lib/env";
import { handleApiError, HttpError } from "@/lib/errors";
import { runPdfExtractionPipeline } from "@/lib/extraction-pipeline";
import {
  loadPdfMetadata,
  sanitizeFileName,
  suggestTopicTitle,
  validatePdfUpload,
} from "@/lib/pdf-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import type { ExtractionProgress } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const limit = checkRateLimit(`upload:pdf:${user.id}`, 6, 30 * 60_000);
    if (!limit.allowed) {
      throw new HttpError(
        429,
        `Upload rate limit reached. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.`
      );
    }

    const { apiKey, maxPdfUploadMb } = getGeminiConfig();
    if (!apiKey) {
      throw new HttpError(
        503,
        "GEMINI_API_KEY is not configured on the server. Add it to .env and restart."
      );
    }

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new HttpError(400, "No PDF file attached.");
    }

    const rawBuffer = Buffer.from(await fileEntry.arrayBuffer());
    validatePdfUpload(fileEntry, rawBuffer, maxPdfUploadMb);

    // Pre-validate PDF structure before creating DB records or opening SSE stream
    await loadPdfMetadata(rawBuffer);

    const safeFileName = sanitizeFileName(fileEntry.name);
    const titleInput = formData.get("title");
    const title =
      typeof titleInput === "string" && titleInput.trim().length > 0
        ? titleInput.trim().slice(0, 140)
        : suggestTopicTitle(safeFileName);

    const instructionsInput = formData.get("customInstructions");
    const customInstructions =
      typeof instructionsInput === "string" && instructionsInput.trim().length > 0
        ? instructionsInput.trim().slice(0, 2000)
        : null;

    const topicSet = await prisma.topicSet.create({
      data: {
        userId: user.id,
        title,
        sourceType: "PDF",
        sourceFileName: safeFileName,
        customInstructions,
        extractionStatus: "processing",
        totalQuestions: 0,
        solvedQuestionsCount: 0,
        correctQuestionsCount: 0,
      },
    });

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          try {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
            );
          } catch {
            // Client disconnected; DB still gets updated incrementally.
          }
        };

        send("init", { topicSetId: topicSet.id, title });

        const emit = (progress: ExtractionProgress) => {
          send("progress", { topicSetId: topicSet.id, ...progress });
        };

        try {
          const result = await runPdfExtractionPipeline({
            topicSetId: topicSet.id,
            userId: user.id,
            title,
            pdfBuffer: rawBuffer,
            customInstructions,
            emit,
          });
          send("done", { topicSetId: topicSet.id, ...result });
        } catch (err) {
          const message = err instanceof Error ? err.message : "PDF extraction failed.";
          await prisma.topicSet.updateMany({
            where: { id: topicSet.id, userId: user.id },
            data: {
              extractionStatus: "failed",
              extractionError: message,
            },
          });
          send("error", { topicSetId: topicSet.id, error: message });
        } finally {
          try {
            controller.close();
          } catch {
            // Already closed
          }
        }
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
