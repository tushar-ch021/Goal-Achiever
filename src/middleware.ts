import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session-token";
import { getAppOrigin } from "@/lib/env";

const PROTECTED_PREFIXES = ["/dashboard", "/history", "/library", "/upload", "/study", "/english"];
const AUTH_PAGES = ["/login", "/register"];
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) {
    // Allow non-browser requests or same-origin requests without Origin header,
    // while strictly checking Sec-Fetch-Site when present.
    const fetchSite = req.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
      return false;
    }
    return true;
  }

  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return false;

  try {
    const originUrl = new URL(origin);
    if (originUrl.host === host) return true;
    const configuredOrigin = getAppOrigin();
    if (configuredOrigin && originUrl.origin === configuredOrigin) return true;
    return false;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // CSRF Origin validation for state-changing API routes
  if (pathname.startsWith("/api/") && STATE_CHANGING_METHODS.has(req.method)) {
    if (!isSameOrigin(req)) {
      return NextResponse.json(
        { error: "Cross-origin request rejected.", code: "CSRF_BLOCKED" },
        { status: 403 }
      );
    }
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = AUTH_PAGES.some((page) => pathname === page);

  if (!isProtected && !isAuthPage) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = token ? await verifySessionToken(token) : null;

  if (isProtected && !payload) {
    const loginUrl = new URL("/login", req.url);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthPage && payload) {
    const dashboardUrl = new URL("/dashboard", req.url);
    return NextResponse.redirect(dashboardUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/history/:path*",
    "/library/:path*",
    "/upload/:path*",
    "/study/:path*",
    "/english/:path*",
    "/login",
    "/register",
    "/api/:path*",
  ],
};
