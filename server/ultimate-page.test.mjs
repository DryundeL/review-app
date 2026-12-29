import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { JSDOM, VirtualConsole } from "jsdom";
import { createServer } from "vite";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";

// jsdom cannot leave the page; it reports the attempt instead.
let left = 0;
const virtualConsole = new VirtualConsole();
virtualConsole.on("jsdomError", (error) => {
  if (/navigation/.test(error.message)) left++;
});
const dom = new JSDOM('<div id="root"></div>', {
  url: "http://localhost/ultimate",
  virtualConsole,
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  sessionStorage: dom.window.sessionStorage,
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  MutationObserver: dom.window.MutationObserver,
  IS_REACT_ACT_ENVIRONMENT: true,
});
// On import react-query decides by `window` whether it is on a server, where it does not poll.
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
window.matchMedia = () => ({ matches: true });
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const { UltimatePage } = await vite.ssrLoadModule(
  "/src/pages/UltimatePage/ui/UltimatePage.tsx",
);
const { PlatformProvider } = await vite.ssrLoadModule("/src/shared/platform/index.ts");
const i18n = await vite.ssrLoadModule("/src/shared/i18n/index.ts");

const DAY = 86_400_000;
const inDays = (days) => new Date(Date.now() + days * DAY).toISOString();
const none = {
  active: false,
  paidUntil: null,
  priceStars: 50,
  cardPrice: { amount: 9900, currency: "RUB" },
  provider: null,
  supportUrl: "https://t.me/review_support",
};
const paid = (provider, days) => ({
  ...none,
  active: true,
  paidUntil: inDays(days),
  provider,
});
const INVOICE = "https://t.me/$invoice_1";

const text = () => document.body.textContent;
const status = () => document.querySelector('[role="status"]').textContent;
const button = (label) =>
  [...document.querySelectorAll("button")].find((node) => label.test(node.textContent));
const stars = () => button(/50 ⭐/);
const card = () => button(/99\s₽/);
const link = () => document.querySelector(`a[href="${INVOICE}"]`);
const click = (node) => act(async () => node.click());
const flush = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(0);
    }
  });
async function tick(ms) {
  for (let passed = 0; passed < ms; passed += 1000) {
    await act(async () => mock.timers.tick(1000));
    await flush();
  }
}
const comeBack = async () => {
  await act(async () => window.dispatchEvent(new dom.window.Event("focus")));
  await flush();
};

/** `openInvoice` makes the page run in the Mini App of a client that has it. */
async function withPage({ initial = none, telegram, openInvoice, fail }, run) {
  const api = { status: initial, asked: 0, links: [], fail };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    if (path === "/v1/billing/ultimate") {
      api.asked++;
      return Response.json(api.status);
    }
    api.links.push(path);
    assert.equal(options.method, "POST");
    await api.hold;
    if (api.fail)
      return Response.json(
        { error: { code: api.fail[1], message: "server text" } },
        { status: api.fail[0] },
      );
    return Response.json({
      url: path.endsWith("/invoice") ? INVOICE : "https://pay.example/1",
    });
  };
  if (telegram || openInvoice)
    window.Telegram = {
      WebApp: {
        initData: "test",
        ready() {},
        openLink() {},
        isVersionAtLeast: () => Boolean(openInvoice),
        openInvoice,
      },
    };
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: Date.now() });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let root;
  api.client = client;
  api.open = async () => {
    root = createRoot(document.getElementById("root"));
    await act(async () =>
      root.render(
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(
            PlatformProvider,
            null,
            React.createElement(MemoryRouter, null, React.createElement(UltimatePage)),
          ),
        ),
      ),
    );
    await flush();
  };
  api.leave = async () => {
    await act(async () => root?.unmount());
    root = undefined;
  };
  try {
    await api.open();
    await run(api);
  } finally {
    await api.leave();
    client.clear();
    mock.timers.reset();
    sessionStorage.clear();
    delete window.Telegram;
    globalThis.fetch = originalFetch;
  }
}

