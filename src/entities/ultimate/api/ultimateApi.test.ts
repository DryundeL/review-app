import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ApiError } from "../../../shared/api/errors.ts";
import { createCardCheckout, createStarsInvoice, fetchUltimate } from "./ultimateApi.ts";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function answer(body: unknown, status = 200) {
  const calls: string[] = [];
  globalThis.fetch = async (input, init) => {
    calls.push(`${init?.method} ${new URL(String(input)).pathname}`);
    return Response.json(body, { status });
  };
  return calls;
}

test("calls the billing endpoints", async () => {
  let calls = answer({
    active: false,
    paidUntil: null,
    priceStars: 50,
    cardPrice: null,
    provider: null,
    supportUrl: "https://t.me/review_support",
  });
  assert.equal((await fetchUltimate()).active, false);
  assert.deepEqual(calls, ["GET /v1/billing/ultimate"]);

  calls = answer({ url: "https://t.me/$abc" });
  assert.equal(await createStarsInvoice(), "https://t.me/$abc");
  assert.deepEqual(calls, ["POST /v1/billing/ultimate/invoice"]);

  calls = answer({ url: "https://pay.example/1" });
  assert.equal(await createCardCheckout(), "https://pay.example/1");
  assert.deepEqual(calls, ["POST /v1/billing/ultimate/checkout"]);
});

test("keeps the error code and does not repeat a rate limited purchase", async () => {
  for (const [status, code] of [
    [409, "ALREADY_ACTIVE"],
    [429, "RATE_LIMITED"],
    [503, "UNAVAILABLE"],
  ] as const) {
    for (const create of [createStarsInvoice, createCardCheckout]) {
      const calls = answer({ error: { code, message: "no" } }, status);
      await assert.rejects(
        create(),
        (error: unknown) =>
          error instanceof ApiError && error.status === status && error.code === code,
      );
      assert.equal(calls.length, 1);
    }
  }
});
