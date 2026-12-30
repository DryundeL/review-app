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
  await test("after the subscription a big draft keeps the places of removed items", async () => {
    const template = {
      id: id(2),
      typeCode: "manga",
      format: "ranked",
      title: "Манга",
      description: "",
      author: { id: id(1), username: "alice" },
      tiers: [],
      items: Array.from({ length: 80 }, (_, i) => ({
        id: id(100 + i),
        title: `Манга ${i}`,
        mediaObjectType: "manga",
        mediaObjectId: id(300 + i),
      })),
      canCreateResult: false,
      status: "draft",
      visibility: "public",
      revision: 1,
    };
    const sent = [];
    globalThis.fetch = async (input, options) => {
      const { pathname } = new URL(input, "http://localhost");
      if (options?.method === "PUT" || options?.method === "POST") {
        sent.push([options.method, JSON.parse(options.body)]);
        const { items } = JSON.parse(options.body);
        return Response.json({ ...template, items, revision: 2 });
      }
      if (pathname.includes("/list-templates/")) return Response.json(template);
      if (pathname.includes("ultimate"))
        return Response.json({
          active: false,
          paidUntil: null,
          priceStars: 50,
          cardPrice: null,
          provider: null,
          supportUrl: "https://t.me/review_support",
        });
      return Response.json({ items: [] });
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    dom.window.history.replaceState(null, "", `/list-templates/${template.id}/edit`);
    const root = createRoot(document.getElementById("root"));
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
    const text = () => document.body.textContent;
    const button = (name) =>
      [...document.querySelectorAll("button")].find(
        (b) => (b.getAttribute("aria-label") ?? b.textContent).trim() === name,
      );
    const add = () => document.querySelector(".template-editor__add button");
    await until(() => /80\/80/.test(text())); // the list and the subscription are known
    assert.equal(add().disabled, true);

    for (let i = 0; i < 5; i++)
      await act(async () => button("Удалить элемент 1").click());
    await pause(1700); // longer than the autosave waits
    assert.deepEqual(sent, []);
    assert.match(text(), /75\/80/);
    assert.equal(add().disabled, false);
    assert.match(text(), /Не сохранено: добавьте замену или нажмите «Готово»/);

    // Refreshing one item would save the smaller list on the way.
    await act(async () =>
      document.querySelector('[aria-label="Обновить элемент 1 из каталога"]').click(),
    );
    await pause(20);
    assert.deepEqual(sent, []);
    assert.match(text(), /Сначала добавьте замену удалённым/);

    await act(async () => button("Готово").click());
    await until(() => sent.length > 0);
    assert.deepEqual(
      sent.map(([method, body]) => [method, body.items.length]),
      [["PUT", 75]],
    );
    await act(async () => root.unmount());
  });
} finally {
  globalThis.fetch = originalFetch;
  await vite.close();
  dom.window.close();
}
