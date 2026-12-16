import assert from "node:assert/strict";
import { test } from "node:test";
import { meetsAal2, readAuthAssurance } from "./assurance.ts";

function b64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function makeToken(payload: unknown): string {
  return `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.signature`;
}

test("aal2 with a totp amr entry meets the requirement", () => {
  const token = makeToken({
    aal: "aal2",
    amr: [
      { method: "totp", timestamp: 2 },
      { method: "password", timestamp: 1 },
    ],
  });
  const assurance = readAuthAssurance(token);
  assert.deepEqual(assurance, { aal: "aal2", hasTotp: true });
  assert.equal(meetsAal2(assurance), true);
});

test("aal1 (password only) does not meet the requirement", () => {
  const token = makeToken({
    aal: "aal1",
    amr: [{ method: "password", timestamp: 1 }],
  });
  const assurance = readAuthAssurance(token);
  assert.deepEqual(assurance, { aal: "aal1", hasTotp: false });
  assert.equal(meetsAal2(assurance), false);
});

test("aal2 without a totp amr entry does not meet the requirement", () => {
  const token = makeToken({
    aal: "aal2",
    amr: [{ method: "password", timestamp: 1 }],
  });
  assert.equal(meetsAal2(readAuthAssurance(token)), false);
});

test("a totp amr entry with aal1 does not meet the requirement", () => {
  const token = makeToken({ aal: "aal1", amr: [{ method: "totp", timestamp: 1 }] });
  assert.equal(meetsAal2(readAuthAssurance(token)), false);
});

test("string amr entries are understood", () => {
  const token = makeToken({ aal: "aal2", amr: ["password", "totp"] });
  assert.equal(meetsAal2(readAuthAssurance(token)), true);
});

test("missing claims yield a null assurance", () => {
  const assurance = readAuthAssurance(makeToken({ sub: "abc" }));
  assert.deepEqual(assurance, { aal: null, hasTotp: false });
  assert.equal(meetsAal2(assurance), false);
});

test("unknown aal values are ignored", () => {
  const assurance = readAuthAssurance(makeToken({ aal: "aal3", amr: [] }));
  assert.equal(assurance.aal, null);
});

test("amr that is not an array is ignored", () => {
  const assurance = readAuthAssurance(makeToken({ aal: "aal2", amr: "totp" }));
  assert.deepEqual(assurance, { aal: "aal2", hasTotp: false });
});

test("malformed tokens never throw and never grant assurance", () => {
  for (const bad of [
    "",
    "not-a-jwt",
    "a.b",
    "a.b.c.d",
    "a..c",
    "a.%%%.c",
    `a.${Buffer.from("not json").toString("base64url")}.c`,
    `a.${b64url("a string")}.c`,
    `a.${b64url(null)}.c`,
  ]) {
    const assurance = readAuthAssurance(bad);
    assert.deepEqual(assurance, { aal: null, hasTotp: false }, `token: ${bad}`);
    assert.equal(meetsAal2(assurance), false);
  }
});

test("base64url payloads without padding and with url-safe characters decode", () => {
  // A payload whose base64 contains '-' / '_' once url-encoded.
  const payload = { aal: "aal2", amr: [{ method: "totp" }], note: "???>>>~~~" };
  const encoded = b64url(payload);
  assert.equal(encoded.includes("="), false);
  assert.equal(meetsAal2(readAuthAssurance(`h.${encoded}.s`)), true);
});
