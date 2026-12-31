import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  DOMParser: dom.window.DOMParser,
  Image: dom.window.Image,
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  requestAnimationFrame: (callback) => setTimeout(callback, 0),
  cancelAnimationFrame: clearTimeout,
  IS_REACT_ACT_ENVIRONMENT: true,
});
window.matchMedia = () => ({
  matches: true,
  addEventListener() {},
  removeEventListener() {},
});
Object.defineProperty(globalThis, "navigator", {
  value: dom.window.navigator,
  configurable: true,
});
dom.window.HTMLElement.prototype.scrollIntoView = function () {};
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const { CreateReviewPage } = await vite.ssrLoadModule(
  "/src/pages/CreateReviewPage/ui/CreateReviewPage.tsx",
);
const { SpoilerText } = await vite.ssrLoadModule(
  "/src/shared/ui/SpoilerText/SpoilerText.tsx",
);
const media = {
  id: "33333333-3333-4333-8333-333333333333",
  title: "Матрица",
  type: "movie",
  info: { releaseStatus: "completed" },
};
const draft = {
  id: "22222222-2222-4222-8222-222222222222",
  mediaObject: media,
  title: "",
  rating: null,
  body: "",
  revision: 7,
  status: "draft",
  hasUnpublishedChanges: false,
};
const originalFetch = globalThis.fetch;
let root, client;
const pause = async (ms = 30) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
const button = (label) =>
  [...document.querySelectorAll("button")].find((node) => node.textContent === label);
