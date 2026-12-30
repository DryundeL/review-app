import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";

const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const vite = await createServer({
  configFile: false,
  esbuild: { jsx: "automatic" },
  ssr: { resolve: { externalConditions: ["node", "module-sync"] } },
  resolve: { alias: { "@/features/auth": "/test-auth", "@": resolve("src") } },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  plugins: [
    {
      name: "card-auth",
      enforce: "pre",
      resolveId: (id) => (id === "/test-auth" ? "\0test-auth" : undefined),
      load: (id) =>
        id === "\0test-auth"
          ? "export const useAuthSession = () => ({ profile: globalThis.testProfile });"
          : undefined,
    },
  ],
});
const id = (n) => `11111111-1111-4111-8111-1111111111${String(n).padStart(2, "0")}`;
const DAY = 24 * 60 * 60 * 1000;
const battle = (votes, extra = {}) => ({
  id: id(99),
  question: "Что лучше?",
  votesCount: votes.reduce((sum, count) => sum + (count ?? 0), 0),
  options: votes.map((votesCount, i) => ({
    id: id(i),
    title: `Вариант ${i}`,
    imageUrl: "",
    ...(votesCount === undefined ? {} : { votesCount }),
  })),
  ended: false,
  ...extra,
});
const hidden = (n) => Array.from({ length: n }, () => undefined);
const originalFetch = globalThis.fetch;

try {
  const { BattleCard } = await vite.ssrLoadModule("/src/widgets/BattleCard/index.ts");
  const text = () => document.getElementById("root").textContent;
  const options = () => [...document.querySelectorAll(".battle-card__option")];
  const winners = () => [...document.querySelectorAll(".battle-card__option--winner")];

  async function show(node, client, run) {
    const root = createRoot(document.getElementById("root"));
    await act(async () =>
      root.render(
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(MemoryRouter, null, node),
        ),
      ),
    );
    try {
      await run();
    } finally {
      await act(async () => root.unmount());
      client.clear();
    }
  }
  const card = (value, run) =>
    show(React.createElement(BattleCard, { battle: value }), new QueryClient(), run);

  await test("more than 4 options are rows", async () => {
    globalThis.testProfile = null;
    for (const n of [2, 4, 5, 8])
      await card(battle(hidden(n)), () => {
        assert.equal(options().length, n);
        const rows = document.querySelector(".battle-card__options--rows");
        assert.equal(rows !== null, n > 4, `${n} options`);
      });
  });

  await test("a finished battle shows the winner to a guest and takes no votes", async () => {
    await card(battle([3, 1], { ended: true }), () => {
      assert.match(text(), /Завершена/);
      assert.ok(options().every((option) => option.disabled));
      assert.equal(winners().length, 1);
      assert.match(winners()[0].textContent, /Вариант 0/);
      assert.match(winners()[0].textContent, /Победитель/);
      assert.doesNotMatch(text(), /Ничья/);
    });
  });

  await test("a draw marks every leader, a battle without votes marks nobody", async () => {
    await card(battle([2, 2, 1], { ended: true }), () => {
      assert.match(text(), /Ничья/);
      assert.equal(winners().length, 2);
    });
    await card(battle([0, 0], { ended: true }), () => {
      assert.match(text(), /Завершена, никто не проголосовал/);
      assert.equal(winners().length, 0);
    });
  });

  await test("a running battle tells the time left and hides the leader", async () => {
    const endsAt = new Date(Date.now() + 2 * DAY).toISOString();
    await card(battle([3, 1], { endsAt }), () => {
      assert.match(text(), /До конца: 2 дня/);
      assert.equal(winners().length, 0);
      assert.ok(options().every((option) => !option.disabled));
    });
    await card(battle(hidden(2)), () => assert.doesNotMatch(text(), /До конца/));
  });

  const running = battle(hidden(2), {
    endsAt: new Date(Date.now() - 1000).toISOString(),
  });
  const server = (read) => {
    const asked = [];
    globalThis.fetch = async (url, init = {}) => {
      const method = init.method ?? "GET";
      asked.push(`${method} ${new URL(url, "http://localhost").pathname}`);
      if (method === "PUT")
        return Response.json(
          { error: { code: "BATTLE_ENDED", message: "battle ended" } },
          { status: 409 },
        );
      return read();
    };
    return asked;
  };
  function FeedCard() {
    const { data } = useQuery({ queryKey: ["feed"], enabled: false });
    return React.createElement(BattleCard, { battle: data.pages[0].items[0].battle });
  }
  const feed = () => {
    const client = new QueryClient();
    client.setQueryData(["feed"], {
      pages: [{ items: [{ kind: "battle", battle: running }], nextCursor: null }],
      pageParams: [undefined],
    });
    return client;
  };
  const voteOnce = async () => {
    await act(async () => options()[0].click());
    for (let i = 0; i < 250 && !/Завершена|завершено/.test(text()); i++)
      await act(() => new Promise((done) => setTimeout(done, 20)));
  };

  await test("a vote after the end shows the result in the feed instead of an error", async () => {
    globalThis.testProfile = { id: id(50) };
    const asked = server(() =>
      Response.json({
        ...battle([1, 4], { ended: true, endsAt: running.endsAt }),
        author: { id: id(51), username: "ann" },
        createdAt: "2026-12-25T10:00:00Z",
      }),
    );
    await show(React.createElement(FeedCard), feed(), async () => {
      await voteOnce();
      assert.equal(asked.filter((line) => line.startsWith("GET")).length, 1);
      assert.match(text(), /Завершена/);
      assert.match(winners()[0].textContent, /Вариант 1/);
      assert.equal(document.querySelector('[role="alert"]'), null);
    });
  });

  await test("if the result cannot be read, the card says that voting has ended", async () => {
    server(() => Response.json({ error: { code: "NOT_FOUND" } }, { status: 403 }));
    await show(React.createElement(FeedCard), feed(), async () => {
      await voteOnce();
      assert.match(
        document.querySelector('[role="alert"]').textContent,
        /Голосование завершено/,
      );
    });
  });
} finally {
  globalThis.fetch = originalFetch;
  await vite.close();
}
