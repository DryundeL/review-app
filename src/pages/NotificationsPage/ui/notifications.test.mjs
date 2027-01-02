import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const dom = new JSDOM('<div id="root"></div>', {
  url: "http://localhost",
  pretendToBeVisual: true,
});
dom.window.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
});
/** Последний наблюдатель за концом списка: в jsdom прокрутки нет. */
let reachEnd = () => {};
class FakeObserver {
  constructor(callback) {
    this.callback = callback;
  }
  observe() {
    reachEnd = () => this.callback([{ isIntersecting: true }]);
  }
  unobserve() {}
  disconnect() {
    reachEnd = () => {};
  }
}
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  MutationObserver: dom.window.MutationObserver,
  IntersectionObserver: FakeObserver,
  getComputedStyle: dom.window.getComputedStyle,
  requestAnimationFrame: (callback) => setTimeout(callback, 0),
  cancelAnimationFrame: clearTimeout,
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, "navigator", {
  value: dom.window.navigator,
  configurable: true,
});

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const { NotificationsPage } = await server.ssrLoadModule(
  "/src/pages/NotificationsPage/index.ts",
);

const uuid = (n) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const actorId = uuid(900);
const makeNote = (n, extra = {}) => ({
  id: uuid(n),
  type: "like",
  title: "Лайк обзору",
  body: "@ann ставит лайк обзору «Дюна»",
  count: 1,
  actors: [{ id: actorId, name: "@ann", username: "ann" }],
  subject: "Дюна",
  actorId,
  reviewId: uuid(800),
  parentCommentId: null,
  isRead: false,
  createdAt: new Date().toISOString(),
  ...extra,
});
const request = makeNote(1, {
  type: "follow_request",
  body: "@ann хочет подписаться на вас",
  subject: undefined,
  reviewId: undefined,
});

const originalFetch = globalThis.fetch;
/** Мини-API: состояние меняют тесты, calls — запросы вида «PATCH /v1/…». */
async function withPage(state, run) {
  const calls = [];
  const api = { requesters: [], fail: () => null, ...state };
  globalThis.fetch = async (input, init) => {
    const url = new URL(input, "http://localhost");
    const path = url.pathname.slice(url.pathname.indexOf("/v1/"));
    const key = `${init?.method ?? "GET"} ${path}`;
    calls.push(key + url.search);
    const status = api.fail(key, url.searchParams);
    if (status) return Response.json({}, { status });
    if (key === "GET /v1/notifications") {
      const offset = Number(url.searchParams.get("offset"));
      return Response.json({ items: api.items.slice(offset, offset + 20) });
    }
    if (key === "GET /v1/notifications/unread")
      return Response.json({ count: api.items.filter((item) => !item.isRead).length });
    if (key === "GET /v1/profile/follow-requests")
      return Response.json({
        items: api.requesters.map((userId) => ({
          userId,
          username: "ann",
          isFollowing: false,
          createdAt: "2026-12-27T14:00:00Z",
        })),
      });
    if (path.endsWith("/read"))
      api.items = api.items.map((item) =>
        path === "/v1/notifications/read" || path.includes(item.id)
          ? { ...item, isRead: true }
          : item,
      );
    if (path.includes("/follow-requests/")) api.requesters = [];
    return new Response(null, { status: 204 });
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () =>
      root.render(
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(MemoryRouter, null, React.createElement(NotificationsPage)),
        ),
      ),
    );
    await settle();
    await run({ api, calls, client });
  } finally {
    await act(async () => root.unmount());
    client.clear();
    globalThis.fetch = originalFetch;
  }
}
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
}
const cards = () => [...document.querySelectorAll(".notes__item")];
const button = (label) =>
  [...document.querySelectorAll("button")].find((node) => node.textContent === label);

