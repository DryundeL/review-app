import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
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
  HTMLInputElement: dom.window.HTMLInputElement,
  Node: dom.window.Node,
  NodeFilter: dom.window.NodeFilter,
  Image: dom.window.Image,
  CustomEvent: dom.window.CustomEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  IS_REACT_ACT_ENVIRONMENT: true,
});
dom.window.matchMedia = (query) => ({
  matches: query === "(min-width: 768px)",
  addEventListener() {},
  removeEventListener() {},
});
// After the DOM: React looks for it once, on import, and otherwise misses typed text.
const { createRoot } = await import("react-dom/client");
const id = (n) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const vite = await createServer({
  configFile: false,
  esbuild: { jsx: "automatic" },
  ssr: { resolve: { externalConditions: ["node", "module-sync"] } },
  resolve: { alias: { "@/features/auth": "/test-auth", "@": resolve("src") } },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  plugins: [
    {
      name: "editor-auth",
      enforce: "pre",
      resolveId: (path) => (path === "/test-auth" ? "\0test-auth" : undefined),
      load: (path) =>
        path === "\0test-auth"
          ? `const profile = { id: "${id(1)}" };
             export const useAuthSession = () => ({ phase: "authenticated", profile });
             export const currentAccountId = () => profile.id;`
          : undefined,
    },
  ],
});
const originalFetch = globalThis.fetch;
const pause = (ms) => act(() => new Promise((done) => setTimeout(done, ms)));
const until = async (ready) => {
  for (let i = 0; i < 250 && !ready(); i++) await pause(20);
  assert.ok(ready(), `${ready} in ${document.body.textContent}`);
};

