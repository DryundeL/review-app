import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Image: dom.window.Image,
  IS_REACT_ACT_ENVIRONMENT: true,
  createImageBitmap: async () => ({ width: 640, height: 360, close() {} }),
});
const canvas = dom.window.HTMLCanvasElement.prototype;
canvas.getContext = () => ({ drawImage() {}, fillRect() {} });
canvas.toBlob = (done, type) => done(new Blob(["x"], { type }));
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const originalFetch = globalThis.fetch;
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
const until = async (ready) => {
  for (let i = 0; i < 250 && !ready(); i++) await pause();
};
try {
  const { ItemsEditor } = await vite.ssrLoadModule(
    "/src/pages/ListTemplateEditorPage/ui/ItemsEditor.tsx",
  );
  await test("a phone photo for a tier list is redrawn, its rotation is lost on the server", async () => {
    let sent;
    globalThis.fetch = async (_url, options) => {
      sent = options.body.get("file");
      const id = "11111111-1111-4111-8111-111111111111";
      const url = `/storage/images/${id}.webp`;
      return Response.json({ id, url, width: 640, height: 360 }, { status: 201 });
    };
    let items = [];
    const root = createRoot(document.getElementById("root"));
    await act(async () =>
      root.render(
        React.createElement(ItemsEditor, {
          items,
          errorFor: () => undefined,
          max: 50,
          onUpdate: (update) => (items = update(items)),
          onOpenPicker() {},
          onRefresh() {},
          refreshingId: null,
        }),
      ),
    );
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", {
      value: [new File(["x"], "phone.jpg", { type: "image/jpeg" })],
    });
    await act(async () => {
      input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
      await until(() => items.length > 0);
    });
    assert.equal(sent.type, "image/webp");
    assert.equal(items.length, 1);
    await act(async () => root.unmount());
  });
  await test("a full list takes nothing more, not even an upload finished later", async () => {
    let finish;
    globalThis.fetch = () => new Promise((resolve) => (finish = resolve));
    const many = (n) =>
      Array.from({ length: n }, (_, i) => ({ key: `k${i}`, title: "x" }));
    let items = many(49);
    const root = createRoot(document.getElementById("root"));
    const render = () =>
      act(async () =>
        root.render(
          React.createElement(ItemsEditor, {
            items,
            max: 50,
            errorFor: () => undefined,
            onUpdate: (update) => (items = update(items)),
            onOpenPicker() {},
            onRefresh() {},
            refreshingId: null,
          }),
        ),
      );
    await render();
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", {
      value: [new File(["x"], "a.jpg", { type: "image/jpeg" })],
    });
    await act(async () => {
      input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
      await until(() => finish);
    });
    items = many(50); // the last place was taken from the catalog meanwhile
    await render();
    assert.match(document.body.textContent, /50\/50/);
    const add = document.querySelectorAll(".template-editor__add button");
    assert.deepEqual(
      [...add].map((button) => button.disabled),
      [true, true],
    );
    const id = "11111111-1111-4111-8111-111111111111";
    await act(async () => {
      finish(
        Response.json(
          { id, url: `/storage/images/${id}.webp`, width: 1, height: 1 },
          { status: 201 },
        ),
      );
      await pause();
    });
    assert.equal(items.length, 50);
    await act(async () => root.unmount());
  });
} finally {
  globalThis.fetch = originalFetch;
  await vite.close();
  dom.window.close();
}
