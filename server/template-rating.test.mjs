import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const dom = new JSDOM('<div id="root"></div>', {
  url: "http://localhost",
  pretendToBeVisual: true,
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  Element: dom.window.Element,
  HTMLElement: dom.window.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
});
dom.window.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
});
const id = (n) => `11111111-1111-4111-8111-1111111111${String(n).padStart(2, "0")}`;
const TEMPLATE = id(1);
const vite = await createServer({
  configFile: false,
  esbuild: { jsx: "automatic" },
  ssr: { resolve: { externalConditions: ["node", "module-sync"] } },
  resolve: { alias: { "@/features/auth": "/test-auth", "@": resolve("src") } },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  plugins: [
    {
      name: "rating-auth",
      enforce: "pre",
      resolveId: (path) => (path === "/test-auth" ? "\0test-auth" : undefined),
      load: (path) =>
        path === "\0test-auth"
          ? `export const useAuthSession = () => ({ profile: { id: "${id(9)}" } });`
          : undefined,
    },
  ],
});
const author = { id: id(2), username: "alice" };
const tiers = ["S", "A"].map((name, i) => ({ id: id(10 + i), name, color: "#ff7f7f" }));
const items = ["Дюна", "Матрица"].map((title, i) => ({ id: id(20 + i), title }));
const template = {
  id: TEMPLATE,
  typeCode: "movie",
  format: "tiers",
  title: "Фильмы",
  description: "",
  author,
  tiers,
  items,
  canCreateResult: true,
  hasRating: true,
};
const rating = {
  topsCount: 34,
  minTops: 3,
  entries: [{ itemId: items[0].id, tierId: tiers[1].id, position: 1 }],
};
const originalFetch = globalThis.fetch;

