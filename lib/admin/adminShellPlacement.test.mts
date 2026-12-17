import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const websiteRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(relativePath: string): string {
  return readFileSync(join(websiteRoot, relativePath), "utf8");
}

const consolePages = [
  "app/admin/(console)/page.tsx",
  "app/admin/(console)/users/page.tsx",
  "app/admin/(console)/emails/page.tsx",
  "app/admin/(console)/users/[id]/page.tsx",
] as const;

const oldPages = [
  "app/admin/page.tsx",
  "app/admin/users/page.tsx",
  "app/admin/emails/page.tsx",
  "app/admin/users/[id]/page.tsx",
] as const;

test("console layout mounts AdminShell around children", () => {
  const layout = read("app/admin/(console)/layout.tsx");
  assert.equal(layout.includes("AdminShell"), true);
  assert.equal(layout.includes("{children}"), true);
});

test("document layout and login page do not mount AdminShell", () => {
  assert.equal(read("app/admin/layout.tsx").includes("AdminShell"), false);
  const login = read("app/admin/login/page.tsx");
  assert.equal(login.includes("AdminShell"), false);
  assert.equal(login.split("<AdminLoginForm").length - 1, 1);
});

test("console pages render their view without a nested shell", () => {
  for (const page of consolePages) {
    assert.equal(read(page).includes("AdminShell"), false, page);
  }
});

test("the old per-page shells are gone", () => {
  for (const page of oldPages) {
    assert.equal(existsSync(join(websiteRoot, page)), false, page);
  }
});

test("AdminShell still gates access once and does not watch the path", () => {
  const shell = read("components/admin/AdminShell.tsx");
  assert.equal(shell.includes("clearSession"), true);
  assert.equal(shell.includes('statusRef.current !== "ready"'), true);
  assert.equal(shell.includes("usePathname"), false);
});
