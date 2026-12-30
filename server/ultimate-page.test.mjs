import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { mock } from "node:test";
import { runInNewContext } from "node:vm";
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
  Image: dom.window.Image,
  Element: dom.window.Element,
  Node: dom.window.Node,
  MutationObserver: dom.window.MutationObserver,
  IS_REACT_ACT_ENVIRONMENT: true,
});
// On import react-query decides by `window` whether it is on a server, where it does not poll.
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
window.matchMedia = () => ({ matches: true });

window.Element.prototype.scrollIntoView = () => {};
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const { UltimatePage } = await vite.ssrLoadModule(
  "/src/pages/UltimatePage/ui/UltimatePage.tsx",
);
const { PlatformProvider } = await vite.ssrLoadModule("/src/shared/platform/index.ts");
const auth = await vite.ssrLoadModule("/src/features/auth/index.ts");
const { acceptAccessToken, bootstrapAuth } = await vite.ssrLoadModule(
  "/src/features/auth/model/authController.ts",
);
const { clearAccessToken } = await vite.ssrLoadModule("/src/shared/api/session.ts");
bootstrapAuth();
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
const stars = () => button(/^(Подписаться|Subscribe)$/);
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

const accept = () => click(document.querySelector('input[type="checkbox"]'));
const signIn = async (api, account) => {
  api.account = account;
  await act(async () =>
    acceptAccessToken("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2ln"),
  );
  await flush();
  assert.equal(auth.currentAccountId(), account);
};
const LATE = /Подтверждения оплаты пока нет\. Если вы уже оплатили/;

const restore = async (persisted) => {
  const event = new dom.window.Event("pageshow");
  Object.defineProperty(event, "persisted", { value: persisted });
  await act(async () => window.dispatchEvent(event));
  await flush();
};
const bootstrapScript = readFileSync(
  new URL("../public/telegram-bootstrap.js", import.meta.url),
  "utf8",
);
/** Runs the real start script of a document opened with this hash; its SDK never loads. */
const bootstrap = (hash) =>
  runInNewContext(bootstrapScript, {
    window: { location: { hash }, sessionStorage },
    document: {
      documentElement: { setAttribute() {} },
      createElement: () => ({}),
      head: { appendChild() {} },
    },
  });

/**
 * `openInvoice` makes the page run in the Mini App of a client that has it, `sdkFailed` in a
 * Mini App whose SDK did not load.
 */
async function withPage(
  { initial = none, guest, telegram, openInvoice, sdkFailed, fail },
  run,
) {
  left = 0;
  const api = { status: initial, asked: 0, links: [], fail };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    if (path === "/v1/billing/ultimate") {
      api.asked++;
      return Response.json(api.status);
    }
    if (path === "/v1/profile")
      return Response.json({
        id: api.account,
        telegramId: 123,
        username: "test",
        firstName: "Test",
        lastName: "",
        languageCode: "ru",
        isPremium: false,
        needsOnboarding: false,
      });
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
  if (sdkFailed) window.__reviewTelegramSdk = Promise.resolve();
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
            React.createElement(
              MemoryRouter,
              { initialEntries: ["/ultimate"] },
              React.createElement(auth.AuthGate, null, React.createElement(UltimatePage)),
            ),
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
    if (!guest) await signIn(api, "00000000-0000-4000-8000-000000000001");
    await api.open();
    await run(api);
  } finally {
    await api.leave();
    client.clear();
    mock.timers.reset();
    sessionStorage.clear();
    delete window.Telegram;
    delete window.__reviewTelegramSdk;
    await act(async () => clearAccessToken());
    globalThis.fetch = originalFetch;
  }
}

