import { NextResponse, type NextRequest } from "next/server";
import { buildAdminCsp } from "./csp";

function originOf(url: string | undefined): string {
  if (!url) {
    return "";
  }
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

/**
 * Security headers for `/admin/*` pages (ADR-116): a per-request nonce CSP.
 * The nonce travels to the layout through the `x-nonce` REQUEST header; Next.js also reads the
 * CSP from the request headers to nonce its own inline bootstrap scripts.
 * The branch in `middleware.ts` returns this before any marketing / next-intl logic runs.
 */
export function adminSecurityResponse(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";

  const csp = buildAdminCsp({
    nonce,
    supabaseOrigin: originOf(process.env.NEXT_PUBLIC_SUPABASE_URL),
    isDev: process.env.NODE_ENV !== "production",
    upgradeInsecureRequests: isHttps,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}
