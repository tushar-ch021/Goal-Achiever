import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { getGeminiConfig } from "@/lib/env";
import { handleApiError, HttpError } from "@/lib/errors";
import { runTextExtractionPipeline } from "@/lib/extraction-pipeline";
import { checkRateLimit } from "@/lib/rate-limit";
import type { ExtractionProgress } from "@/lib/types";
import { rawTextUploadSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const limit = checkRateLimit(`upload:text:${user.id}`, 12, 30 * 60_000);
    if (!limit.allowed) {
      throw new HttpError(
        429,
        `Extraction rate limit reached. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.`
      );
    }

    const { apiKey } = getGeminiConfig();
    if (!apiKey) {
      throw new HttpError(
        503,
        "GEMINI_API_KEY is not configured on the server. Add it to .env and restart."
      );
    }

    const body = await req.json();
    const parsed = rawTextUploadSchema.parse(body);

    const customInstructions =
      parsed.customInstructions && parsed.customInstructions.trim().length > 0
        ? parsed.customInstructions.trim().slice(0, 2000)
        : null;

    const topicSet = await prisma.topicSet.create({
      data: {
        userId: user.id,
        title: parsed.title,
        sourceType: "TEXT",
        sourceFileName: null,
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
            // Client disconnected
          }
        };

        send("init", { topicSetId: topicSet.id, title: parsed.title });

        const emit = (progress: ExtractionProgress) => {
          send("progress", { topicSetId: topicSet.id, ...progress });
        };

        try {
          const result = await runTextExtractionPipeline({
            topicSetId: topicSet.id,
            userId: user.id,
            title: parsed.title,
            rawText: parsed.rawText,
            customInstructions,
            emit,
          });
          send("done", { topicSetId: topicSet.id, ...result });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Text extraction failed.";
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
