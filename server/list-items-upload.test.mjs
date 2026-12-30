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
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    assert.equal(sent.type, "image/webp");
    assert.equal(items.length, 1);
    await act(async () => root.unmount());
  });
} finally {
  globalThis.fetch = originalFetch;
  await vite.close();
  dom.window.close();
}
