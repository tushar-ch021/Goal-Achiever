import crypto from "crypto";
import { cache } from "react";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import {
  SESSION_COOKIE_NAME,
  SESSION_ROTATE_THRESHOLD_SECONDS,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
} from "./session-token";
import { HttpError } from "./errors";

const BCRYPT_COST = 12;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  timezone: string;
  sessionId: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function generateOpaqueId(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function getCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const opaqueSecret = generateOpaqueId();
  const tokenHash = hashToken(opaqueSecret);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      lastRotatedAt: now,
    },
  });

  const token = await signSessionToken({
    sid: session.id,
    uid: userId,
    jti: opaqueSecret,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, getCookieOptions(expiresAt));

  return { token, expiresAt };
}

export async function getSessionUser(options?: { rotate?: boolean }): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          timezone: true,
        },
      },
    },
  });

  if (!session || session.userId !== payload.uid) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  const expectedHash = hashToken(payload.jti);
  const actualBuf = Buffer.from(session.tokenHash, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }

  // Rotate token if older than threshold (only when writable cookie context is requested)
  if (options?.rotate !== false) {
    const ageMs = Date.now() - session.lastRotatedAt.getTime();
    if (ageMs >= SESSION_ROTATE_THRESHOLD_SECONDS * 1000) {
      const nextOpaque = generateOpaqueId();
      const nextExpiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
      try {
        await prisma.session.update({
          where: { id: session.id },
          data: {
            tokenHash: hashToken(nextOpaque),
            expiresAt: nextExpiresAt,
            lastRotatedAt: new Date(),
          },
        });
        const nextToken = await signSessionToken({
          sid: session.id,
          uid: session.userId,
          jti: nextOpaque,
        });
        cookieStore.set(SESSION_COOKIE_NAME, nextToken, getCookieOptions(nextExpiresAt));
      } catch {
        // Ignore rotation failures in read-only RSC contexts
      }
    }
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    timezone: session.user.timezone,
    sessionId: session.id,
  };
}

export async function requireApiUser(): Promise<AuthenticatedUser> {
  const user = await getSessionUser({ rotate: true });
  if (!user) {
    throw new HttpError(401, "Authentication required.");
  }
  return user;
}

// Deduplicate session DB lookups across layout.tsx + page.tsx within one RSC request.
const getCachedPageSessionUser = cache(async () => getSessionUser({ rotate: false }));

export async function requirePageUser(): Promise<AuthenticatedUser> {
  const user = await getCachedPageSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const payload = await verifySessionToken(token);
    if (payload) {
      await prisma.session.deleteMany({
        where: { id: payload.sid, userId: payload.uid },
      });
    }
  }
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function cleanupExpiredSessions(): Promise<void> {
  await prisma.session.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
}
