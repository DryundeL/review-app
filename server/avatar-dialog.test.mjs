import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";

const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/settings" });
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
const canvas = dom.window.HTMLCanvasElement.prototype;
const drawn = [];
canvas.getContext = function () {
  return { drawImage: (...args) => drawn.push([this.width, this.height, args]) };
};
canvas.toBlob = function (done, type) {
  done(new Blob(["x"], { type }));
};
// A photo from the camera, wider than the 512 px an avatar may have.
globalThis.createImageBitmap = async (file) => {
  if (file.name === "broken.png") throw new Error("not an image");
  const own = file.name === "phone.jpg";
  return { width: own ? 3000 : 512, height: own ? 2000 : 512, close() {} };
};
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const { AvatarButton, AvatarDialog } = await vite.ssrLoadModule(
  "/src/features/change-avatar/index.ts",
);

const IMAGE_ID = "11111111-1111-4111-8111-111111111111";
const originalFetch = globalThis.fetch;
const pause = (ms = 20) =>
  act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
const button = (label) =>
  [...document.querySelectorAll("button")].find((node) => node.textContent === label);
const click = async (node) => {
  await act(async () => node.click());
  await pause();
};
const refused = (status, code) => () =>
  Response.json({ error: { code, message: "refused" } }, { status });

/** Shows a component over a small API; `put` answers the avatar request. */
async function withAvatar(Component, props, { active = true, put, upload }, run) {
  const api = { calls: [], closed: 0, active };
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    if (path === "/v1/billing/ultimate")
      return Response.json({
        active: api.active,
        paidUntil: null,
        priceStars: 50,
        cardPrice: null,
        provider: null,
        supportUrl: "https://t.me/review_support",
      });
    api.calls.push([options.method, path, options.body]);
    if (path === "/v1/media/images")
      return upload
        ? upload()
        : Response.json(
            {
              id: IMAGE_ID,
              url: `/storage/images/${IMAGE_ID}.webp`,
              width: 512,
              height: 512,
            },
            { status: 201 },
          );
    return put ? put(api) : Response.json({});
  };
  const root = createRoot(document.getElementById("root"));
  const client = new QueryClient({
    // A finished mutation would otherwise keep the process alive for five minutes.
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
            React.createElement(Component, {
              open: true,
              onOpenChange: () => api.closed++,
              ...props,
            }),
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
async function choose(name = "phone.jpg", type = "image/jpeg") {
  const input = document.querySelector('input[type="file"]');
  Object.defineProperty(input, "files", {
    value: [new File(["x"], name, { type })],
    configurable: true,
  });
  await act(async () =>
    input.dispatchEvent(new dom.window.Event("change", { bubbles: true })),
  );
  await pause();
}
const text = () => document.body.textContent;

try {
  await test("a chosen photo is cropped, uploaded and set", async () => {
    await withAvatar(AvatarDialog, { hasCustomAvatar: false }, {}, async (api) => {
      assert.equal(button("Сохранить"), undefined);
      assert.equal(button("Убрать моё фото"), undefined);
      await choose();
      const frame = document.querySelector(".avatar-dialog__frame");
      const last = () => drawn.at(-1)[2].slice(1, 5);
      assert.deepEqual(last(), [500, 0, 2000, 2000]);
      await act(async () =>
        frame.dispatchEvent(
          new dom.window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
        ),
      );
      assert.deepEqual(last(), [600, 0, 2000, 2000]);
      drawn.length = 0;
      await click(button("Сохранить"));
      assert.ok(drawn.some(([width, height]) => width === 512 && height === 512));
      assert.deepEqual(
        api.calls.map((call) => call.slice(0, 2)),
        [
          ["POST", "/v1/media/images"],
          ["PUT", "/v1/profile/avatar"],
        ],
      );
      assert.deepEqual(JSON.parse(api.calls[1][2]), { imageId: IMAGE_ID });
      assert.equal(api.closed, 1);
    });
  });
  await test("a refusal keeps the chosen photo and says what to do", async () => {
    for (const [answers, expected] of [
      [{ put: refused(422, "VALIDATION_ERROR") }, /Фото не подошло, выберите другое\./],
      [
        { upload: refused(429, "RATE_LIMITED") },
        /Слишком много загрузок\. Попробуйте через час\./,
      ],
      [
        {
          put: (api) => {
            api.active = false;
            return refused(403, "ULTIMATE_REQUIRED")();
          },
        },
        /Своя аватарка доступна с review-hub ultimate/,
      ],
    ])
      await withAvatar(AvatarDialog, { hasCustomAvatar: false }, answers, async (api) => {
        await choose();
        await click(button("Сохранить"));
        assert.match(text(), expected);
        assert.ok(document.querySelector(".avatar-dialog__frame"));
        assert.equal(api.closed, 0);
      });
  });
  await test("a file that is not a photo is explained", async () => {
    await withAvatar(AvatarDialog, { hasCustomAvatar: false }, {}, async () => {
      await choose("broken.png", "image/png");
      assert.match(text(), /Не удалось открыть фото, выберите другое\./);
    });
  });
  await test("a former subscriber can only remove the photo", async () => {
    const props = { hasCustomAvatar: true };
    await withAvatar(AvatarDialog, props, { active: false }, async (api) => {
      assert.ok(document.querySelector('a[href="/ultimate"]'));
      assert.equal(button("Выбрать фото"), undefined);
      await click(button("Убрать моё фото"));
      assert.deepEqual(
        api.calls.map((call) => call.slice(0, 2)),
        [["DELETE", "/v1/profile/avatar"]],
      );
      assert.equal(api.closed, 1);
    });
  });
  await test("the camera opens the window, or the ultimate page without a subscription", async () => {
    await withAvatar(AvatarButton, { hasCustomAvatar: false }, {}, async () => {
      await click(document.querySelector('button[aria-label="Сменить аватарку"]'));
      assert.ok(button("Выбрать фото"));
    });
    await withAvatar(AvatarButton, {}, { active: false }, async () => {
      const link = document.querySelector('a[aria-label="Сменить аватарку"]');
      assert.equal(link.getAttribute("href"), "/ultimate");
    });
  });
} finally {
  await vite.close();
  dom.window.close();
}