try {
  const { ListTemplateEditorPage } = await vite.ssrLoadModule(
    "/src/pages/ListTemplateEditorPage/index.ts",
  );
  const template = (fields) => ({
    id: id(2),
    typeCode: "manga",
    format: "ranked",
    title: "Манга",
    description: "",
    author: { id: id(1), username: "alice" },
    tiers: [],
    canCreateResult: false,
    status: "draft",
    visibility: "public",
    revision: 1,
    ...fields,
  });
  const manga = (count) =>
    Array.from({ length: count }, (_, i) => ({
      id: id(100 + i),
      title: `Манга ${i}`,
      mediaObjectType: "manga",
      mediaObjectId: id(300 + i),
    }));
  const text = () => document.body.textContent;
  const button = (name) =>
    [...document.querySelectorAll("button")].find(
      (b) => (b.getAttribute("aria-label") ?? b.textContent).trim() === name,
    );
  const click = (node) => act(async () => node.click());
  const add = () => document.querySelector(".template-editor__add button");

  /** The editor over a small API; `links` answers the requests about a link. */
  async function editor({ saved, active, links }, run) {
    const sent = [];
    globalThis.fetch = async (input, options) => {
      const { pathname } = new URL(input, "http://localhost");
      if (pathname.startsWith("/v1/media-objects") && options?.method === "POST")
        return links[pathname]();
      if (options?.method === "PUT" || options?.method === "POST") {
        sent.push([options.method, JSON.parse(options.body)]);
        const { items } = JSON.parse(options.body);
        return Response.json({ ...saved, items, revision: 2 });
      }
      if (pathname.includes("/list-templates/")) return Response.json(saved);
      if (pathname.includes("ultimate"))
        return Response.json({
          active,
          paidUntil: null,
          priceStars: 50,
          cardPrice: null,
          provider: null,
          supportUrl: "https://t.me/review_support",
        });
      if (pathname === "/v1/search")
        return Response.json({ users: [], reviews: [], mediaObjects: [] });
      return Response.json({ items: [] });
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    dom.window.history.replaceState(null, "", `/list-templates/${saved.id}/edit`);
    const root = createRoot(document.getElementById("root"));
    try {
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
                  path: "/list-templates/:templateId/edit",
                  element: React.createElement(ListTemplateEditorPage),
                }),
                React.createElement(Route, { path: "*", element: null }),
              ),
            ),
          ),
        ),
      );
      await run(sent);
    } finally {
      await act(async () => root.unmount());
      client.clear();
    }
  }

  await test("after the subscription a big draft keeps the places of removed items", async () => {
    const saved = template({ items: manga(80) });
    await editor({ saved, active: false }, async (sent) => {
      await until(() => /80\/80/.test(text())); // the list and the subscription are known
      assert.equal(add().disabled, true);

      for (let i = 0; i < 5; i++) await click(button("Удалить элемент 1"));
      await pause(1700); // longer than the autosave waits
      assert.deepEqual(sent, []);
      assert.match(text(), /75\/80/);
      assert.equal(add().disabled, false);
      assert.match(text(), /Не сохранено: добавьте замену или нажмите «Готово»/);

      // Refreshing one item would save the smaller list on the way.
      await click(
        document.querySelector('[aria-label="Обновить элемент 1 из каталога"]'),
      );
      await pause(20);
      assert.deepEqual(sent, []);
      assert.match(text(), /Сначала добавьте замену удалённым/);

      await click(button("Готово"));
      await until(() => sent.length > 0);
      assert.deepEqual(
        sent.map(([method, body]) => [method, body.items.length]),
        [["PUT", 75]],
      );
    });
  });

  const LINE = "Нет нужного? Добавить по ссылке";
  const film = {
    id: id(900),
    title: "Брат",
    type: "movie",
    info: { releaseStatus: "completed", releaseYear: 1997 },
  };
  const { id: _, info: __, ...rest } = film;
  const candidate = {
    ...rest,
    releaseYear: 1997,
    countries: ["RU"],
    source: { kind: "wikipedia", url: "https://ru.wikipedia.org/wiki/Brother" },
  };
  const links = (lookup) => ({
    "/v1/media-objects/lookup": () =>
      Response.json({ existing: null, candidate: null, similar: [], ...lookup }),
    "/v1/media-objects": () => Response.json(film, { status: 201 }),
  });
  const dialogs = () => document.querySelectorAll('[role="dialog"]');
  const field = () => dialogs()[0].querySelector("input");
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
  /** Opens the catalog window, finds nothing there and goes on to a link. */
  async function find() {
    await until(add);
    await click(add());
    await type(field(), "брат");
    await until(() => button(LINE));
    assert.match(text(), /Ничего не найдено/);
    await click(button(LINE));
    await type(field(), "https://ru.wikipedia.org/wiki/Brother");
    await click(button("Найти"));
  }

  await test("a title added by a link goes into a mixed template", async () => {
    const saved = template({ typeCode: "mixed", items: [] });
    await editor({ saved, active: true, links: links({ candidate }) }, async (sent) => {
      await find();
      await until(() => button("Добавить в каталог"));
      assert.equal(dialogs().length, 1, "no window over a window");
      await click(button("Добавить в каталог"));
      await until(() => /Добавлено: Брат/.test(text()));
      assert.equal(field().value, "брат", "the search is back as it was");
      await until(() => sent.length > 0);
      assert.deepEqual(
        sent.at(-1)[1].items.map((item) => [item.mediaObjectType, item.mediaObjectId]),
        [["movie", film.id]],
      );
    });
  });

  await test("a film does not go into a template for manga", async () => {
    const saved = template({ items: manga(1) });
    await editor({ saved, active: true, links: links({ candidate }) }, async () => {
      await find();
      await until(() => /в шаблоне только «Манга»/.test(text()));
      assert.equal(button("Добавить в каталог"), undefined);
      await click(button("Назад"));
      await click(button("Назад"));
      assert.equal(field().value, "брат");
      assert.ok(button(LINE));
    });
  });

  await test("a title of the template is not added twice", async () => {
    const items = [{ ...manga(1)[0], mediaObjectType: "movie", mediaObjectId: film.id }];
    const saved = template({ typeCode: "mixed", items });
    await editor({ saved, active: true, links: links({ existing: film }) }, async () => {
      await find();
      await until(() => /Уже есть в каталоге/.test(text()));
      assert.equal(button("Добавлено").disabled, true);
    });
  });

  await test("a template that becomes full offers no adding", async () => {
    const saved = template({ typeCode: "mixed", items: manga(99) });
    await editor({ saved, active: true, links: links({ candidate }) }, async () => {
      await find();
      await until(() => button("Добавить в каталог"));
      await click(button("Добавить в каталог"));
      await until(() => /Достигнут лимит: 100/.test(dialogs()[0].textContent));
      assert.equal(button(LINE), undefined);
    });
  });
} finally {
  globalThis.fetch = originalFetch;
  await vite.close();
  dom.window.close();
}
