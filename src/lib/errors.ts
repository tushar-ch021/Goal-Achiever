import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";

export class HttpError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json(
      {
        error: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid request payload.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return NextResponse.json(
        { error: "Resource already exists.", code: "CONFLICT" },
        { status: 409 }
      );
    }
    if (err.code === "P2025" || err.code === "P2023") {
      return NextResponse.json(
        { error: "Resource not found.", code: "NOT_FOUND" },
        { status: 404 }
      );
    }
  }

  console.error("[API_ERROR]", err instanceof Error ? err.message : "Unknown error");
  return NextResponse.json(
    { error: "An unexpected server error occurred.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}
