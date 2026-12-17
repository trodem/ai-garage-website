import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_EMAIL_HOURLY_CAP, ADMIN_EMAIL_RETRY_AFTER_SECONDS } from "./limits.ts";

test("hourly email cap constant is 20", () => {
  assert.equal(ADMIN_EMAIL_HOURLY_CAP, 20);
});

test("email cap retry header is 3600 seconds", () => {
  assert.equal(ADMIN_EMAIL_RETRY_AFTER_SECONDS, 3600);
});
