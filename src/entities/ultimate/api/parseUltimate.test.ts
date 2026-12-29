import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError } from "../../../shared/api/errors.ts";
import {
  parseCheckoutLinkText,
  parseInvoiceLinkText,
  parseUltimateStatusText,
} from "./parseUltimate.ts";

const status = {
  active: true,
  paidUntil: "2027-01-28T10:00:00Z",
  priceStars: 50,
  cardPrice: { amount: 9900, currency: "RUB" },
  provider: "stars",
  supportUrl: "https://t.me/review_support",
};
const parse = (patch: Record<string, unknown>) =>
  parseUltimateStatusText(JSON.stringify({ ...status, ...patch }));
const link = (url: unknown) => JSON.stringify({ url });

describe("parseUltimate", () => {
  it("reads an active and an empty status", () => {
    assert.deepEqual(parse({}), status);
    const empty = { active: false, paidUntil: null, cardPrice: null, provider: null };
    assert.deepEqual(parse(empty), { ...status, ...empty });
  });

  it("rejects a support URL that is not an https t.me link", () => {
    for (const supportUrl of [
      "javascript:alert(1)",
      "http://t.me/review_support",
      "https://evil.example/review_support",
    ])
      assert.throws(() => parse({ supportUrl }), ApiError);
  });

  it("rejects malformed fields", () => {
    for (const patch of [
      { active: "true" },
      { paidUntil: "tomorrow" },
      { priceStars: 0 },
      { provider: "paypal" },
      { cardPrice: { amount: 99.5, currency: "RUB" } },
    ])
      assert.throws(() => parse(patch), ApiError);
    assert.throws(() => parseUltimateStatusText("<html>"), ApiError);
  });

  it("accepts an invoice link on t.me only", () => {
    const url = "https://t.me/$invoice_abc";
    assert.equal(parseInvoiceLinkText(link(url)), url);
    for (const bad of [
      "https://evil.example/$invoice",
      "https://t.me.evil.example/$invoice",
      "https://t.me:8443/$invoice",
      "https://user@t.me/$invoice",
      "http://t.me/$invoice",
      "javascript:alert(1)",
      null,
    ])
      assert.throws(() => parseInvoiceLinkText(link(bad)), ApiError);
  });

  it("accepts any https checkout page", () => {
    const url = "https://yoomoney.ru/checkout/payments/v2/contract?orderId=1";
    assert.equal(parseCheckoutLinkText(link(url)), url);
    for (const bad of ["http://yoomoney.ru/x", "javascript:alert(1)", "/relative", ""])
      assert.throws(() => parseCheckoutLinkText(link(bad)), ApiError);
  });
});