try {
  await test("an achievement shows a medal, is read on press and refreshes the board", async () => {
    const achievement = {
      type: "achievement",
      body: "Получено новое достижение",
      actors: [],
      subject: undefined,
      actorId: undefined,
      reviewId: undefined,
    };
    await withPage(
      {
        items: [makeNote(1, achievement), makeNote(2, { ...achievement, isRead: true })],
      },
      async ({ calls, client }) => {
        const board = ["profile-achievements", actorId];
        for (const [index, card] of cards().entries()) {
          client.setQueryDefaults(board, { gcTime: Infinity });
          client.setQueryData(board, { achievements: [] });
          assert.ok(card.querySelector(".notes__icon--achievement circle"));
          const link = card.querySelector(".notes__link");
          assert.equal(link.getAttribute("href"), "/achievements");
          await act(async () => link.click());
          await settle();
          assert.equal(client.getQueryState(board).isInvalidated, true, `card ${index}`);
        }
        const reads = calls.filter((call) => call.endsWith("/read"));
        assert.equal(reads.length, 1);
        assert.ok(reads[0].includes(uuid(1)));
      },
    );
  });

  await test("cards show faces, battles stay anonymous, unknown types have no link", async () => {
    const people = [actorId, uuid(901), uuid(902)].map((id, n) => ({
      id,
      name: ["@ann", "Макс", "Ким"][n],
    }));
    await withPage(
      {
        items: [
          makeNote(1, { count: 100, actors: people }),
          makeNote(2, {
            type: "battle_vote",
            body: "В битве «Кто?» уже 12 голосов",
            count: 12,
            actors: [],
            actorId: undefined,
            subject: "Кто?",
            battleId: uuid(700),
          }),
          makeNote(3, { type: "brand_new", body: "Что-то новое" }),
        ],
      },
      () => {
        const [like, battle, unknown] = cards();
        assert.deepEqual(
          [...like.querySelectorAll(".user-avatar")].map((node) => node.textContent),
          ["A", "М"],
        );
        assert.equal(battle.querySelector(".user-avatar"), null);
        assert.equal(
          battle.querySelector("a").getAttribute("href"),
          `/battles/${uuid(700)}`,
        );
        assert.equal(unknown.querySelector("a"), null);
        assert.match(unknown.textContent, /Что-то новое/);
      },
    );
  });

  await test("the next page is appended without repeats", async () => {
    const items = Array.from({ length: 25 }, (_, n) => makeNote(n + 1));
    await withPage({ items }, async ({ api, calls }) => {
      assert.equal(cards().length, 20);
      // Пока читали первую страницу, пришло уведомление: вторая начнётся с повтора.
      api.items = [makeNote(99), ...items];
      await act(async () => reachEnd());
      await settle();
      assert.ok(calls.includes("GET /v1/notifications?limit=20&offset=20"));
      assert.equal(cards().length, 25);
    });
  });

  await test("a failed next page keeps the list and offers a retry", async () => {
    let broken = true;
    const items = Array.from({ length: 21 }, (_, n) => makeNote(n + 1));
    await withPage(
      {
        items,
        fail: (_key, query) => (broken && query.get("offset") === "20" ? 500 : null),
      },
      async () => {
        await act(async () => reachEnd());
        await settle();
        assert.equal(cards().length, 20);
        assert.match(
          document.querySelector(".notes__more").textContent,
          /Не удалось загрузить/,
        );
        broken = false;
        await act(async () => button("Ещё").click());
        await settle();
        assert.equal(cards().length, 21);
      },
    );
  });

  await test("reading lowers the counter and rolls back on error", async () => {
    let status = null;
    await withPage(
      {
        items: [makeNote(1), makeNote(2)],
        fail: (key) => (key.startsWith("PATCH") ? status : null),
      },
      async ({ client }) => {
        const unread = () => client.getQueryData(["notifications-unread"]).count;
        const click = (n) =>
          act(async () => cards()[n].querySelector(".notes__link").click());
        await click(0);
        await settle();
        assert.equal(unread(), 1);
        assert.equal(document.querySelectorAll(".notes__item--unread").length, 1);
        status = 500;
        await click(1);
        await settle();
        assert.equal(unread(), 1);
        assert.equal(document.querySelectorAll(".notes__item--unread").length, 1);
        status = null;
        await act(async () => button("Прочитать все").click());
        await settle();
        assert.equal(unread(), 0);
        assert.equal(button("Прочитать все"), undefined);
      },
    );
  });

  await test("a double click accepts a request once and reads the card", async () => {
    await withPage({ items: [request], requesters: [actorId] }, async ({ calls }) => {
      const accept = button("Принять");
      assert.equal(accept.closest("a"), null);
      await act(async () => {
        accept.click();
        accept.click();
      });
      await settle();
      assert.equal(calls.filter((call) => call.startsWith("PUT")).length, 1);
      assert.match(cards()[0].textContent, /Заявка принята/);
      assert.equal(button("Принять"), undefined);
      assert.equal(document.querySelector(".notes__item--unread"), null);
    });
  });

  await test("request: cancelled, gone and failed", async () => {
    await withPage({ items: [request] }, () => {
      assert.equal(button("Принять"), undefined);
      assert.equal(
        cards()[0].querySelector("a").getAttribute("href"),
        "/profile?tab=requests",
      );
    });
    let status = 500;
    await withPage(
      {
        items: [request],
        requesters: [actorId],
        fail: (key) => (key.startsWith("DELETE") ? status : null),
      },
      async () => {
        await act(async () => button("Отклонить").click());
        await settle();
        assert.ok(cards()[0].querySelector('[role="alert"]'));
        assert.equal(button("Отклонить").disabled, false);
        status = 404;
        await act(async () => button("Отклонить").click());
        await settle();
        assert.match(cards()[0].textContent, /Заявки уже нет/);
        assert.equal(button("Отклонить"), undefined);
      },
    );
  });

  await test("an empty inbox invites to write a review", async () => {
    await withPage({ items: [] }, () => {
      assert.match(document.body.textContent, /Пока тихо/);
      assert.ok(document.querySelector('a[href="/create"]'));
    });
  });
} finally {
  await server.close();
  dom.window.close();
}
