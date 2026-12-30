import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";

const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  localStorage: dom.window.localStorage,
  sessionStorage: dom.window.sessionStorage,
  HTMLElement: dom.window.HTMLElement,
  Image: dom.window.Image,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const load = (path) => vite.ssrLoadModule(path);
const promo = await load("/src/features/promote-ultimate/index.ts");
const { acceptAccessToken } = await load("/src/features/auth/model/authController.ts");

const status = (active) => ({
  active,
  paidUntil: active ? new Date(Date.now() + 86_400_000).toISOString() : null,
  priceStars: 50,
  cardPrice: null,
  provider: active ? "stars" : null,
  supportUrl: "https://t.me/review_support",
});
let answer;
let asked = 0;
globalThis.fetch = async (url) => {
  if (new URL(url).pathname === "/v1/profile")
    return Response.json({
      id: "11111111-1111-4111-8111-111111111111",
      telegramId: 123,
      username: "test",
      firstName: "Test",
      lastName: "",
      languageCode: "ru",
      isPremium: false,
      needsOnboarding: false,
    });
  asked++;
  return answer ? Response.json(answer) : new Response("{}", { status: 503 });
};
const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

async function withPromos(next, run) {
  answer = next;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRoot(document.getElementById("root"));
  const h = React.createElement;
  await act(async () =>
    root.render(
      h(
        QueryClientProvider,
        { client },
        h(
          MemoryRouter,
          null,
          h(promo.UltimatePill),
          h(promo.UltimateCard),
          h(promo.UltimateStrip),
          h(promo.UltimateShopBanner, { count: 26 }),
        ),
      ),
    ),
  );
  await flush();
  try {
    await run(document.getElementById("root"));
  } finally {
    await act(async () => root.unmount());
    client.clear();
  }
}

try {
  await test("a guest sees no offers, and nothing is asked for them", async () => {
    await withPromos(status(false), async (page) => assert.equal(page.innerHTML, ""));
    assert.equal(asked, 0);
  });

  await act(async () =>
    acceptAccessToken("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2ln"),
  );
  await flush();

  await test("a subscriber and an unknown status mean no offers", async () => {
    for (const next of [status(true), null])
      await withPromos(next, async (page) => assert.equal(page.innerHTML, ""));
  });

  await test("without a subscription every offer leads to its page", async () => {
    await withPromos(status(false), async (page) => {
      const links = [...page.querySelectorAll("a")];
      assert.equal(links.length, 4);
      assert.ok(links.every((link) => link.getAttribute("href") === "/ultimate"));
      assert.match(page.textContent, /@test/);
      assert.match(page.textContent, /26 предметов Ultimate/);
    });
  });

  await test("a closed card does not come back, the other offers stay", async () => {
    await withPromos(status(false), async (page) => {
      await act(async () => page.querySelector("button").click());
      assert.doesNotMatch(page.textContent, /@test/);
    });
    await withPromos(status(false), async (page) => {
      assert.doesNotMatch(page.textContent, /@test/);
      assert.equal(page.querySelectorAll("a").length, 3);
    });
  });
} finally {
  await vite.close();
}
