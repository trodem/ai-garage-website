import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DELIVERY_MAX_IDS,
  deliveryLabel,
  isDeliveryProblem,
  isResendEmailId,
  normalizeDeliveryEvent,
} from "./delivery.ts";

test("a resend id is uuid-shaped", () => {
  assert.equal(isResendEmailId("4ef9a417-02e9-4d39-ad75-9611e0fcc33c"), true);
  assert.equal(isResendEmailId("re_pgtap_1"), false);
  assert.equal(isResendEmailId("4ef9a417-02e9-4d39-ad75-9611e0fcc33"), false);
  assert.equal(isResendEmailId(""), false);
});

test("delivery events are whitelisted, case-insensitively", () => {
  assert.equal(normalizeDeliveryEvent("Delivered"), "delivered");
  assert.equal(normalizeDeliveryEvent(" bounced "), "bounced");
  assert.equal(normalizeDeliveryEvent("teleported"), null);
  assert.equal(normalizeDeliveryEvent(null), null);
  assert.equal(normalizeDeliveryEvent(42), null);
});

test("labels render the event without a fake fallback", () => {
  assert.equal(deliveryLabel("delivered"), "Delivered");
  assert.equal(deliveryLabel("delivery_delayed"), "Delivery delayed");
  assert.equal(deliveryLabel(null), "—");
});

test("problem events are the ones that did not arrive as hoped", () => {
  assert.equal(isDeliveryProblem("bounced"), true);
  assert.equal(isDeliveryProblem("complained"), true);
  assert.equal(isDeliveryProblem("failed"), true);
  assert.equal(isDeliveryProblem("delivery_delayed"), true);
  assert.equal(isDeliveryProblem("delivered"), false);
  assert.equal(isDeliveryProblem(null), false);
});

test("one refresh caps at 25 ids", () => {
  assert.equal(DELIVERY_MAX_IDS, 25);
});
