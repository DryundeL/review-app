import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const dom = new JSDOM('<div id="root"></div>', {
  url: "http://localhost/search",
  pretendToBeVisual: true,
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  NodeFilter: dom.window.NodeFilter,
  Image: dom.window.Image,
  CustomEvent: dom.window.CustomEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  IS_REACT_ACT_ENVIRONMENT: true,
});
window.matchMedia = () => ({
  matches: true,
  addEventListener() {},
  removeEventListener() {},
});
// After the DOM: React looks for it once, on import, and otherwise misses typed text.
const { createRoot } = await import("react-dom/client");

const vite = await createServer({
  configFile: false,
  esbuild: { jsx: "automatic" },
  ssr: { resolve: { externalConditions: ["node", "module-sync"] } },
  resolve: { alias: { "@/features/auth": "/test-auth", "@": resolve("src") } },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  plugins: [
    {
      name: "title-auth",
      enforce: "pre",
      resolveId: (id) => (id === "/test-auth" ? "\0test-auth" : undefined),
      load: (id) =>
        id === "\0test-auth"
          ? `const person = { phase: "authenticated", profile: { id: "me" } };
             const guest = { phase: "guest", profile: null };
             export const useAuthSession = () => (globalThis.testGuest ? guest : person);
             export const currentAccountId = () => null;`
          : undefined,
    },
  ],
});
const originalFetch = globalThis.fetch;
const LINK = "https://ru.wikipedia.org/wiki/Brother";
const LINE = "Нет нужного? Добавить по ссылке";
const id = (n) => `33333333-3333-4333-8333-${String(n).padStart(12, "0")}`;
const media = (n, title) => ({
  id: id(n),
  title,
  type: "movie",
  info: { releaseStatus: "completed", releaseYear: 1997 },
});
const candidate = {
  title: "Брат",
  originalTitle: "Brother",
  type: "movie",
  releaseYear: 1997,
  countries: ["RU"],
  source: { kind: "wikipedia", url: LINK },
};
const found = (value) =>
  Response.json({ existing: null, candidate: null, similar: [], ...value });
const refused = (status, code, reason) =>
  Response.json(
    { error: { code, message: "no", details: { field: "url", reason } } },
    { status, headers: { "Retry-After": "60" } },
  );

const until = async (ready) => {
  for (let i = 0; i < 250 && !ready(); i++)
    await act(async () => new Promise((done) => setTimeout(done, 20)));
  assert.ok(ready(), `${ready} in ${document.body.textContent}`);
};
const text = () => document.body.textContent;
const button = (label) =>
  [...document.querySelectorAll("button")].find((node) => node.textContent === label);