try {
  await test("the website sells for Stars and by card, only after the terms are accepted", async () => {
    await withPage({}, async (api) => {
      assert.match(text(), /50 ⭐ каждые 30 дней/);
      assert.match(text(), /50\s000 символов/);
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

  await test("a guest reads everything and signs in to buy on the same page", async () => {
    await withPage({ guest: true }, async (api) => {
      assert.match(text(), /50 ⭐ каждые 30 дней/);
      assert.match(text(), /99\s₽ за 30 дней/);
      assert.match(text(), /Своя аватарка/);
      assert.match(text(), /в течение 7 дней/);
      assert.doesNotMatch(text(), /на вашем профиле/);
      assert.ok(document.querySelector(`a[href="${none.supportUrl}"]`));
      assert.equal(document.querySelector('input[type="checkbox"]'), null);
      assert.ok(!stars() && !card());

      const enter = [...document.querySelectorAll("a")].find((node) =>
        /Войти, чтобы подписаться/.test(node.textContent),
      );
      await click(enter);
      assert.ok(button(/Войти через Telegram/));
      assert.ok(button(/Войти по почте/));
      await signIn(api, "11111111-1111-4111-8111-111111111111");
      assert.ok(stars());
      assert.match(text(), /на вашем профиле/);
    });
  });

  await test("a subscriber who signs in is never offered to pay by the guest's answer", async () => {
    await withPage({ guest: true }, async (api) => {
      api.status = paid("stars", 20);
      let offered = false;
      const observer = new MutationObserver(() => (offered ||= Boolean(stars())));
      observer.observe(document.body, { childList: true, subtree: true });
      await signIn(api, "11111111-1111-4111-8111-111111111111");
      observer.disconnect();
      assert.equal(offered, false);
      assert.match(status(), /Оплачено до/);
    });
  });

  await test("signing out hides the payment of the account", async () => {
    await withPage({}, async (api) => {
      await accept();
      await click(card());
      await flush();
      await restore(true);
      assert.match(status(), /Ждём подтверждение/);
      api.status = none;
      await act(async () => clearAccessToken());
      await flush();
      assert.equal(status(), "");
      assert.match(text(), /Войти, чтобы подписаться/);
    });
  });

  await test("Telegram never sees the card, whatever the state", async () => {
    const states = [none, paid("stars", 20), paid("stars", -0.5)];
    states.push(paid("yookassa", 20), paid("yookassa", 2), paid("yookassa", -0.5));
    for (const locale of ["ru", "en"]) {
      i18n.setLocaleProvider(() => locale);
      try {
        for (const [initial, place] of states.flatMap((state) => [
          [state, { telegram: true }],
          [state, { sdkFailed: true }],
        ]))
          await withPage({ initial, ...place, fail: [503, "UNAVAILABLE"] }, async () => {
            const check = () =>
              assert.doesNotMatch(
                text(),
                /₽|RUB|99|карт|СБП|SBP|\bcard|YooKassa|сайт|website/i,
              );
            assert.match(
              text(),
              locale === "ru" ? /50 (⭐|Stars) каждые/ : /50 (⭐|Stars) every/,
            );
            check();
            if (!stars()) return;
            await click(document.querySelector('input[type="checkbox"]'));
            await click(stars());
            await flush();
            assert.ok(document.querySelector('[role="alert"]'));
            check();
          });
      } finally {
        i18n.setLocaleProvider(() => "ru");
      }
    }
  });

  await test("a Mini App without its SDK sells by a visible Telegram link", async () => {
    await withPage({ sdkFailed: true }, async () => {
      await accept();
      await click(stars());
      await flush();
      assert.ok(link());
      assert.ok(!card());
    });
  });

  await test("a reload without the launch hash and the SDK is still the Mini App", async () => {
    for (const locale of ["ru", "en"]) {
      i18n.setLocaleProvider(() => locale);
      try {
        bootstrap("#tgWebAppData=query_id%3Dtest");
        bootstrap("");
        await withPage({}, async () => {
          assert.ok(stars());
          assert.doesNotMatch(text(), /₽|99|карт|СБП|SBP|\bcard/i);
        });
        bootstrap("");
        await withPage({}, async () => assert.match(text(), /₽/));
      } finally {
        i18n.setLocaleProvider(() => "ru");
      }
    }
  });

  await test("without YooKassa keys the website sells for Stars only", async () => {
    await withPage({ initial: { ...none, cardPrice: null } }, async () => {
      assert.ok(stars());
      assert.ok(!card());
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
      assert.ok(document.activeElement === link());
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
      assert.ok(!stars());
      assert.ok(!link());
      assert.ok(document.activeElement === document.querySelector('[role="status"]'));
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
      assert.ok(document.activeElement === stars());
      assert.equal(stars().getAttribute("aria-disabled"), "false");
      assert.equal(status(), "");
      assert.ok(!document.querySelector('[role="alert"]'));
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
        assert.ok(!link());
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
      assert.match(status(), LATE);
      let { asked } = api;
      assert.ok(asked >= 28 && asked <= 33, `asked ${asked}`);
      await tick(10_000);
      assert.equal(api.asked, asked, "asking stops after a minute");
      await comeBack();
      assert.equal(api.asked, asked + 1);
      await api.leave();

      await api.open();
      assert.match(status(), LATE);
      await accept();
      assert.equal(card().getAttribute("aria-disabled"), "false");
      asked = api.asked;
      await tick(10_000);
      assert.equal(api.asked, asked, "a late payment is not asked about by itself");

      const again = button(/Проверить ещё раз/);
      again.focus();
      await click(again);
      await flush();
      assert.match(status(), /Ждём подтверждение/);
      assert.ok(document.activeElement === document.querySelector('[role="status"]'));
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

  await test("time spent on the payment page does not count as waiting", async () => {
    await withPage({}, async (api) => {
      await accept();
      await click(card());
      await flush();
      await api.leave();
      await tick(180_000);
      await api.open();
      assert.match(status(), /Ждём подтверждение/);
      api.status = paid("yookassa", 30);
      await tick(2000);
      assert.match(status(), /Оплачено до/);
    });
  });

  await test("an old, broken or foreign mark of a payment means an ordinary page", async () => {
    const ordinary = async (api) => {
      await api.open();
      assert.equal(status(), "");
      assert.ok(!button(/Проверить ещё раз/));
      const { asked } = api;
      await tick(6000);
      assert.equal(api.asked, asked);
      await api.leave();
    };
    await withPage({}, async (api) => {
      await signIn(api, "11111111-1111-4111-8111-111111111111");
      await accept();
      await click(card());
      await flush();
      await api.leave();
      const [key] = Object.keys(sessionStorage).filter((name) => /ultimate/.test(name));
      const mark = sessionStorage.getItem(key);

      await signIn(api, "44444444-4444-4444-8444-444444444444");
      await ordinary(api);
      await signIn(api, "11111111-1111-4111-8111-111111111111");
      await api.open();
      assert.match(status(), /Ждём подтверждение/);
      await api.leave();

      for (const broken of ["0", "{", "null", '{"paidBefore":0}']) {
        sessionStorage.setItem(key, broken);
        await ordinary(api);
      }
      sessionStorage.setItem(key, mark);
      mock.timers.setTime(Date.now() + DAY + 60_000);
      await ordinary(api);
      assert.equal(sessionStorage.getItem(key), null);
      await act(async () => clearAccessToken());
    });
  });

  await test("Back from YooKassa to the kept page frees it and checks the status", async () => {
    await withPage({}, async (api) => {
      await accept();
      await click(card());
      await flush();
      const { asked } = api;
      await restore(false);
      assert.equal(api.asked, asked);
      assert.equal(card().getAttribute("aria-busy"), "true");
      await restore(true);
      assert.equal(api.asked, asked + 1);
      assert.match(status(), /Ждём подтверждение/);
      assert.equal(card().getAttribute("aria-busy"), "false");
      await tick(61_000);
      assert.match(status(), LATE);
      await click(card());
      await flush();
      assert.equal(api.links.length, 2);

      // Without the mark (storage is blocked) the page must not stay busy forever.
      sessionStorage.clear();
      await restore(true);
      assert.equal(card().getAttribute("aria-busy"), "false");
      assert.equal(card().getAttribute("aria-disabled"), "false");
    });
  });

  await test("the page kept from before the payment learns that another one waited for it", async () => {
    for (const waited of [10_000, 61_000])
      await withPage({}, async (api) => {
        await accept();
        await click(card());
        await flush();
        // The return address opens a new document, which begins the waiting.
        const [key] = Object.keys(sessionStorage).filter((name) => /ultimate/.test(name));
        const mark = JSON.parse(sessionStorage.getItem(key));
        sessionStorage.setItem(
          key,
          JSON.stringify({ ...mark, waitingSince: Date.now() }),
        );
        await tick(waited);
        await restore(true);

        if (waited < 60_000) {
          assert.match(status(), /Ждём подтверждение/);
          assert.equal(card().getAttribute("aria-disabled"), "true");
          await tick(48_000);
          assert.match(status(), /Ждём подтверждение/);
          await tick(3000);
        }
        assert.match(status(), LATE);
        assert.ok(button(/Проверить ещё раз/));
        const { asked } = api;
        await tick(6000);
        assert.equal(api.asked, asked);
        api.status = paid("yookassa", 30);
        await restore(true);
        assert.match(status(), /Оплачено до/);
        assert.equal(sessionStorage.getItem(key), null);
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
      assert.ok(!stars());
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
      assert.ok(!card());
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
      assert.ok(!document.querySelector('[role="alert"]'));
      assert.match(status(), /Оплачено до/);
    });
    await withPage({ fail: [409, "ALREADY_ACTIVE"] }, async () => {
      await accept();
      stars().focus();
      await click(stars());
      await flush();
      assert.ok(!document.querySelector('[role="alert"]'));
      assert.match(status(), /уже оплачен/);
      assert.equal(stars().getAttribute("aria-disabled"), "false");
      assert.ok(document.activeElement === stars());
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
        // One limit of payment links passes in an hour, the general one per address in a minute.
        assert.doesNotMatch(alert, /час|минут/);
        assert.equal(api.links.length, 1);
        assert.equal(card().getAttribute("aria-disabled"), "false");
      });
  });

  await test("the avatar and photos are shown and named in the terms, as in the bot", async () => {
    const pages = {
      ru: [
        "Своя аватарка",
        "Фото в обзорах",
        "Что входит: своя аватарка, фото в обзорах, особые фоны, рамки и подложки, плашка за ником, значок и обзоры до 50 000 символов. Битвы до 8 вариантов с окончанием через 1, 3 или 7 дней. Тир-листы и топы до 100 элементов и 20 тиров с общим рейтингом.",
        "После окончания: своя аватарка и оформление Ultimate скрываются и вернутся после новой оплаты. Опубликованные длинные обзоры и фото в них остаются, но сохранить правку можно только в пределах 20 000 символов и без новых фото. Битвы и шаблоны остаются. Большой шаблон можно менять, но не увеличить и не скопировать. Общий рейтинг скрывается до новой оплаты.",
      ],
      en: [
        "Your own avatar",
        "Photos in reviews",
        "Included: your own avatar, photos in reviews, exclusive backgrounds, avatar frames and backdrops, a nameplate, a badge and reviews up to 50,000 characters. Battles of up to 8 options that end in 1, 3 or 7 days. Tier lists and tops of up to 100 items and 20 tiers with a common rating.",
        "After it ends: your own avatar and Ultimate cosmetics are hidden and come back after a new payment. Published long reviews and their photos stay, but an edit can only be saved within 20,000 characters and without new photos. Battles and templates stay. A big template can be edited but not enlarged or copied. The common rating is hidden until a new payment.",
      ],
    };
    try {
      for (const [locale, [avatar, photos, ...terms]] of Object.entries(pages)) {
        i18n.setLocaleProvider(() => locale);
        await withPage({}, async () => {
          const titles = [...document.querySelectorAll("h2")].map(
            (node) => node.textContent,
          );
          assert.ok(titles.includes(avatar), titles.join());
          assert.ok(titles.includes(photos), titles.join());
          for (const sentence of terms) assert.ok(text().includes(sentence), sentence);
        });
      }
    } finally {
      i18n.setLocaleProvider(() => "ru");
    }
  });
  await test("adding titles by a link has a section", async () => {
    await withPage({}, async () => {
      const section = [...document.querySelectorAll("section")].find(
        (node) =>
          node.querySelector("h2")?.textContent === "Свои произведения в каталоге",
      );
      assert.match(
        section.textContent,
        /Не нашли произведение\? Вставьте ссылку с Кинопоиска, IMDb, Shikimori, Steam или Википедии, и оно появится в каталоге\. До 10 в сутки\./,
      );
    });
  });

  await test("battles and tier lists have a section with a finished sample battle", async () => {
    await withPage({}, async () => {
      const section = [...document.querySelectorAll("section")].find(
        (node) => node.querySelector("h2")?.textContent === "Битвы и тир-листы",
      );
      for (const part of [
        "до 8 вариантов",
        "1, 3 или 7 дней",
        "до 100 элементов и 20 тиров",
        "общий рейтинг",
        "Завершена",
      ])
        assert.ok(section.textContent.includes(part), part);
      const card = section.querySelector("[inert] .battle-card");
      assert.equal(card.querySelectorAll(".battle-card__option").length, 5);
      assert.equal(card.querySelectorAll(".battle-card__option--winner").length, 1);
    });
  });
  await test("the rate limit message names no time in English either", async () => {
    i18n.setLocaleProvider(() => "en");
    try {
      await withPage({ fail: [429, "RATE_LIMITED"] }, async () => {
        await accept();
        await click(stars());
        await flush();
        const alert = document.querySelector('[role="alert"]').textContent;
        assert.match(alert, /Too many attempts/);
        assert.doesNotMatch(alert, /hour|minute/);
      });
    } finally {
      i18n.setLocaleProvider(() => "ru");
    }
  });
} finally {
  await vite.close();
  dom.window.close();
}
