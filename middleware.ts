import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { adminSecurityResponse } from "./lib/admin/adminMiddleware";
import {
  isServerAuthCallbackAllowed,
  type AuthCallbackSearchParams,
} from "./lib/authCallbackAccess";

const intlMiddleware = createMiddleware(routing);

const WELCOME_PATH = /^\/(en|de|it)\/welcome\/?$/;

function searchParamsToAuthCallback(sp: URLSearchParams): AuthCallbackSearchParams {
  return {
    type: sp.get("type") ?? undefined,
    token_hash: sp.get("token_hash") ?? undefined,
    code: sp.get("code") ?? undefined,
    error: sp.get("error") ?? undefined,
    error_description: sp.get("error_description") ?? undefined,
  };
}

/**
 * Block probe URLs like `/auth/callback?type=signup` without a real Supabase payload.
 * Empty query is allowed through so the client can read `#access_token=…` in the hash.
 */
export function shouldMiddlewareRedirectAuthCallback(searchParams: URLSearchParams): boolean {
  if (searchParams.toString() === "") {
    return false;
  }
  return !isServerAuthCallbackAllowed(searchParamsToAuthCallback(searchParams));
}

export default function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Admin console (ADR-116): nonce CSP only; never reaches next-intl or marketing logic.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return adminSecurityResponse(request);
  }

  if (pathname === "/auth/callback") {
    if (shouldMiddlewareRedirectAuthCallback(searchParams)) {
      return NextResponse.redirect(new URL("/en", request.url));
    }
    return NextResponse.next();
  }

  const welcomeMatch = pathname.match(WELCOME_PATH);
  if (welcomeMatch) {
    return NextResponse.redirect(new URL(`/${welcomeMatch[1]}`, request.url));
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: [
    "/",
    "/privacy",
    "/terms",
    "/contact",
    "/(de|en|it)/:path*",
    "/auth/callback",
    "/admin/:path*",
  ],
};
