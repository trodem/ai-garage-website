import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ABSOLUTE_SECONDS,
  IDLE_SECONDS,
  isSessionWithinDeadline,
} from "./sessionDeadline.ts";

const startedAt = 1_700_000_000;

test("exact 12 hours is expired", () => {
  const now = startedAt + ABSOLUTE_SECONDS;
  assert.equal(isSessionWithinDeadline({ started_at: startedAt, last_active_at: now }, now), false);
});

test("one second under 12 hours is valid", () => {
  const now = startedAt + ABSOLUTE_SECONDS - 1;
  assert.equal(isSessionWithinDeadline({ started_at: startedAt, last_active_at: now }, now), true);
});

test("exact 30 minutes idle is expired", () => {
  const now = startedAt + IDLE_SECONDS;
  assert.equal(
    isSessionWithinDeadline({ started_at: startedAt, last_active_at: startedAt }, now),
    false,
  );
});

test("one second under 30 minutes idle is valid", () => {
  const now = startedAt + IDLE_SECONDS - 1;
  assert.equal(
    isSessionWithinDeadline({ started_at: startedAt, last_active_at: startedAt }, now),
    true,
  );
});

test("missing started_at is expired", () => {
  assert.equal(isSessionWithinDeadline({ last_active_at: startedAt }, startedAt + 1), false);
});
