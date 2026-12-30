import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/create-battle" });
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
  createImageBitmap: async () => ({ width: 640, height: 360, close() {} }),
});
window.matchMedia = () => ({
  matches: true,
  addEventListener() {},
  removeEventListener() {},
});
// After the DOM: React looks for it once, on import, and otherwise misses typed text.
const { createRoot } = await import("react-dom/client");
const canvas = dom.window.HTMLCanvasElement.prototype;
canvas.getContext = () => ({ drawImage() {}, fillRect() {} });
canvas.toBlob = (done, type) => done(new Blob(["x"], { type }));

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
      resolveId: (id) => (id === "/test-auth" ? "\0test-auth" : undefined),
      load: (id) =>
        id === "\0test-auth"
          ? 'export const useAuthSession = () => ({ phase: "authenticated", profile: {} });'
          : undefined,
    },
  ],
});
const originalFetch = globalThis.fetch;
const IMAGE_ID = "11111111-1111-4111-8111-111111111111";
const NOTE = "До 8 вариантов и срок битвы — с review-hub ultimate";
const FILM = {
  title: "Брат",
  type: "movie",
  releaseYear: 1997,
  countries: ["RU"],
  source: { kind: "wikipedia", url: "https://ru.wikipedia.org/wiki/Brother" },
};

let client;
const until = async (ready) => {
  for (let i = 0; i < 250 && !ready(); i++)
    await act(async () => new Promise((done) => setTimeout(done, 20)));
  assert.ok(ready(), `${ready} in ${document.body.textContent}`);
};
// An answer may start the next request, so the page must be quiet twice in a row.
const pause = () => {
  let quiet = -1;
  return until(() => {
    quiet = client.isFetching() || client.isMutating() ? 0 : quiet + 1;
    return quiet >= 2;
  });
};
const text = () => document.body.textContent;
const buttons = (label) =>
  [...document.querySelectorAll("button")].filter((node) => node.textContent === label);
const radios = () => [...document.querySelectorAll('input[type="radio"]')];
const options = () => document.querySelectorAll(".battle-editor__option").length;
async function click(node) {
  await act(async () => node.click());
  await pause();
}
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

