import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement as h } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const BADGE = "/storage/gamification/badge_movie.webp";

test("a pressed badge explains the subscription instead of following the link", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost" });
  const { window } = dom;
  // Desktop: a plain dialog, without the drawer's pointer capture.
  window.matchMedia = () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    Node: window.Node,
    NodeFilter: window.NodeFilter,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle,
    CustomEvent: window.CustomEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import("react-dom/client");
  const { Link, MemoryRouter, useLocation } = await import("react-router-dom");
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
  });
  let root;
  try {
    const { UltimateBadgeProvider } = await vite.ssrLoadModule(
      "/src/features/promote-ultimate/index.ts",
    );
    const { UserName } = await vite.ssrLoadModule("/src/shared/ui/index.ts");
    const Path = () => h("output", null, useLocation().pathname);
    root = createRoot(window.document.getElementById("root"));
    await act(async () =>
      root.render(
        h(
          MemoryRouter,
          null,
          h(
            UltimateBadgeProvider,
            null,
            h(Path),
            h(Link, { to: "/profiles/1" }, h(UserName, { badge: BADGE }, "@ann")),
            h(UserName, { badge: BADGE, sample: true }, "@me"),
          ),
        ),
      ),
    );
    const find = (selector) => window.document.querySelector(selector);
    const path = () => find("output").textContent;
    const click = (node) => act(async () => node.click());

    const buttons = window.document.querySelectorAll(".user-name__badge-button");
    assert.equal(buttons.length, 1, "a try-on badge is not a button");

    await click(buttons[0]);
    assert.equal(path(), "/");
    const dialog = find("[role='dialog']");
    assert.ok(dialog.textContent.includes("У @ann есть подписка Ultimate"));
    assert.equal(dialog.querySelector("img").getAttribute("src"), BADGE);

    await click(dialog.querySelector("a[href='/ultimate']"));
    assert.equal(path(), "/ultimate");
    assert.equal(find("[role='dialog']"), null);
  } finally {
    await act(async () => root?.unmount());
    await vite.close();
    window.close();
  }
});
