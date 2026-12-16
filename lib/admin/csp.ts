/**
 * Content-Security-Policy for the admin console pages (`/admin/*`), built per request
 * in middleware so scripts can be nonce-based (no `'unsafe-inline'` for scripts).
 *
 * Pure and import-free on purpose (unit-tested with `node --test`).
 */

export interface AdminCspOptions {
  /** Per-request nonce; also forwarded to the layout through the `x-nonce` request header. */
  nonce: string;
  /** Origin of `NEXT_PUBLIC_SUPABASE_URL` (for browser auth + MFA calls), e.g. `https://x.supabase.co`. */
  supabaseOrigin: string;
  /** Next dev needs `'unsafe-eval'` and a websocket; never in production. */
  isDev: boolean;
  /** Only when the request came over HTTPS (it would break `http://localhost` runs). */
  upgradeInsecureRequests?: boolean;
}

const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

export function buildAdminCsp(options: AdminCspOptions): string {
  const { nonce, supabaseOrigin, isDev, upgradeInsecureRequests } = options;

  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    TURNSTILE_ORIGIN,
    ...(isDev ? ["'unsafe-eval'"] : []),
  ];

  const connectSrc = [
    "'self'",
    ...(supabaseOrigin ? [supabaseOrigin] : []),
    TURNSTILE_ORIGIN,
    ...(isDev ? ["ws://localhost:*", "ws://127.0.0.1:*"] : []),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    // React/Next inline style attributes cannot carry a nonce; inline styles cannot run script.
    "style-src 'self' 'unsafe-inline'",
    // `data:` is for the TOTP QR code (an SVG data URI).
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    `frame-src ${TURNSTILE_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  if (upgradeInsecureRequests && !isDev) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}
