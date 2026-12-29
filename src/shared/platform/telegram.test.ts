import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createTelegramAdapter, isInsideTelegram } from "./telegram.ts";

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

function adapter(webApp: object) {
  Object.assign(globalThis, {
    window: { Telegram: { WebApp: { initData: "test", ...webApp } } },
  });
  return createTelegramAdapter();
}

test("invoices open only in a client that supports them", async () => {
  const openInvoice = (url: string, done: (status: string) => void) => done(url);
  // The SDK always has the method and throws in clients older than 6.1.
  const old = adapter({ openInvoice, isVersionAtLeast: () => false });
  assert.equal(old?.openInvoice, undefined);
  assert.equal(adapter({})?.openInvoice, undefined);

  const isVersionAtLeast = (version: string) => version === "6.1";
  assert.equal(
    await adapter({ openInvoice, isVersionAtLeast })?.openInvoice?.("paid"),
    "paid",
  );
  const broken = () => {
    throw new Error("WebAppInvoiceOpened");
  };
  await assert.rejects(
    async () => adapter({ openInvoice: broken, isVersionAtLeast })?.openInvoice?.("x"),
    /WebAppInvoiceOpened/,
  );
});

test("the Mini App is recognised without its SDK", () => {
  assert.equal(isInsideTelegram(), false);
  Object.assign(globalThis, { window: {} });
  assert.equal(isInsideTelegram(), false);
  Object.assign(globalThis, { window: { __reviewTelegramSdk: Promise.resolve() } });
  assert.equal(isInsideTelegram(), true);
  assert.equal(createTelegramAdapter(), null);
  adapter({});
  assert.equal(isInsideTelegram(), true);
});

test("the Mini App is recognised by the flag of its tab", () => {
  const open = (getItem: (key: string) => string | null) =>
    Object.assign(globalThis, { window: { sessionStorage: { getItem } } });
  open((key) => (key === "review.telegram.miniapp" ? "1" : null));
  assert.equal(isInsideTelegram(), true);
  assert.equal(createTelegramAdapter(), null);
  open(() => null);
  assert.equal(isInsideTelegram(), false);
  open(() => {
    throw new Error("blocked");
  });
  assert.equal(isInsideTelegram(), false);
});
