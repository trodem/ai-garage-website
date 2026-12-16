import assert from "node:assert/strict";
import { test } from "node:test";
import { validateAdminPassword } from "./passwordPolicy.ts";

// 14 chars: upper, lower, digit, symbol.
const VALID_14 = "Abcdefghij1!kl";

function problems(password: string, email?: string): string[] {
  const result = validateAdminPassword(password, email);
  return result.ok ? [] : result.problems;
}

test("a 14-character password with all four classes passes", () => {
  assert.equal(VALID_14.length, 14);
  assert.deepEqual(validateAdminPassword(VALID_14), { ok: true });
});

test("13 characters is rejected, 14 is accepted", () => {
  const thirteen = VALID_14.slice(0, 13);
  assert.equal(thirteen.length, 13);
  assert.ok(problems(thirteen).some((p) => p.includes("14 characters")));
  assert.equal(validateAdminPassword(VALID_14).ok, true);
});

test("each missing class is reported", () => {
  assert.ok(problems("ABCDEFGHIJ1!KL").some((p) => p.includes("lowercase")));
  assert.ok(problems("abcdefghij1!kl").some((p) => p.includes("uppercase")));
  assert.ok(problems("Abcdefghijk!lm").some((p) => p.includes("digit")));
  assert.ok(problems("Abcdefghij12kl").some((p) => p.includes("symbol")));
});

test("any non-alphanumeric character counts as a symbol", () => {
  for (const symbol of ["!", "#", "-", "_", " ", "€", "~"]) {
    assert.equal(
      validateAdminPassword(`Abcdefghij1${symbol}kl`).ok,
      true,
      `symbol: ${JSON.stringify(symbol)}`,
    );
  }
});

test("72 bytes is accepted and 73 is rejected", () => {
  const base = "Aa1!";
  const seventyTwo = base + "x".repeat(72 - base.length);
  const seventyThree = seventyTwo + "x";
  assert.equal(seventyTwo.length, 72);
  assert.equal(validateAdminPassword(seventyTwo).ok, true);
  assert.ok(problems(seventyThree).some((p) => p.includes("72 bytes")));
});

test("the limit is counted in bytes, not characters", () => {
  // 25 euro signs = 75 bytes but only 25 characters.
  const multibyte = "Aa1" + "€".repeat(24);
  assert.ok(problems(multibyte).some((p) => p.includes("72 bytes")));
});

test("a password containing the email name is rejected", () => {
  const email = "gariqconsole@example.com";
  assert.ok(
    problems("Xx1!GariqConsole99", email).some((p) => p.includes("email name")),
  );
  assert.equal(validateAdminPassword("Xx1!Totally-Different", email).ok, true);
});

test("a very short email name does not trigger the email rule", () => {
  assert.equal(validateAdminPassword("Ab1!Abcdefghijk", "ab@example.com").ok, true);
});

test("an empty password reports every problem", () => {
  const list = problems("");
  assert.ok(list.length >= 5);
});
