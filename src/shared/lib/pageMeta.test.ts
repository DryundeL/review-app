import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { metaForPath, resolvePageMeta, truncateMeta } from "./pageMeta.ts";

test("metaForPath indexes public routes and noindexes private ones", () => {
  assert.equal(metaForPath("/").noindex, undefined);
  assert.equal(metaForPath("/search").title, "Поиск");
  assert.equal(metaForPath("/search").noindex, true);
  assert.equal(metaForPath("/reviews/abc").title, "Обзор");
  assert.equal(metaForPath("/profiles/u1").title, "Профиль");
  assert.equal(metaForPath("/create").noindex, true);
  assert.equal(metaForPath("/settings").noindex, true);
  assert.equal(metaForPath("/reviews/abc/edit").noindex, true);
  assert.equal(metaForPath("/profile").noindex, true);
  const ultimate = metaForPath("/ultimate");
  assert.equal(ultimate.noindex, undefined);
  assert.equal(ultimate.path, "/ultimate");
  assert.notEqual(ultimate.description, metaForPath("/").description);
});

test("metaForPath: каталог топов индексируется, редакторы списков — нет", () => {
  const lists = metaForPath("/lists");
  assert.equal(lists.noindex, undefined);
  assert.equal(lists.title, "Топы и шаблоны");
  assert.equal(lists.path, "/lists");
  assert.ok(lists.description);
  assert.equal(metaForPath("/list-templates/abc/edit").noindex, true);
  assert.equal(metaForPath("/list-templates/abc/edit").title, "Редактор шаблона");
  assert.equal(metaForPath("/list-results/abc/edit").title, "Редактор топа");
  assert.equal(metaForPath("/reviews/abc/edit").title, "Редактор обзора");
});

// Мета по пути — запасная (503 при лимите API): временный сбой не должен закрывать
// публичную страницу от индекса, решение о noindex принимает сама страница.
test("metaForPath: публичные страницы произведений и топов индексируются по умолчанию", () => {
  for (const path of [
    "/media-objects/movie/abc",
    "/list-templates/abc",
    "/list-results/abc",
  ]) {
    const meta = metaForPath(path);
    assert.equal(meta.noindex, undefined, path);
    assert.equal(meta.path, path);
  }
  assert.equal(metaForPath("/media-objects/movie/abc").title, "Произведение");
  assert.equal(metaForPath("/list-results/abc").title, "Топ");
  assert.equal(metaForPath("/list-templates/abc").title, "Шаблон");
});

test("truncateMeta keeps short text and ellipsizes long", () => {
  assert.equal(truncateMeta("коротко"), "коротко");
  const long = "а".repeat(200);
  const out = truncateMeta(long, 160);
  assert.equal(out.length, 160);
  assert.equal(out.endsWith("…"), true);
});

test("SSR metadata and HTML template retain site identity and the default description", () => {
  const html = readFileSync(new URL("../../../index.html", import.meta.url), "utf8");
  const { description } = resolvePageMeta(metaForPath("/"));
  assert.equal(description, metaForPath("/").description);
  const json = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  )?.[1];
  assert.ok(json);
  const website = JSON.parse(json);
  assert.equal(website["@type"], "WebSite");
  assert.equal(website.name, "Review Hub");
  assert.equal(website.url, "https://review-hub.ru/");
  assert.ok(website.alternateName.includes("Ревью Хаб"));
  assert.match(html, /<!--ssr-head-->/);
  assert.match(html, /<!--ssr-outlet-->/);
});

test("robots keeps HTML crawlable so noindex can be read and blocks API/service URLs", () => {
  const robots = readFileSync(
    new URL("../../../public/robots.txt", import.meta.url),
    "utf8",
  );
  const blocked = robots.split("\n").filter((line) => line.startsWith("Disallow:"));
  assert.deepEqual(blocked, [
    "Disallow: /api/",
    "Disallow: /healthz",
    // Links of the sample cards on /ultimate: such pages do not exist.
    "Disallow: /*/sample$",
    "Disallow: /*profiles/$",
  ]);
  assert.match(robots, /Allow: \/$/m);
  assert.match(robots, /Sitemap: https:\/\/review-hub\.ru\/sitemap\.xml/);
});

test("resolvePageMeta: canonical и hreflang по языку", async () => {
  const { setLocaleProvider } = await import("../i18n/index.ts");
  const card = { path: "/media-objects/movie/x", title: "Матрица" };
  try {
    setLocaleProvider(() => "ru");
    const ru = resolvePageMeta(card);
    assert.equal(ru.canonical, "https://review-hub.ru/media-objects/movie/x");
    assert.equal(ru.robots, "index, follow");
    assert.deepEqual(ru.alternates, [
      { hreflang: "ru", href: "https://review-hub.ru/media-objects/movie/x" },
      { hreflang: "en", href: "https://review-hub.ru/en/media-objects/movie/x" },
      { hreflang: "x-default", href: "https://review-hub.ru/media-objects/movie/x" },
    ]);

    setLocaleProvider(() => "en");
    const en = resolvePageMeta(card, "en");
    assert.equal(en.canonical, "https://review-hub.ru/en/media-objects/movie/x");
    assert.equal(en.robots, "index, follow");
    assert.equal(en.alternates.length, 3);
    assert.equal(
      resolvePageMeta({ path: "/" }, "en").canonical,
      "https://review-hub.ru/en",
    );

    // Английский интерфейс по Accept-Language на адресе без префикса: канон — /en.
    assert.equal(resolvePageMeta(card).canonical, en.canonical);

    // Обзор по-русски: английский адрес не индексируется, канон — русский адрес.
    const review = { path: "/reviews/x", title: "Обзор" };
    const enReview = resolvePageMeta(review, "en");
    assert.equal(enReview.robots, "noindex, nofollow");
    assert.equal(enReview.canonical, "https://review-hub.ru/reviews/x");
    assert.deepEqual(enReview.alternates, []);
    // Тот же обзор без префикса в английском интерфейсе остаётся в индексе.
    const plainReview = resolvePageMeta(review);
    assert.equal(plainReview.robots, "index, follow");
    assert.equal(plainReview.canonical, "https://review-hub.ru/reviews/x");

    // Закрытая страница не получает альтернатив.
    assert.deepEqual(resolvePageMeta({ ...card, noindex: true }).alternates, []);
  } finally {
    setLocaleProvider(() => "ru");
  }
});

test("каталог: индексируется, каноничный адрес хранит номер страницы на обоих языках", async () => {
  const { setLocaleProvider } = await import("../i18n/index.ts");
  for (const path of ["/catalog", "/catalog/movie", "/catalog/movie/drama"]) {
    assert.equal(metaForPath(path).noindex, undefined, path);
    assert.equal(metaForPath(path).title, "Каталог");
  }
  const page = { path: "/catalog/movie/drama?page=2" };
  try {
    setLocaleProvider(() => "en");
    const en = resolvePageMeta(page, "en");
    assert.equal(en.canonical, "https://review-hub.ru/en/catalog/movie/drama?page=2");
    assert.equal(en.robots, "index, follow");
    assert.equal(
      en.alternates[0]?.href,
      "https://review-hub.ru/catalog/movie/drama?page=2",
    );
  } finally {
    setLocaleProvider(() => "ru");
  }
});
