export const SESSION_COOKIE_NAME = "ga_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const SESSION_ROTATE_THRESHOLD_SECONDS = 60 * 60 * 24; // rotate after 1 day

export interface SessionJwtPayload {
  sid: string;
  uid: string;
  jti: string;
}

const DEV_FALLBACK_SECRET = "dev-only-insecure-session-secret-change-in-env-32b";

function getRawSecret(): string {
  const raw = process.env.SESSION_SECRET?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET environment variable must be configured in production.");
    }
    return DEV_FALLBACK_SECRET;
  }
  if (raw.length < 32 && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be at least 32 characters in production.");
  }
  return raw;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function jsonToBase64Url(obj: unknown): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
}

async function importHmacKey(): Promise<CryptoKey> {
  const secretBytes = new TextEncoder().encode(getRawSecret());
  return crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSessionToken(payload: SessionJwtPayload): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const headerPart = jsonToBase64Url({ alg: "HS256", typ: "JWT" });
  const payloadPart = jsonToBase64Url({
    sid: payload.sid,
    uid: payload.uid,
    jti: payload.jti,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  });

  const signingInput = `${headerPart}.${payloadPart}`;
  const key = await importHmacKey();
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

export async function verifySessionToken(token: string): Promise<SessionJwtPayload | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerPart, payloadPart, sigPart] = parts;
    if (!headerPart || !payloadPart || !sigPart) return null;

    const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(headerPart))) as {
      alg?: string;
    };
    if (header.alg !== "HS256") return null;

    const key = await importHmacKey();
    const signingInput = `${headerPart}.${payloadPart}`;
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlToBytes(sigPart),
      new TextEncoder().encode(signingInput)
    );
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadPart))) as {
      sid?: unknown;
      uid?: unknown;
      jti?: unknown;
      exp?: unknown;
    };

    if (
      typeof payload.sid !== "string" ||
      typeof payload.uid !== "string" ||
      typeof payload.jti !== "string" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    if (payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      sid: payload.sid,
      uid: payload.uid,
      jti: payload.jti,
    };
  } catch {
    return null;
  }
}