try {
  const { CreateBattlePage } = await vite.ssrLoadModule(
    "/src/pages/CreateBattlePage/index.ts",
  );

  /** The page over a small API; `billing` answers whether the subscription is active. */
  async function editor({ active, billing }, run) {
    const api = { active, sent: [], asked: 0 };
    globalThis.fetch = async (url, init) => {
      const path = new URL(url).pathname;
      if (path === "/v1/billing/ultimate") {
        api.asked++;
        if (billing) return billing();
        return Response.json({
          active: api.active,
          paidUntil: null,
          priceStars: 50,
          cardPrice: null,
          provider: null,
          supportUrl: "https://t.me/review_support",
        });
      }
      if (path === "/v1/media/images")
        return Response.json(
          {
            id: IMAGE_ID,
            url: `/storage/images/${IMAGE_ID}.webp`,
            width: 640,
            height: 360,
          },
          { status: 201 },
        );
      if (path === "/v1/search")
        return Response.json({ users: [], reviews: [], mediaObjects: [] });
      if (path === "/v1/media-objects/lookup")
        return Response.json({ existing: null, candidate: FILM, similar: [] });
      if (path === "/v1/media-objects")
        return Response.json(
          {
            id: IMAGE_ID,
            title: "Брат",
            type: "movie",
            info: { releaseStatus: "completed" },
          },
          { status: 201 },
        );
      api.sent.push(JSON.parse(init.body));
      return Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "invalid input",
            details: { field: "durationDays", reason: "ultimate_required" },
          },
        },
        { status: 422 },
      );
    };
    const root = createRoot(document.getElementById("root"));
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
    });
    try {
      await act(async () =>
        root.render(
          React.createElement(
            QueryClientProvider,
            { client },
            React.createElement(
              MemoryRouter,
              null,
              React.createElement(CreateBattlePage),
            ),
          ),
        ),
      );
      await pause();
      await run(api);
    } finally {
      await act(async () => root.unmount());
      client.clear();
      globalThis.fetch = originalFetch;
    }
  }

  await test("a subscriber adds up to 8 options and chooses the end", async () => {
    await editor({ active: true }, async () => {
      for (let n = 3; n <= 8; n++) await click(buttons("Добавить вариант")[0]);
      assert.equal(options(), 8);
      assert.equal(buttons("Добавить вариант").length, 0);
      assert.deepEqual(
        radios().map((radio) => [radio.parentElement.textContent, radio.disabled]),
        [
          ["Без срока", false],
          ["1 день", false],
          ["3 дня", false],
          ["7 дней", false],
        ],
      );
      assert.equal(radios()[0].checked, true);
      assert.doesNotMatch(text(), /review-hub ultimate/);
    });
  });

  await test("without the subscription: 4 options, no end, and a line about Ultimate", async () => {
    await editor({ active: false }, async () => {
      for (let n = 3; n <= 4; n++) await click(buttons("Добавить вариант")[0]);
      assert.equal(options(), 4);
      assert.equal(buttons("Добавить вариант").length, 0);
      assert.deepEqual(
        radios().map((radio) => radio.disabled),
        [false, true, true, true],
      );
      assert.ok(text().includes(NOTE));
      const link = document.querySelector('a[href="/ultimate"]');
      assert.equal(link.target, "_blank", "the form stays in this tab");
      assert.equal(link.rel, "noopener");
    });
  });

  await test("a title added by a link becomes the option", async () => {
    await editor({ active: true }, async () => {
      const line = "Нет нужного? Добавить по ссылке";
      const field = () => document.querySelector('[role="dialog"] input');
      const question = document.querySelector("input.ui-input");
      await type(question, "Что лучше?");
      await click(buttons("Из каталога")[1]);
      await type(field(), "брат");
      await until(() => buttons(line).length === 1);
      await click(buttons(line)[0]);
      await type(field(), "https://ru.wikipedia.org/wiki/Brother");
      await click(buttons("Найти")[0]);
      assert.equal(document.querySelectorAll('[role="dialog"]').length, 1);
      await click(buttons("Добавить в каталог")[0]);
      await until(() => !field());
      const chosen = [...document.querySelectorAll(".battle-editor__option")];
      assert.deepEqual(
        chosen.map((option) => /Из каталога · Фильм/.test(option.textContent)),
        [false, true],
      );
      assert.equal(question.value, "Что лучше?");
      await click(buttons("Из каталога")[0]);
      assert.doesNotMatch(text(), /Добавлено: Брат/, "the next option starts anew");
    });
  });

  await test("Telegram has no tabs: the link stays inside", async () => {
    window.sessionStorage.setItem("review.telegram.miniapp", "1");
    try {
      await editor({ active: false }, () =>
        assert.equal(
          document.querySelector('a[href="/ultimate"]').hasAttribute("target"),
          false,
        ),
      );
    } finally {
      window.sessionStorage.clear();
    }
  });

  await test("an unknown subscription limits nothing", async () => {
    await editor(
      { billing: () => Response.json({ error: { code: "X" } }, { status: 500 }) },
      async () => {
        assert.equal(
          radios().some((radio) => radio.disabled),
          false,
        );
        assert.equal(text().includes(NOTE), false);
      },
    );
  });

  await test("the confirmation names the end; a refusal keeps the form", async () => {
    await editor({ active: true }, async (api) => {
      const [question, ...titles] = document.querySelectorAll("input.ui-input");
      await type(question, "Что лучше?");
      for (const [index, title] of [...titles].entries()) {
        await type(title, `Вариант ${index}`);
        await click(buttons("Своё фото")[index]);
        const input = document.querySelector('input[type="file"]');
        Object.defineProperty(input, "files", {
          value: [new File(["x"], "a.png", { type: "image/png" })],
          configurable: true,
        });
        await act(async () =>
          input.dispatchEvent(new dom.window.Event("change", { bubbles: true })),
        );
        await until(
          () => document.querySelectorAll(".battle-editor__option img").length > index,
        );
      }
      await click(buttons("Опубликовать")[0]);
      assert.match(text(), /Опубликовать битву\?/);
      assert.doesNotMatch(text(), /Голосование закончится/);
      await click(buttons("Отмена").at(-1));
      await click(radios()[2]);
      await click(buttons("Опубликовать")[0]);
      assert.match(text(), /Голосование закончится через 3 дня/);
      // The subscription has ended meanwhile; only the server knows.
      api.active = false;
      const asked = api.asked;
      await click(buttons("Опубликовать").at(-1));
      assert.equal(api.sent[0].durationDays, 3);
      assert.match(text(), /Срок битвы — с review-hub ultimate/);
      assert.equal(question.value, "Что лучше?");
      assert.equal(radios()[2].checked, true, "the choice is not lost");
      assert.ok(api.asked > asked, "the subscription is asked again");
      assert.ok(text().includes(NOTE));
      assert.equal(radios()[0].disabled, false, "the end can be removed");
    });
  });
} finally {
  globalThis.fetch = originalFetch;
  await vite.close();
  dom.window.close();
}