try {
  await test("the website sells for Stars and by card, only after the terms are accepted", async () => {
    await withPage({}, async (api) => {
      assert.match(text(), /50 ⭐ каждые 30 дней/);
      assert.match(text(), /Обзоры до 50\s000 символов/);
      assert.match(text(), /99\s₽ один раз за 30 дней/);
      assert.match(text(), /в течение 7 дней/);
      assert.equal(stars().disabled, true);
      assert.equal(card().disabled, true);
      const accept = document.querySelector('input[type="checkbox"]');
      assert.match(accept.closest("label").textContent, /условия/);
      await click(accept);
      assert.equal(stars().disabled, false);
      assert.equal(card().disabled, false);
      await click(accept);
      assert.equal(stars().disabled, true);
      assert.ok(document.querySelector(`a[href="${none.supportUrl}"]`));
      assert.equal(status(), "");
      await tick(10_000);
      assert.equal(api.asked, 1);
    });
  });

  await test("Telegram never sees the card, whatever the state", async () => {
    const states = [none, paid("stars", 20), paid("stars", -0.5)];
    states.push(paid("yookassa", 20), paid("yookassa", 2), paid("yookassa", -0.5));
    for (const locale of ["ru", "en"]) {
      i18n.setLocaleProvider(() => locale);
      try {
        for (const initial of states)
          await withPage(
            { initial, telegram: true, fail: [503, "UNAVAILABLE"] },
            async () => {
              const check = () =>
                assert.doesNotMatch(
                  text(),
                  /₽|RUB|99|карт|СБП|SBP|\bcard|YooKassa|сайт|website/i,
                );
              assert.match(text(), locale === "ru" ? /50 ⭐ каждые/ : /50 ⭐ every/);
              check();
              if (!stars()) return;
              await click(document.querySelector('input[type="checkbox"]'));
              await click(stars());
              await flush();
              assert.ok(document.querySelector('[role="alert"]'));
              check();
            },
          );
      } finally {
        i18n.setLocaleProvider(() => "ru");
      }
    }
  });

  await test("without YooKassa keys the website sells for Stars only", async () => {
    await withPage({ initial: { ...none, cardPrice: null } }, async () => {
      assert.ok(stars());
      assert.equal(card(), undefined);
      assert.doesNotMatch(text(), /₽|карт/i);
    });
  });

  await test("a double click on the website makes one invoice and shows its link", async () => {
    await withPage({}, async (api) => {
      await click(document.querySelector('input[type="checkbox"]'));
      await act(async () => {
        const pay = stars();
        pay.click();
        pay.click();
        card().click();
      });
      await flush();
      assert.deepEqual(api.links, ["/v1/billing/ultimate/invoice"]);
      assert.match(link().textContent, /Открыть в Telegram/);
      assert.equal(link().target, "_blank");
      assert.equal(document.activeElement, link());
      assert.match(status(), /Счёт готов/);
      await comeBack();
      await tick(6000);
      assert.equal(api.asked, 2, "an unopened link is not waited for");

      link().addEventListener("click", (event) => event.preventDefault());
      await click(link());
      await comeBack();
      assert.match(status(), /Ждём подтверждение/);
      api.status = paid("stars", 30);
      await tick(2000);
      assert.match(status(), /Оплачено до/);
      const { asked } = api;
      await tick(10_000);
      assert.equal(api.asked, asked, "asking stops after success");
      assert.equal(stars(), undefined);
      assert.equal(link(), null);
      assert.equal(document.activeElement, document.querySelector('[role="status"]'));
    });
  });

  await test("the buttons keep focus but do nothing while a link is being made", async () => {
    let close;
    const openInvoice = (_url, callback) => (close = callback);
    await withPage({ openInvoice }, async (api) => {
      await click(document.querySelector('input[type="checkbox"]'));
      stars().focus();
      await click(stars());
      await flush();
      assert.equal(stars().getAttribute("aria-disabled"), "true");
      assert.equal(stars().getAttribute("aria-busy"), "true");
      await click(stars());
      await flush();
      assert.equal(api.links.length, 1);
      await act(async () => close("cancelled"));
      await flush();
      assert.equal(document.activeElement, stars());
      assert.equal(stars().getAttribute("aria-disabled"), "false");
      assert.equal(status(), "");
      assert.equal(document.querySelector('[role="alert"]'), null);
    });
  });

  await test("a payment in the Mini App is confirmed by the status and refreshes the shop", async () => {
    for (const result of ["paid", "pending"]) {
      const opened = [];
      const openInvoice = (url, callback) => {
        opened.push(url);
        callback(result);
      };
      await withPage({ openInvoice }, async (api) => {
        api.client.setQueryData(["gamification-me"], {});
        await click(document.querySelector('input[type="checkbox"]'));
        await click(stars());
        await flush();
        assert.deepEqual(opened, [INVOICE]);
        assert.match(status(), /Ждём подтверждение/);
        assert.equal(link(), null);
        api.status = paid("stars", 30);
        await tick(2000);
        assert.match(status(), /Оплачено до/);
        assert.match(text(), /Мои звёзды/);
        assert.equal(api.client.getQueryState(["gamification-me"]).isInvalidated, true);
      });
    }
  });

  await test("a failed payment and a client without invoices", async () => {
    await withPage({ openInvoice: (_url, done) => done("failed") }, async () => {
      await click(document.querySelector('input[type="checkbox"]'));
      await click(stars());
      await flush();
      assert.match(document.querySelector('[role="alert"]').textContent, /не прошёл/);
      assert.equal(stars().getAttribute("aria-disabled"), "false");
    });
    await withPage({ telegram: true }, async () => {
      await click(document.querySelector('input[type="checkbox"]'));
      await click(stars());
      await flush();
      assert.ok(link());
    });
  });

  await test("a return from YooKassa is waited for a minute, then can be checked again", async () => {
    await withPage({}, async (api) => {
      await click(document.querySelector('input[type="checkbox"]'));
      await click(card());
      await flush();
      assert.deepEqual(api.links, ["/v1/billing/ultimate/checkout"]);
      assert.equal(left, 1);
      assert.equal(card().getAttribute("aria-disabled"), "true");
      await api.leave();

      await api.open();
      assert.match(status(), /Ждём подтверждение/);
      await tick(61_000);
      assert.match(status(), /Платёж ещё обрабатывается/);
      let { asked } = api;
      assert.ok(asked >= 28 && asked <= 33, `asked ${asked}`);
      await tick(10_000);
      assert.equal(api.asked, asked, "asking stops after a minute");
      await comeBack();
      assert.equal(api.asked, asked + 1);

      const again = button(/Проверить ещё раз/);
      again.focus();
      await click(again);
      await flush();
      assert.match(status(), /Ждём подтверждение/);
      assert.equal(document.activeElement, document.querySelector('[role="status"]'));
      await api.leave();
      asked = api.asked;
      await tick(10_000);
      assert.equal(api.asked, asked, "asking stops when the page is left");

      await api.open();
      api.status = paid("yookassa", 30);
      await tick(2000);
      assert.match(status(), /Оплачено до/);
      assert.match(text(), /не продлевается сама/);
      await api.leave();
      asked = api.asked;
      await api.open();
      await tick(6000);
      assert.ok(api.asked <= asked + 1, "the next visit is an ordinary one");
    });
  });

  await test("a link that comes after the page is left opens nothing", async () => {
    await withPage({}, async (api) => {
      const before = left;
      let release;
      api.hold = new Promise((resolve) => (release = resolve));
      await click(document.querySelector('input[type="checkbox"]'));
      await act(async () => card().click());
      await api.leave();
      release();
      await flush();
      assert.equal(api.links.length, 1);
      assert.equal(left, before);
      await api.open();
      assert.equal(status(), "");
    });
  });

  await test("a card renewal is confirmed by a later date, not by the active status", async () => {
    const before = paid("yookassa", 2);
    await withPage({ initial: before }, async (api) => {
      assert.equal(stars(), undefined);
      await click(document.querySelector('input[type="checkbox"]'));
      await click(card());
      await flush();
      await api.leave();
      await api.open();
      await tick(4000);
      assert.match(status(), /Ждём подтверждение/);
      api.status = { ...before, paidUntil: inDays(32) };
      await tick(2000);
      assert.doesNotMatch(status(), /Ждём/);
      assert.equal(card(), undefined);
    });
  });

  await test("what an active subscription can buy", async () => {
    for (const [initial, canStars, canCard] of [
      [paid("stars", 20), false, false],
      [paid("stars", 2), false, false],
      [paid("yookassa", 4), false, false],
      [paid("yookassa", 2), false, true],
      [paid("stars", -0.5), true, true],
      [paid("yookassa", -0.5), true, true],
    ])
      await withPage({ initial }, async () => {
        const name = `${initial.provider} ${initial.paidUntil}`;
        assert.equal(Boolean(stars()), canStars, name);
        assert.equal(Boolean(card()), canCard, name);
        assert.equal(
          Boolean(document.querySelector('input[type="checkbox"]')),
          canStars || canCard,
          name,
        );
      });
    await withPage({ initial: paid("stars", -0.5) }, async () => {
      assert.match(status(), /закончился/);
      assert.match(text(), /продление ещё может прийти/);
    });
  });

  await test("refusals: already active refreshes the status, others are explained", async () => {
    await withPage({ fail: [409, "ALREADY_ACTIVE"] }, async (api) => {
      await click(document.querySelector('input[type="checkbox"]'));
      api.status = paid("stars", 20);
      await click(stars());
      await flush();
      assert.equal(document.querySelector('[role="alert"]'), null);
      assert.match(status(), /Оплачено до/);
    });
    for (const [fail, expected] of [
      [[429, "RATE_LIMITED"], /Слишком много/],
      [[503, "UNAVAILABLE"], /Не удалось начать оплату/],
      [[404, "NOT_FOUND"], /Не удалось начать оплату/],
    ])
      await withPage({ fail }, async (api) => {
        await click(document.querySelector('input[type="checkbox"]'));
        await click(card());
        await flush();
        const alert = document.querySelector('[role="alert"]').textContent;
        assert.match(alert, expected);
        assert.doesNotMatch(alert, /server text/);
        assert.equal(api.links.length, 1);
        assert.equal(card().getAttribute("aria-disabled"), "false");
      });
  });
} finally {
  await vite.close();
  dom.window.close();
}
