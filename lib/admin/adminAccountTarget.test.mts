import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assertAdminAccountTarget } from "./adminAccountTarget.ts";

const scriptSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../../scripts/admin-account.mts"),
  "utf8",
);

test("the production host is accepted", () => {
  assert.equal(
    assertAdminAccountTarget("https://inkbjwavlxiiptvhnelc.supabase.co"),
    "production",
  );
});

test("another supabase host is rejected", () => {
  assert.throws(() => assertAdminAccountTarget("https://otherproject.supabase.co"));
});

test("local http and https on any port are accepted", () => {
  assert.equal(assertAdminAccountTarget("http://127.0.0.1:54321"), "local");
  assert.equal(assertAdminAccountTarget("https://localhost:8443"), "local");
});

test("the script confirms production without printing the ref", () => {
  assert.ok(scriptSource.includes("Type the production project ref to continue: "));
  assert.equal(scriptSource.includes("Type the project ref (${"), false);
  assert.ok(scriptSource.includes("AbortSignal.timeout(10_000)"));
  assert.ok(scriptSource.includes("/auth/v1/admin/users/"));
  assert.ok(scriptSource.includes("/logout?scope=global"));
});