const dialog = () => document.querySelector('[role="dialog"]');
const field = () => dialog()?.querySelector("input");
const click = (node) => act(async () => node.click());
async function type(node, value) {
  const { set } = Object.getOwnPropertyDescriptor(
    dom.window.HTMLInputElement.prototype,
    "value",
  );
  await act(async () => {
    set.call(node, value);
    node.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}
async function find(link = LINK) {
  await until(() => button(LINE));
  await click(button(LINE));
  await until(field);
  await type(field(), link);
  await click(button("Найти"));
}

try {
  const { SearchPage } = await vite.ssrLoadModule("/src/pages/SearchPage/index.ts");
  const { CreateReviewPage } = await vite.ssrLoadModule(
    "/src/pages/CreateReviewPage/index.ts",
  );

  /** A page over a small API: `lookup` and `add` answer the two requests about a link. */
  async function page(options, run) {
    const { path = "/search?q=brat", guest = false, active = true, hits = [] } = options;
    const api = { sent: [], where: "" };
    globalThis.testGuest = guest;
    globalThis.fetch = async (input, init) => {
      const { pathname } = new URL(input, "http://localhost");
      if (init?.method === "POST") {
        api.sent.push([pathname, JSON.parse(init.body)]);
        const answer = pathname.endsWith("/lookup") ? options.lookup : options.add;
        return answer();
      }
      if (pathname === "/v1/billing/ultimate")
        return Response.json({
          active,
          paidUntil: null,
          priceStars: 50,
          cardPrice: null,
          provider: null,
          supportUrl: "https://t.me/review_support",
        });
      if (pathname === "/v1/search")
        return Response.json({ users: [], reviews: [], mediaObjects: hits });
      if (pathname.endsWith("/draft") || pathname.includes("/reviews/"))
        return refused(404, "NOT_FOUND");
      return Response.json({ items: [] });
    };
    const Where = () => {
      const { pathname } = useLocation();
      api.where = pathname;
      return null;
    };
    const root = createRoot(document.getElementById("root"));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
    });
    const e = React.createElement;
    try {
      await act(async () =>
        root.render(
          e(
            QueryClientProvider,
            { client },
            e(
              MemoryRouter,
              { initialEntries: [path] },
              e(Where),
              e(
                Routes,
                null,
                e(Route, { path: "/search", element: e(SearchPage) }),
                e(Route, { path: "/create", element: e(CreateReviewPage) }),
                e(Route, { path: "*", element: null }),
              ),
            ),
          ),
        ),
      );
      await run(api);
    } finally {
      await act(async () => root.unmount());
      client.clear();
      globalThis.fetch = originalFetch;
    }
  }

  await test("a found title is shown with its source and added once", async () => {
    let answer;
    const add = () => new Promise((done) => (answer = done));
    await page({ lookup: () => found({ candidate }), add }, async (api) => {
      await until(() => text().includes("Ничего не найдено"));
      await find();
      await until(() => button("Добавить в каталог"));
      assert.equal(document.activeElement, dialog().querySelector(".add-title"));
      assert.match(dialog().textContent, /Брат.*Brother.*Фильм · 1997 · Россия/);
      const source = dialog().querySelector("a");
      assert.equal(source.href, LINK);
      assert.equal(source.rel, "noopener noreferrer nofollow");
      assert.match(source.textContent, /Википедия/);
      await act(async () => {
        button("Добавить в каталог").click();
        button("Добавить в каталог").click();
      });
      await act(async () => answer(Response.json(media(1, "Брат"), { status: 201 })));
      await until(() => api.where === `/media-objects/movie/${id(1)}`);
      assert.deepEqual(api.sent, [
        ["/v1/media-objects/lookup", { url: LINK }],
        ["/v1/media-objects", { url: LINK }],
      ]);
    });
  });

  await test("the line is shown under found titles too", async () => {
    const hits = [{ id: id(5), title: "Брат 2", type: "movie" }];
    await page({ hits }, async () => {
      await until(() => text().includes("Брат 2"));
      assert.ok(button(LINE));
    });
  });

  for (const guest of [true, false])
    await test(`${guest ? "a guest" : "no subscription"}: a way to Ultimate, no window`, async () => {
      await page({ guest, active: false }, async () => {
        await until(() => document.querySelector(".ultimate-note a"));
        assert.equal(
          document.querySelector(".ultimate-note a").getAttribute("href"),
          "/ultimate",
        );
        assert.equal(button(LINE), undefined);
      });
    });

  await test("closing the window during a look-up opens nothing later", async () => {
    let answer;
    const lookup = () => new Promise((done) => (answer = done));
    await page({ lookup }, async (api) => {
      await find();
      await click(document.querySelector('[aria-label="Закрыть"]'));
      await until(() => !dialog());
      await act(async () => answer(found({ existing: media(1, "Брат") })));
      await click(button(LINE));
      await until(field);
      assert.equal(field().value, "");
      assert.doesNotMatch(dialog().textContent, /Уже есть в каталоге/);
      assert.equal(api.where, "/search");
    });
  });

  await test("the title on the card is added, not a link typed meanwhile", async () => {
    let answer;
    const lookup = () => new Promise((done) => (answer = done));
    const add = () => Response.json(media(1, "Брат"), { status: 201 });
    await page({ lookup, add }, async (api) => {
      await find();
      await type(field(), "https://store.steampowered.com/app/620/");
      await act(async () => answer(found({ candidate })));
      await until(() => button("Добавить в каталог"));
      await click(button("Добавить в каталог"));
      await until(() => api.sent.length === 2);
      assert.deepEqual(api.sent[1], ["/v1/media-objects", { url: LINK }]);
    });
  });

  await test("a title of the catalog is opened, not added", async () => {
    const lookup = () => found({ existing: media(1, "Брат") });
    await page({ lookup }, async (api) => {
      await find();
      await until(() => dialog().textContent.includes("Уже есть в каталоге"));
      assert.equal(button("Добавить в каталог"), undefined);
      await click(button("Открыть"));
      await until(() => api.where === `/media-objects/movie/${id(1)}`);
      assert.equal(api.sent.length, 1);
    });
  });

  await test("a title of the same name is offered, adding stays", async () => {
    const lookup = () => found({ candidate, similar: [media(2, "Брат")] });
    await page({ lookup }, async (api) => {
      await find();
      await until(() => dialog().textContent.includes("Может быть, это оно?"));
      assert.ok(button("Добавить в каталог"));
      await click(button("Открыть"));
      await until(() => api.where === `/media-objects/movie/${id(2)}`);
    });
  });

  await test("a refusal is announced, the link stays and has the focus", async () => {
    const lookup = () => refused(422, "VALIDATION_ERROR", "not_a_title");
    await page({ lookup }, async (api) => {
      await find();
      await until(() => dialog().querySelector('[role="alert"]'));
      assert.equal(field().value, LINK);
      assert.equal(document.activeElement, field());
      assert.deepEqual(
        [field().selectionStart, field().selectionEnd],
        [0, LINK.length],
        "a pasted link replaces the refused one",
      );
      assert.equal(dialog().querySelector('a[href="/ultimate"]'), null);
      assert.equal(api.sent.length, 1);
    });
  });

  await test("too many requests are refused at once, without waiting", async () => {
    await page({ lookup: () => refused(429, "RATE_LIMITED") }, async (api) => {
      await find();
      await until(() => dialog().querySelector('[role="alert"]'));
      assert.equal(api.sent.length, 1);
    });
  });

  await test("a subscription that has ended leads to Ultimate", async () => {
    const lookup = () => refused(422, "VALIDATION_ERROR", "ultimate_required");
    await page({ lookup }, async () => {
      await find();
      await until(() => dialog().querySelector('a[href="/ultimate"]'));
    });
  });

  await test("the daily limit is told in the card, the card stays", async () => {
    const add = () => refused(429, "TITLES_LIMIT");
    await page({ lookup: () => found({ candidate }), add }, async (api) => {
      await find();
      await until(() => button("Добавить в каталог"));
      await click(button("Добавить в каталог"));
      await until(() => dialog().querySelector('[role="alert"]'));
      assert.match(dialog().textContent, /Сегодня уже добавлено 10/);
      assert.ok(button("Добавить в каталог"));
      assert.equal(api.sent.length, 2);
      await click(button("Назад"));
      await until(field);
      assert.equal(field().value, LINK);
    });
  });

  await test("in a new review the added title becomes the chosen one", async () => {
    const add = () => Response.json(media(1, "Брат"), { status: 201 });
    await page(
      { path: "/create", lookup: () => found({ candidate }), add },
      async (api) => {
        await find();
        await until(() => button("Добавить в каталог"));
        await click(button("Добавить в каталог"));
        await until(() => document.querySelector(".create-review__picked-block"));
        assert.match(text(), /Брат/);
        assert.equal(dialog(), null);
        assert.equal(api.where, "/create");
      },
    );
  });
} finally {
  await vite.close();
  dom.window.close();
}