try {
  const { ListTemplatePage } = await vite.ssrLoadModule(
    "/src/pages/ListTemplatePage/index.ts",
  );
  const { ListResultPage } = await vite.ssrLoadModule(
    "/src/pages/ListResultPage/index.ts",
  );
  const $ = (selector) => document.querySelector(selector);
  const tabs = () => [...document.querySelectorAll('[role="tab"]')];
  const panels = () => [...document.querySelectorAll('[role="tabpanel"]')];
  let client;
  // An answer may start the next request, so the page must be quiet twice in a row.
  const settle = async () => {
    for (let i = 0, quiet = 0; i < 250 && quiet < 2; i++) {
      await act(() => new Promise((done) => setTimeout(done, 20)));
      quiet = client.isFetching() ? 0 : quiet + 1;
    }
  };
  const click = async (node) => {
    await act(async () => node.click());
    await settle();
  };
  const press = async (key) => {
    const event = new dom.window.KeyboardEvent("keydown", { key, bubbles: true });
    await act(async () => document.activeElement.dispatchEvent(event));
    await settle();
  };
  let asked;

  /** Opens an address with the answers of the server; `answer` is for the rating. */
  async function open(url, { page = {}, answer = () => Response.json(rating) }, run) {
    asked = 0;
    dom.window.history.replaceState(null, "", url);
    globalThis.fetch = async (input) => {
      const { pathname } = new URL(input, "http://localhost");
      if (pathname.endsWith("/rating")) {
        asked++;
        return answer();
      }
      if (pathname.includes("/list-templates/"))
        return Response.json({ ...template, ...page });
      if (pathname.includes("/list-results/")) return Response.json(page);
      return Response.json({ items: [] });
    };
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    });
    const root = createRoot($("#root"));
    await act(async () =>
      root.render(
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(
            BrowserRouter,
            null,
            React.createElement(
              Routes,
              null,
              React.createElement(Route, {
                path: "/list-templates/:templateId",
                element: React.createElement(ListTemplatePage),
              }),
              React.createElement(Route, {
                path: "/list-results/:resultId",
                element: React.createElement(ListResultPage),
              }),
            ),
          ),
        ),
      ),
    );
    await settle();
    try {
      await run();
    } finally {
      await act(async () => root.unmount());
      client.clear();
      await settle();
    }
  }
  const path = `/list-templates/${TEMPLATE}`;

  await test("a template without a rating has no tabs", async () => {
    await open(`${path}?tab=rating`, { page: { hasRating: false } }, () => {
      assert.equal($('[role="tablist"]'), null);
      assert.ok($(".layout-editor"));
      assert.equal(asked, 0);
    });
  });

  await test("the rating is asked when its tab opens and shows every item", async () => {
    await open(path, {}, async () => {
      assert.deepEqual(
        tabs().map((tab) => [tab.textContent, tab.getAttribute("aria-selected")]),
        [
          ["Собрать свой", "true"],
          ["Общий рейтинг", "false"],
        ],
      );
      assert.equal(asked, 0);
      await click(tabs()[1]);
      assert.equal(asked, 1);
      assert.equal(dom.window.location.search, "?tab=rating");
      assert.equal(tabs()[1].textContent, "Общий рейтинг · 34");
      const panel = panels()[1];
      assert.equal(panel.hidden, false);
      assert.equal(panels()[0].hidden, true);
      const rows = [...panel.querySelectorAll(".list-board__tier")];
      assert.doesNotMatch(rows[0].textContent, /Дюна/);
      assert.match(rows[1].textContent, /Дюна/);
      const few = panel.querySelector('section[aria-label="Мало оценок"]');
      assert.match(few.textContent, /Матрица/);
      assert.doesNotMatch(few.textContent, /Дюна/);
    });
  });

  await test("too few tops, very many tops and a rating that is gone", async () => {
    const few = { topsCount: 1, minTops: 3, entries: [] };
    await open(`${path}?tab=rating`, { answer: () => Response.json(few) }, () => {
      assert.match(panels()[1].textContent, /Рейтинг появится после 3 топов\. Сейчас: 1/);
      assert.equal(panels()[1].querySelector(".list-board"), null);
    });
    const many = { ...rating, topsCount: 1000 };
    await open(`${path}?tab=rating`, { answer: () => Response.json(many) }, () =>
      assert.equal(tabs()[1].textContent, "Общий рейтинг · 1000+"),
    );
    const gone = () =>
      Response.json({ error: { code: "NOT_FOUND", message: "x" } }, { status: 404 });
    await open(`${path}?tab=rating`, { answer: gone }, () =>
      assert.match(panels()[1].textContent, /Рейтинг недоступен/),
    );
  });

  await test("a failed rating can be asked again", async () => {
    let broken = true;
    const answer = () =>
      broken
        ? Response.json({ error: { code: "INTERNAL" } }, { status: 500 })
        : Response.json(rating);
    await open(`${path}?tab=rating`, { answer }, async () => {
      broken = false;
      const retry = [...panels()[1].querySelectorAll("button")].find((button) =>
        /Повторить/.test(button.textContent),
      );
      await click(retry);
      assert.equal(asked, 2);
      assert.match(panels()[1].textContent, /Дюна/);
    });
  });

  await test("the rating is read again when its tab is opened again", async () => {
    await open(`/list-templates/${TEMPLATE}?tab=rating`, {}, async () => {
      assert.equal(asked, 1);
      await click(tabs()[0]);
      await click(tabs()[1]);
      assert.equal(asked, 2);
    });
  });
  await test("an unsaved arrangement survives the rating and still asks on leaving", async () => {
    await open(path, {}, async () => {
      await click($(".layout-editor__unplaced button"));
      await click($(".layout-editor__target"));
      const placed = () => $(".layout-editor .list-board__tier").textContent;
      assert.match(placed(), /Дюна/);
      assert.ok(dom.window.history.state.__unsavedChangesGuard);
      await click(tabs()[1]);
      assert.ok(dom.window.history.state.__unsavedChangesGuard);
      await click(tabs()[0]);
      assert.equal(dom.window.location.search, "");
      assert.match(placed(), /Дюна/);
      assert.ok(dom.window.history.state.__unsavedChangesGuard);
    });
  });

  await test("arrows move between the tabs", async () => {
    await open(path, {}, async () => {
      for (const tab of tabs())
        assert.ok(document.getElementById(tab.getAttribute("aria-controls")));
      tabs()[0].focus();
      await press("ArrowRight");
      assert.equal(document.activeElement, tabs()[1]);
      assert.equal(tabs()[1].getAttribute("aria-selected"), "true");
      assert.equal(tabs()[0].tabIndex, -1);
      await press("ArrowLeft");
      assert.equal(document.activeElement, tabs()[0]);
      assert.equal(tabs()[0].getAttribute("aria-selected"), "true");
    });
  });

  await test("a top links to the rating only when there is one", async () => {
    const top = (extra) => ({
      ...template,
      canCreateOwn: true,
      entries: [],
      template: { id: TEMPLATE, title: "Фильмы", ...extra },
    });
    const link = () => $(`a[href="${path}?tab=rating"]`);
    await open(`/list-results/${id(3)}`, { page: top({ hasRating: true }) }, () =>
      assert.equal(link().textContent, "Общий рейтинг"),
    );
    await open(`/list-results/${id(3)}`, { page: top({}) }, () =>
      assert.equal(link(), null),
    );
  });
} finally {
  globalThis.fetch = originalFetch;
  await vite.close();
}
