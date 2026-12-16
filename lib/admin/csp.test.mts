import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdminCsp } from "./csp.ts";

const SUPABASE = "https://inkbjwavlxiiptvhnelc.supabase.co";

function directive(csp: string, name: string): string {
  const found = csp.split("; ").find((part) => part.startsWith(`${name} `));
  assert.ok(found, `directive ${name} missing in: ${csp}`);
  return found;
}

const prod = buildAdminCsp({ nonce: "abc123", supabaseOrigin: SUPABASE, isDev: false });

test("script-src is nonce-based with strict-dynamic and no unsafe keywords in production", () => {
  const script = directive(prod, "script-src");
  assert.ok(script.includes("'nonce-abc123'"));
  assert.ok(script.includes("'strict-dynamic'"));
  assert.equal(script.includes("'unsafe-inline'"), false);
  assert.equal(script.includes("'unsafe-eval'"), false);
});

test("unsafe-eval is allowed only in development", () => {
  const dev = buildAdminCsp({ nonce: "n", supabaseOrigin: SUPABASE, isDev: true });
  assert.ok(directive(dev, "script-src").includes("'unsafe-eval'"));
  assert.equal(directive(dev, "script-src").includes("'unsafe-inline'"), false);
});

test("framing, plugins and base are locked down", () => {
  assert.ok(prod.includes("frame-ancestors 'none'"));
  assert.ok(prod.includes("object-src 'none'"));
  assert.ok(prod.includes("base-uri 'self'"));
  assert.ok(prod.includes("form-action 'self'"));
});

test("Supabase and Turnstile origins are allowed where needed", () => {
  assert.ok(directive(prod, "connect-src").includes(SUPABASE));
  assert.ok(directive(prod, "connect-src").includes("https://challenges.cloudflare.com"));
  assert.ok(directive(prod, "script-src").includes("https://challenges.cloudflare.com"));
  assert.ok(directive(prod, "frame-src").includes("https://challenges.cloudflare.com"));
});

test("TOTP QR data URIs are allowed as images", () => {
  assert.ok(directive(prod, "img-src").includes("data:"));
});

test("a missing Supabase origin does not leave an empty token behind", () => {
  const csp = buildAdminCsp({ nonce: "n", supabaseOrigin: "", isDev: false });
  assert.equal(directive(csp, "connect-src"), "connect-src 'self' https://challenges.cloudflare.com");
});

test("upgrade-insecure-requests is added only for https requests in production", () => {
  assert.equal(prod.includes("upgrade-insecure-requests"), false);
  const https = buildAdminCsp({
    nonce: "n",
    supabaseOrigin: SUPABASE,
    isDev: false,
    upgradeInsecureRequests: true,
  });
  assert.ok(https.includes("upgrade-insecure-requests"));
  const dev = buildAdminCsp({
    nonce: "n",
    supabaseOrigin: SUPABASE,
    isDev: true,
    upgradeInsecureRequests: true,
  });
  assert.equal(dev.includes("upgrade-insecure-requests"), false);
});
