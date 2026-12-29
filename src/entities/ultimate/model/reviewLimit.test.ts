import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewBodyLimit } from "./reviewLimit.ts";
import type { UltimateStatus } from "./types.ts";

const status = (active: boolean): UltimateStatus => ({
  active,
  paidUntil: null,
  priceStars: 50,
  cardPrice: null,
  provider: null,
  supportUrl: "https://t.me/support",
});

test("only a known inactive status gets the ordinary review limit", () => {
  assert.equal(reviewBodyLimit(undefined), 50_000);
  assert.equal(reviewBodyLimit(status(true)), 50_000);
  assert.equal(reviewBodyLimit(status(false)), 20_000);
});
