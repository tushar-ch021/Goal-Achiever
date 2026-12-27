import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cleanupExpiredSessions, createSession, verifyPassword } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/errors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validators";

// Constant-time fallback hash (bcrypt cost 12 of an unreachable value) to avoid user-enumeration timing leaks.
const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO0w2vZ5qY6y9yH9z8vZ5qY6y9yH9z8vW";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit(`auth:login:ip:${ip}`, 20, 15 * 60_000);
    if (!ipLimit.allowed) {
      throw new HttpError(429, "Too many sign-in attempts. Please wait before retrying.");
    }

    const body = await req.json();
    const parsed = loginSchema.parse(body);

    const emailLimit = checkRateLimit(`auth:login:email:${parsed.email}`, 10, 15 * 60_000);
    if (!emailLimit.allowed) {
      throw new HttpError(429, "Too many sign-in attempts for this account. Try again later.");
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.email },
      select: {
        id: true,
        name: true,
        email: true,
        timezone: true,
        passwordHash: true,
      },
    });

    const isValid = await verifyPassword(parsed.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !isValid) {
      throw new HttpError(401, "Invalid email or password.");
    }

    await createSession(user.id);
    // Best-effort opportunistic cleanup
    cleanupExpiredSessions().catch(() => {});

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        timezone: user.timezone,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