async function render(Component, props = {}) {
  root = createRoot(document.getElementById("root"));
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await act(async () =>
    root.render(
      React.createElement(
        QueryClientProvider,
        { client },
        React.createElement(
          MemoryRouter,
          {
            initialEntries: [
              `/create?mediaObjectType=${media.type}&mediaObjectId=${media.id}`,
            ],
          },
          React.createElement(Component, props),
        ),
      ),
    ),
  );
  await pause();
}
async function cleanup() {
  await act(async () => root?.unmount());
  client?.clear();
  globalThis.fetch = originalFetch;
}
try {
  await test("opening a new editor only reads draft; publication validates fields without creating", async () => {
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push([new URL(url).pathname + new URL(url).search, options.method]);
      if (String(url).includes("/media-objects/")) return Response.json(media);
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Не найдено" } },
        { status: 404 },
      );
    };
    try {
      await render(CreateReviewPage);
      assert.deepEqual(
        calls.map((call) => call[1]),
        ["GET", "GET"],
      );
      assert.deepEqual(
        calls.map((call) => call[0]),
        [
          `/v1/media-objects/movie/${media.id}`,
          `/v1/reviews/draft?mediaObjectType=movie&mediaObjectId=${media.id}`,
        ],
      );
      assert.equal(document.querySelector("input").value, "");
      assert.equal(document.querySelectorAll('[aria-pressed="true"]').length, 0);
      await act(async () => button("Опубликовать").click());
      assert.match(document.body.textContent, /укажите оценку/);
      await pause(1100);
      assert.equal(calls.length, 2);
    } finally {
      await cleanup();
    }
  });
  await test("autosave preserves local text when POST returns an existing review, with no PATCH or attributes", async () => {
    const writes = [];
    globalThis.fetch = async (url, options) => {
      const path = new URL(url).pathname;
      assert.equal(options.cache, "no-store");
      if (path.includes("/media-objects/")) return Response.json(media);
      if (options.method === "GET")
        return Response.json(
          { error: { code: "NOT_FOUND", message: "Не найдено" } },
          { status: 404 },
        );
      writes.push({ path, method: options.method, body: JSON.parse(options.body) });
      if (options.method === "POST")
        return Response.json({ ...draft, body: "other tab" });
      return Response.json({ ...draft, ...JSON.parse(options.body), revision: 8 });
    };
    try {
      await render(CreateReviewPage);
      const editor = document.querySelector(".ProseMirror").editor;
      await act(async () =>
        editor.commands.setContent(
          "<h3>Раздел</h3><blockquote><p>Мой ||секрет||</p></blockquote>",
          true,
        ),
      );
      await pause(1100);
      assert.equal(writes.length, 1);
      assert.equal(writes[0].body.mediaObjectType, "movie");
      assert.equal(writes[0].body.mediaObjectId, media.id);
      assert.match(document.querySelector(".ProseMirror").textContent, /Мой/);
      await pause(2600);
      assert.equal(writes.length, 2);
      assert.equal(writes[1].method, "PUT");
      assert.equal(writes[1].path, `/v1/reviews/${draft.id}/draft`);
      assert.equal(writes[1].body.revision, 7);
      assert.match(writes[1].body.body, /Мой \|\|секрет\|\|/);
      assert.doesNotMatch(writes[1].body.body, /data-|class=/);
      assert.match(document.body.textContent, /Сохранено/);
    } finally {
      await cleanup();
    }
  });
  await test("HTML spoilers stay hidden and respond to Enter and Space", async () => {
    try {
      await render(SpoilerText, {
        text: "<h3>Раздел</h3><p>до ||<strong>секрет</strong>|| после</p>",
      });
      const spoiler = document.querySelector('[role="button"]');
      assert.equal(spoiler.getAttribute("aria-expanded"), "false");
      assert.doesNotMatch(document.body.textContent, /секрет/);
      await act(async () =>
        spoiler.dispatchEvent(
          new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        ),
      );
      assert.equal(spoiler.getAttribute("aria-expanded"), "true");
      assert.equal(document.querySelector("strong").textContent.includes("секрет"), true);
      await act(async () =>
        spoiler.dispatchEvent(
          new dom.window.KeyboardEvent("keydown", { key: " ", bubbles: true }),
        ),
      );
      assert.equal(spoiler.getAttribute("aria-expanded"), "false");
    } finally {
      await cleanup();
    }
  });
  await test("a body outside the review-api format is shown only as text", async () => {
    try {
      await render(SpoilerText, {
        text: "<p>до ||секрет|| после<img src=x onerror=alert(1)></p>",
      });
      assert.equal(document.querySelector("img"), null);
      assert.equal(document.querySelector("p"), null);
      assert.match(document.body.textContent, /<img src=x onerror=alert\(1\)>/);
    } finally {
      await cleanup();
    }
  });
  await test("a photo opens large, a spoiler photo is uncovered first", async () => {
    const src = (n) => `/storage/images/${n}1111111-1111-4111-8111-111111111111.webp`;
    const img = (n) => `<img src="${src(n)}" width="640" height="480">`;
    const opened = [];
    try {
      await render(SpoilerText, {
        text: `<p>a</p>${img(1)}||${img(2)}||`,
        photoTitle: "Матрица",
        onPhotoOpen: (index) => opened.push(index),
      });
      const press = (index) =>
        act(async () => document.querySelectorAll(".review-photo")[index].click());
      assert.deepEqual(
        [...document.querySelectorAll("img")].map((node) => node.getAttribute("src")),
        [src(1)],
      );
      await press(1);
      assert.deepEqual(opened, []);
      assert.equal(document.querySelectorAll("img")[1].getAttribute("src"), src(2));
      await press(1);
      await press(0);
      assert.deepEqual(opened, [1, 0]);
      const image = document.querySelector("img");
      assert.equal(image.alt, "Фото 1, обзор «Матрица»");
      await act(async () => image.dispatchEvent(new dom.window.Event("error")));
      assert.match(document.body.textContent, /Фото недоступно/);
      assert.equal(document.querySelectorAll("img").length, 1);
    } finally {
      await cleanup();
    }
  });
  await test("editor actions account for a keyboard covering the viewport", async () => {
    const viewport = new dom.window.EventTarget();
    viewport.height = window.innerHeight;
    viewport.offsetTop = 0;
    Object.defineProperty(window, "visualViewport", {
      value: viewport,
      configurable: true,
    });
    globalThis.fetch = async (url) =>
      Response.json(String(url).includes("/media-objects/") ? media : draft);
    try {
      await render(CreateReviewPage);
      viewport.height = 400;
      await act(async () => viewport.dispatchEvent(new dom.window.Event("resize")));
      assert.equal(
        document
          .querySelector(".create-review")
          .style.getPropertyValue("--review-keyboard-inset"),
        `${window.innerHeight - 400}px`,
      );
    } finally {
      await cleanup();
      delete window.visualViewport;
    }
  });
  await test("reauthentication keeps the editor mounted and switching accounts clears it", async () => {
    const { AuthGate } = await vite.ssrLoadModule("/src/features/auth/ui/AuthGate.tsx");
    const auth = await vite.ssrLoadModule("/src/features/auth/model/authController.ts");
    const tokens = await vite.ssrLoadModule("/src/shared/api/session.ts");
    let account = "11111111-1111-4111-8111-111111111111";
    globalThis.fetch = async (url) => {
      const path = new URL(url).pathname;
      if (path === "/v1/profile")
        return Response.json({
          id: account,
          telegramId: 123,
          username: "test",
          firstName: "Test",
          lastName: "",
          languageCode: "ru",
          isPremium: false,
          needsOnboarding: false,
        });
      if (path.includes("/media-objects/")) return Response.json(media);
      return Response.json(draft);
    };
    const token = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2ln";
    try {
      tokens.setAccessToken(token);
      await render(() =>
        React.createElement(AuthGate, null, React.createElement(CreateReviewPage)),
      );
      await pause();
      await pause();
      const editorNode = document.querySelector(".ProseMirror");
      assert.ok(editorNode);
      await act(async () =>
        editorNode.editor.commands.setContent("<p>Не потерять</p>", true),
      );
      await act(async () => tokens.clearAccessToken());
      assert.equal(document.querySelector(".ProseMirror"), editorNode);
      assert.ok(editorNode.closest("[hidden]"));
      await act(async () => auth.acceptAccessToken(token));
      await pause();
      assert.equal(document.querySelector(".ProseMirror"), editorNode);
      assert.equal(editorNode.closest("[hidden]"), null);
      assert.match(editorNode.textContent, /Не потерять/);
      account = "44444444-4444-4444-8444-444444444444";
      await act(async () => auth.acceptAccessToken(token));
      await pause();
      await pause();
      assert.notEqual(document.querySelector(".ProseMirror"), editorNode);
      assert.doesNotMatch(
        document.querySelector(".ProseMirror").textContent,
        /Не потерять/,
      );
    } finally {
      await cleanup();
    }
  });
  /** A signed-in editor over a stored draft; `api.active = null` breaks the status request. */
  async function withUltimateEditor(state, run) {
    const { AuthGate } = await vite.ssrLoadModule("/src/features/auth/ui/AuthGate.tsx");
    const tokens = await vite.ssrLoadModule("/src/shared/api/session.ts");
    const stored = { ...draft, ...state.stored };
    const api = { active: false, statusCalls: 0, writes: [], bodies: [], ...state };
    globalThis.fetch = async (url, options) => {
      const path = new URL(url).pathname;
      if (path === "/v1/profile")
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
      if (path === "/v1/billing/ultimate") {
        api.statusCalls++;
        if (api.active === null) return Response.json({}, { status: 500 });
        return Response.json({
          active: api.active,
          paidUntil: null,
          priceStars: 50,
          cardPrice: null,
          provider: null,
          supportUrl: "https://t.me/review_support",
        });
      }
      if (path.includes("/media-objects/")) return Response.json(media);
      if (options.method === "GET") return Response.json(stored);
      const sent = options.body ? JSON.parse(options.body) : {};
      api.writes.push(path);
      api.bodies.push(sent);
      if (api.write) return api.write();
      // review-api stores quotes in the text as entities.
      const body = sent.body?.replace(/(?<=>)[^<]+/g, (part) =>
        part.replaceAll('"', "&#34;").replaceAll("'", "&#39;"),
      );
      return Response.json({ ...stored, ...sent, ...(body && { body }), revision: 8 });
    };
    try {
      tokens.setAccessToken("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2ln");
      await render(() =>
        React.createElement(AuthGate, null, React.createElement(CreateReviewPage)),
      );
      await pause();
      await pause();
      await run(api);
    } finally {
      await cleanup();
    }
  }
  const long = "я".repeat(30_000);
  const count = () => document.querySelector(".review-editor__count").textContent;
  const editorText = () => document.querySelector(".ProseMirror").textContent;
  const type = async (text) => {
    await act(async () =>
      document.querySelector(".ProseMirror").editor.commands.setContent(text, true),
    );
    await pause(1100);
  };
  const refetchStatus = async () => {
    await act(() => client.invalidateQueries({ queryKey: ["ultimate"] }));
    await pause();
  };
  const leaveQuestion = async () => {
    let question;
    window.confirm = (text) => {
      question = text;
      return false;
    };
    await act(async () => document.querySelector('a[href="/profile"]').click());
    return question;
  };

  await test("the editor follows the ultimate limit and keeps a text the server calls too long", async () => {
    // The subscription ends while the editor is open.
    const write = () => {
      api.active = false;
      return Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "invalid",
            details: { field: "body", reason: "too_long" },
          },
        },
        { status: 422 },
      );
    };
    let api;
    await withUltimateEditor({ active: true, write }, async (state) => {
      api = state;
      assert.equal(count(), "0/50000");
      assert.equal(document.querySelector('a[href="/ultimate"]'), null);
      await type(long);
      await pause(200);
      assert.equal(api.writes.length, 1);
      assert.equal(api.statusCalls, 2);
      assert.equal(count(), "30000/20000");
      assert.equal(editorText(), long);
      assert.ok(document.querySelector('a[href="/ultimate"]'));
      assert.ok(button("Скопировать текст"));
      assert.match(document.body.textContent, /20\s000/);
      await pause(2800);
      await type(`${long}ещё`);
      await pause(2600);
      assert.equal(api.writes.length, 1);
      assert.match(document.body.textContent, /Текст длиннее 20\s000 символов/);
    });
  });
  await test("a long unsaved text is saved once when the limit grows", async () => {
    await withUltimateEditor({}, async (api) => {
      await type(long);
      assert.match(document.body.textContent, /Текст длиннее 20\s000 символов/);
      api.active = true;
      await refetchStatus();
      await pause(3000);
      assert.equal(api.writes.length, 1);
      assert.equal(count(), "30000/50000");
      assert.match(document.body.textContent, /Сохранено/);
      assert.doesNotMatch(document.body.textContent, /Текст длиннее/);
      assert.equal(button("Скопировать текст"), undefined);
    });
  });
  await test("retry after a length refusal asks the status first", async () => {
    await withUltimateEditor({}, async (api) => {
      await type(long);
      await act(async () => button("Повторить").click());
      await pause(2800);
      assert.equal(api.statusCalls, 2);
      assert.equal(api.writes.length, 0);
      api.active = true;
      await act(async () => button("Повторить").click());
      await pause(3000);
      assert.equal(api.statusCalls, 3);
      assert.equal(api.writes.length, 1);
      assert.match(document.body.textContent, /Сохранено/);
    });
  });
  await test("a text too long to save can be copied, and leaving warns that it will be lost", async () => {
    const copied = [];
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => void copied.push(text) },
      configurable: true,
    });
    const confirm = window.confirm;
    try {
      await withUltimateEditor({}, async () => {
        await act(async () => button("7").click());
        assert.match(await leaveQuestion(), /^Есть несохранённые изменения/);
        assert.equal(button("Скопировать текст"), undefined);
        await type(long);
        const question = await leaveQuestion();
        assert.match(question, /не сохранён/);
        assert.match(question, /пропадут/);
        assert.match(question, /скопируйте/i);
        await act(async () => button("Скопировать текст").click());
        assert.deepEqual(copied, [`<p>${long}</p>`]);
        assert.match(document.body.textContent, /Текст скопирован/);
        await type(`${long}ещё`);
        assert.doesNotMatch(document.body.textContent, /Текст скопирован/);
      });
    } finally {
      window.confirm = confirm;
      delete navigator.clipboard;
    }
  });
  const photoSrc = "/storage/images/11111111-1111-4111-8111-111111111111.webp";
  const photoHtml = `<img src="${photoSrc}" width="640" height="360">`;
  const photoButton = () =>
    document.querySelector('.review-editor__tool[aria-label="Фото"]');
  const refuse = (reason) => () =>
    Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "invalid",
          details: { field: "body", reason },
        },
      },
      { status: 422 },
    );
  await test("an obscene word refuses the publication but not the saved draft", async () => {
    const stored = { rating: 8, title: "Хуйня", body: "<p>текст</p>" };
    for (const field of ["title", "body"]) {
      const write = () =>
        Response.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "invalid review",
              details: { field, reason: "profanity", word: "Хуйня" },
            },
          },
          { status: 422 },
        );
      await withUltimateEditor({ stored, write }, async (api) => {
        await act(async () => button("Опубликовать").click());
        await pause();
        const alerts = [...document.querySelectorAll('[role="alert"]')];
        assert.deepEqual(
          alerts.map((node) => node.textContent),
          ["Уберите мат: «Хуйня»"],
        );
        const title = document.querySelector(".create-review__field input");
        assert.equal(title.getAttribute("aria-invalid"), String(field === "title"));
        assert.equal(
          alerts[0].previousElementSibling.className,
          field === "title" ? "create-review__field" : "review-editor",
        );
        assert.equal(title.value, "Хуйня");
        assert.equal(editorText(), "текст");
        assert.equal(
          document.querySelector(".create-review__status").textContent,
          "Сохранено",
        );
        assert.equal(button("Повторить"), undefined);
        api.write = undefined;
        await type("<p>другой текст</p>");
        assert.equal(document.querySelector('[role="alert"]'), null);
        await act(async () => button("Опубликовать").click());
        await pause(2800);
        const path = `/v1/reviews/${draft.id}`;
        assert.deepEqual(api.writes, [
          `${path}/publish`,
          `${path}/draft`,
          `${path}/publish`,
        ]);
      });
    }
  });
  await test("a photo is a separate block with its own spoiler and delete buttons", async () => {
    const stored = { body: `<p>a</p>${photoHtml}<p>b</p>` };
    await withUltimateEditor({ active: true, stored }, async () => {
      const body = () => document.querySelector(".ProseMirror").editor.getHTML();
      assert.equal(count(), "Фото 1/10 · 2/50000");
      const spoiler = button("Спойлер");
      assert.equal(spoiler.getAttribute("aria-pressed"), "false");
      await act(async () => spoiler.click());
      assert.match(body(), /<img[^>]*data-spoiler="true"/);
      assert.equal(button("Спойлер").getAttribute("aria-pressed"), "true");
      await act(async () => button("Спойлер").click());
      assert.doesNotMatch(body(), /data-spoiler/);
      const image = document.querySelector(".ProseMirror .editor-photo img");
      await act(async () => image.dispatchEvent(new dom.window.Event("error")));
      assert.match(editorText(), /Фото недоступно/);
      await act(async () => button("Удалить").click());
      assert.equal(body(), "<p>a</p><p>b</p>");
      assert.equal(count(), "2/50000");
    });
  });
  await test("without a subscription the photo button leads to ultimate", async () => {
    await withUltimateEditor({}, async (api) => {
      await act(async () => photoButton().click());
      assert.match(
        document.body.textContent,
        /Фото в обзорах доступны с review-hub ultimate/,
      );
      assert.ok(document.querySelector('a[href="/ultimate"]'));
      api.active = true;
      await refetchStatus();
      assert.equal(document.querySelector('a[href="/ultimate"]'), null);
    });
  });
  await test("the eleventh photo is refused before choosing a file", async () => {
    const stored = { body: `<p>a</p>${photoHtml.repeat(10)}` };
    await withUltimateEditor({ active: true, stored }, async () => {
      const tool = document.querySelector('[aria-label="Не больше 10 фото"]');
      await act(async () => tool.click());
      assert.match(
        document.querySelector(".review-editor__note").textContent,
        /Не больше 10 фото/,
      );
    });
  });
  await test("an upload keeps the text editable, holds the publication and inserts the photo", async () => {
    await withUltimateEditor(
      { active: true, stored: { body: "<p>a</p>", rating: 8 } },
      async () => {
        const save = globalThis.fetch;
        let finish;
        let signal;
        globalThis.fetch = async (url, options) => {
          if (!String(url).endsWith("/v1/media/images")) return save(url, options);
          signal = options.signal;
          return new Promise((resolve) => (finish = resolve));
        };
        const canvas = dom.window.HTMLCanvasElement.prototype;
        canvas.getContext = () => ({ drawImage() {}, fillRect() {} });
        canvas.toBlob = (done, type) => done(new Blob(["x"], { type }));
        globalThis.createImageBitmap = async () => ({
          width: 640,
          height: 360,
          close() {},
        });
        const choose = async () => {
          const input = document.querySelector('.review-editor input[type="file"]');
          Object.defineProperty(input, "files", {
            value: [new File(["x"], "a.png", { type: "image/png" })],
            configurable: true,
          });
          await act(async () =>
            input.dispatchEvent(new dom.window.Event("change", { bubbles: true })),
          );
          await pause();
        };
        await choose();
        assert.match(document.body.textContent, /Загружаем фото…/);
        assert.equal(
          document.querySelector(".ProseMirror").getAttribute("contenteditable"),
          "true",
        );
        assert.equal(button("Опубликовать").disabled, true);
        await act(async () =>
          finish(
            Response.json(
              { id: draft.id, url: photoSrc, width: 640, height: 360 },
              { status: 201 },
            ),
          ),
        );
        await pause();
        assert.equal(count(), "Фото 1/10 · 1/50000");
        assert.equal(button("Опубликовать").disabled, false);

        await choose();
        await act(async () =>
          finish(
            Response.json(
              { error: { code: "RATE_LIMITED", message: "slow" } },
              { status: 429 },
            ),
          ),
        );
        await pause();
        assert.match(document.body.textContent, /Слишком много загрузок/);
        assert.equal(count(), "Фото 1/10 · 1/50000");

        await choose();
        await act(async () => root.unmount());
        assert.equal(signal.aborted, true);
        root = undefined;
        delete globalThis.createImageBitmap;
      },
    );
  });
  await test("saving a text with quotes leaves the cursor where the person writes", async () => {
    await withUltimateEditor({ active: true }, async (api) => {
      const { editor } = document.querySelector(".ProseMirror");
      // The cursor stands in the first paragraph before the autosave answers.
      await act(async () => {
        editor.commands.setContent(`<p>Don't "stop"</p><p>end</p>`, true);
        editor.commands.setTextSelection(4);
      });
      await pause(2800);
      assert.equal(api.writes.length, 1);
      assert.match(document.body.textContent, /Сохранено/);
      assert.equal(editor.state.selection.from, 4);
      assert.equal(editorText(), `Don't "stop"end`);
    });
  });
  await test("a photo refusal keeps the text and saves it once the subscription is back", async () => {
    const write = refuse("ultimate_required");
    const confirm = window.confirm;
    try {
      await withUltimateEditor({ active: true, write }, async (api) => {
        api.active = false;
        await type("<p>текст</p>");
        await pause(200);
        assert.equal(api.writes.length, 1);
        assert.equal(api.statusCalls, 2);
        assert.match(document.body.textContent, /Фото в обзорах доступны/);
        assert.match(await leaveQuestion(), /не сохранён/);
        api.write = undefined;
        api.active = true;
        await refetchStatus();
        await pause(3000);
        assert.equal(api.writes.length, 2);
        assert.match(document.body.textContent, /Сохранено/);
      });
    } finally {
      window.confirm = confirm;
    }
  });
  await test("photo errors of the server are explained", async () => {
    for (const [reason, text] of [
      ["too_many_photos", /Не больше 10 фото в обзоре\./],
      ["photo_not_found", /Одно из фото недоступно\. Удалите его и сохраните ещё раз\./],
    ])
      await withUltimateEditor({ active: true, write: refuse(reason) }, async () => {
        await type("<p>текст</p>");
        assert.match(document.body.textContent, text);
      });
  });
  await test("the photo that the server no longer has is marked in the editor", async () => {
    const gone = photoHtml.replaceAll("1", "2");
    const stored = { body: `<p>a</p>${photoHtml}${gone}<p>b</p>` };
    const write = refuse("photo_not_found");
    await withUltimateEditor({ active: true, stored, write }, async (api) => {
      const answer = globalThis.fetch;
      const checked = [];
      globalThis.fetch = async (url, options) => {
        if (!String(url).startsWith("/storage/")) return answer(url, options);
        checked.push([options.method, options.cache]);
        return new Response(null, { status: gone.includes(url) ? 404 : 200 });
      };
      const { editor } = document.querySelector(".ProseMirror");
      const marks = () =>
        [...document.querySelectorAll(".editor-photo")].map((photo) =>
          /Фото недоступно/.test(photo.textContent),
        );
      await act(async () => editor.commands.insertContentAt(1, "x"));
      assert.deepEqual(marks(), [false, false]);
      await pause(1200);
      assert.deepEqual(marks(), [false, true]);
      assert.deepEqual(checked, [
        ["HEAD", "no-store"],
        ["HEAD", "no-store"],
      ]);
      assert.equal(api.bodies[0].photosShown, true);
    });
  });
  await test("a failed status request lifts an earlier ordinary limit", async () => {
    await withUltimateEditor({}, async (api) => {
      assert.equal(count(), "0/20000");
      api.active = null;
      await refetchStatus();
      assert.equal(count(), "0/50000");
    });
  });
  await test("a stored long draft is published after the subscription has ended", async () => {
    await withUltimateEditor({ stored: { rating: 8, body: long } }, async (api) => {
      assert.equal(count(), "30000/20000");
      await act(async () => button("Опубликовать").click());
      await pause();
      assert.deepEqual(api.writes, [`/v1/reviews/${draft.id}/publish`]);
    });
  });
} finally {
  await vite.close();
  dom.window.close();
}
