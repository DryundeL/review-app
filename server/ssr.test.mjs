import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer, request } from "node:http";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { createAppServer } from "./index.mjs";
import { serializeState, renderHead } from "./html.mjs";

const mediaId = "11111111-1111-4111-8111-111111111111";
const reviewId = "22222222-2222-4222-8222-222222222222";
const authorId = "33333333-3333-4333-8333-333333333333";
const privateId = "44444444-4444-4444-8444-444444444444";
const emptyAuthorId = "33333333-3333-4333-8333-000000000001";
const draftId = "66666666-6666-4666-8666-666666666666";
const templateId = "88888888-8888-4888-8888-888888888888";
const resultId = "99999999-0000-4000-8000-000000000001";
const draftTemplateId = "99999999-0000-4000-8000-000000000002";
const battleId = "99999999-0000-4000-8000-000000000003";
const hiddenBattleId = "99999999-0000-4000-8000-000000000004";
const listAuthor = { id: authorId, username: "listmaker" };
const listTemplate = {
  id: templateId,
  typeCode: "anime",
  format: "tiers",
  title: "Тир-лист SSR",
  description: "Описание шаблона",
  author: listAuthor,
  tiers: [{ id: "a1111111-1111-4111-8111-111111111111", name: "S", color: "#ff7f7f" }],
  items: [{ id: "b1111111-1111-4111-8111-111111111111", title: "Элемент SSR" }],
  canCreateResult: true,
};
const battle = {
  id: battleId,
  question: "Что лучше, SSR?",
  author: listAuthor,
  votesCount: 12,
  options: [
    {
      id: "c1111111-1111-4111-8111-111111111111",
      title: "Матрица",
      imageUrl: "https://cdn.example/matrix.jpg",
      mediaObjectType: "movie",
      mediaObjectId: "11111111-1111-4111-8111-111111111111",
    },
    {
      id: "c2222222-2222-4222-8222-222222222222",
      title: "Своё фото",
      imageUrl: "/storage/images/own.webp",
    },
  ],
  createdAt: "2026-12-25T10:00:00Z",
};
const xssId = "77777777-7777-4777-8777-777777777777";
const spoilerReviewId = "22222222-2222-4222-8222-000000000001";
const foreignBodyReviewId = "22222222-2222-4222-8222-000000000002";
const photoReviewId = "22222222-2222-4222-8222-000000000003";
const openPhoto = "/storage/images/aaaaaaaa-1111-4111-8111-111111111111.webp";
const hiddenPhoto = "/storage/images/bbbbbbbb-1111-4111-8111-111111111111.webp";
const media = {
  id: mediaId,
  title: "Матрица SSR",
  type: "movie",
  genres: ["Киберпанк", "Боевик"],
  countries: ["US", "AU"],
  info: {
    releaseStatus: "completed",
    releaseYear: 1999,
    releaseDate: "1999-03-31",
    description: "Первая строка <script>alert(1)</script>\nВторая строка",
    directors: ["Лана Вачовски", "Лилли Вачовски"],
    runtime: 136,
    links: [
      { kind: "imdb", url: "https://www.imdb.com/title/tt0133093/" },
      { kind: "kinopoisk", url: "https://www.kinopoisk.ru/film/301/" },
    ],
  },
};
const review = {
  id: reviewId,
  authorId,
  author: {
    id: authorId,
    username: "reviewer",
    isFollowing: false,
    avatarFrame: "/storage/gemification/direct-frame.webp",
    backdrop: "/storage/gemification/direct-list.webp",
  },
  mediaObject: { id: mediaId, title: media.title, type: "movie" },
  title: "Опубликованный обзор SSR",
  status: "published",
  rating: 9,
  hasSpoilers: false,
  likesCount: 5,
  dislikesCount: 0,
  viewsCount: 10,
  body: "<h3>Содержание</h3><p>Текст рецензии доступен без JavaScript</p>",
};
const emptyMediaId = "11111111-1111-4111-8111-000000000001";
const cardMediaId = "11111111-1111-4111-8111-000000000002";
const unknownLegacyId = "11111111-1111-4111-8111-000000000003";
const catalogGenres = [
  { genre: "Боевик", slug: "action", count: 60 },
  { genre: "slice of life", slug: "slice-of-life", count: 40 },
];
const mediaTitle = "Матрица SSR (1999) — отзывы и оценки · Review Hub";

function jsonLd(html) {
  const match = html.match(
    /<script id="page-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/,
  );
  assert.ok(match, "page JSON-LD is present");
  assert.ok(!match[1].includes("<"));
  return JSON.parse(match[1]);
}
let api;
let app;
let base;
let failFeed = false;
let rateLimitFeed = false;
const calls = [];

before(async () => {
  api = createServer((req, res) => {
    calls.push({
      url: req.url,
      authorization: req.headers.authorization,
      cookie: req.headers.cookie,
      forwardedFor: req.headers["x-forwarded-for"],
    });
    const path = new URL(req.url, "http://test").pathname;
    res.setHeader("Content-Type", "application/json");
    const json = (value) => res.end(JSON.stringify(value));
    if (path === "/v1/catalog")
      return json({
        types: [{ type: "anime_series", count: 100, genres: catalogGenres }],
      });
    if (path === "/v1/catalog/anime_series/genres")
      return json({ genres: catalogGenres });
    if (path === "/v1/catalog/anime_series") {
      const query = new URL(req.url, "http://test").searchParams;
      const number = Number(query.get("page") ?? 1);
      const genre = catalogGenres.find(({ slug }) => slug === query.get("genre"));
      if (number <= 3 && (genre || !query.has("genre")))
        return json({
          type: "anime_series",
          genre,
          genres: catalogGenres,
          count: 100,
          page: number,
          pages: 3,
          items: [
            {
              id: cardMediaId,
              type: "anime_series",
              title: media.title,
              releaseYear: 1999,
              averageRating: 8.5,
            },
          ],
        });
    }
    if (path.startsWith("/v1/sitemap/")) {
      const entity = path.split("/").pop();
      const cursor = new URL(req.url, "http://test").searchParams.get("cursor");
      if (entity === "reviews")
        return json(
          cursor
            ? { items: [{ id: reviewId }], nextCursor: "" }
            : { items: [{ id: mediaId }], nextCursor: mediaId },
        );
      if (entity === "authors")
        return json({ items: [{ id: authorId }], nextCursor: "" });
      if (entity === "media")
        return json({ items: [{ type: "movie", id: mediaId }], nextCursor: "" });
    }
    if (path === "/v1/media-objects/movie/99999999-9999-4999-8999-999999999999") return;
    if (path === `/v1/media-objects/movie/${mediaId}`) return json(media);
    if (path === `/v1/media-objects/movie/${xssId}`)
      return json({
        ...media,
        id: xssId,
        title: '</script><script>alert("xss")</script>',
      });
    // Пустая карточка: ни описания, ни обзоров.
    if (path === `/v1/media-objects/movie/${emptyMediaId}`)
      return json({
        ...media,
        id: emptyMediaId,
        info: { ...media.info, description: undefined },
      });
    if (path === `/v1/media-objects/movie/${emptyMediaId}/top-reviews`)
      return json({ items: [] });
    // Карточка каталога с описанием, но без обзоров.
    if (path === `/v1/media-objects/anime_series/${cardMediaId}`)
      return json({ ...media, id: cardMediaId, type: "anime_series" });
    if (path === `/v1/media-objects/anime_series/${cardMediaId}/top-reviews`)
      return json({ items: [] });
    if (path.endsWith("/top-reviews")) return json({ items: [review] });
    if (path === `/v1/reviews/${reviewId}`) return json(review);
    if (path === `/v1/reviews/${spoilerReviewId}`)
      return json({
        ...review,
        id: spoilerReviewId,
        body: "<p>Финал: ||герой выживает|| и всё</p><p>&lt;b&gt;не тег&lt;/b&gt; &amp; кавычки &#39;x&#39;</p>",
      });
    if (path === `/v1/reviews/${photoReviewId}`)
      return json({
        ...review,
        id: photoReviewId,
        body: `<p>Начало</p><img src="${openPhoto}" width="640" height="480">||<img src="${hiddenPhoto}" width="640" height="480">||<p>Конец</p>`,
      });
    // Не формат review-api (он такое не сохранит) — SSR всё равно не должен выдать это HTML.
    if (path === `/v1/reviews/${foreignBodyReviewId}`)
      return json({
        ...review,
        id: foreignBodyReviewId,
        body: '<p onclick="steal()">Текст</p><img src=x onerror="alert(1)"><script>alert(2)</script>',
      });
    if (path === `/v1/reviews/${draftId}`)
      return json({ ...review, id: draftId, status: "draft", title: "DRAFT SECRET" });
    if (path === `/v1/list-templates/${templateId}`) return json(listTemplate);
    if (path === `/v1/list-results/${resultId}`)
      return json({
        ...listTemplate,
        id: resultId,
        title: "Топ SSR",
        template: { title: listTemplate.title, author: listAuthor },
        canCreateOwn: false,
        entries: [
          {
            itemId: listTemplate.items[0].id,
            tierId: listTemplate.tiers[0].id,
            position: 1,
          },
        ],
      });
    if (path === `/v1/list-templates/${draftTemplateId}`) {
      res.statusCode = 404;
      return json({ error: { code: "NOT_FOUND", message: "Не найдено" } });
    }
    if (path === "/v1/billing/ultimate")
      return json({
        active: false,
        paidUntil: null,
        priceStars: 50,
        cardPrice: null,
        provider: null,
        supportUrl: "https://t.me/review_support",
      });
    if (path === "/v1/battles") return json({ items: [battle] });
    if (path === `/v1/battles/${battleId}`) return json(battle);
    if (path === `/v1/battles/${hiddenBattleId}`)
      return json({ ...battle, id: hiddenBattleId, moderation: "hidden" });
    if (path === "/v1/feed" && rateLimitFeed) {
      res.statusCode = 429;
      return json({ error: { code: "RATE_LIMITED", message: "too many requests" } });
    }
    if (path === "/v1/feed" && !failFeed) return json({ items: [review] });
    if (path === "/v1/search/trends")
      return json({ tab: "media", items: [{ ...media, reviewsCount: 1 }] });
    if (path === "/v1/search")
      return json({ users: [], mediaObjects: [media], reviews: [] });
    if (
      path === `/v1/profiles/${authorId}` ||
      path === `/v1/profiles/${privateId}` ||
      path === `/v1/profiles/${emptyAuthorId}`
    )
      return json({
        id: path.split("/").pop(),
        username: "reviewer",
        firstName: "Автор SSR",
        lastName: "",
        background: "/storage/gemification/direct-bg.webp",
        avatarFrame: "/storage/gemification/direct-frame.webp",
        backdrop: "/storage/gemification/direct-list.webp",
        followersCount: 1,
        followingCount: 0,
        isFollowing: false,
        isMe: false,
        isProfilePrivate: path.endsWith(privateId),
        followStatus: "none",
        email: "PII SECRET",
        telegramId: 123456,
      });
    if (path === `/v1/profiles/${authorId}/reviews`) return json({ items: [review] });
    if (path === `/v1/profiles/${emptyAuthorId}/reviews`) return json({ items: [] });
    if (path.endsWith("/achievements")) return json({ items: [] });
    res.statusCode = path === "/v1/feed" && failFeed ? 500 : 404;
    json({ error: { code: "NOT_FOUND", message: "Не найдено" } });
  });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  process.env.SSR_API_BASE_URL = `http://127.0.0.1:${api.address().port}`;
  app = await createAppServer();
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  base = `http://127.0.0.1:${app.address().port}`;
});

after(async () => {
  await Promise.all(
    [app, api].filter(Boolean).map(
      (server) =>
        new Promise((done) => {
          server.closeAllConnections();
          server.close(done);
        }),
    ),
  );
});

async function page(path, headers) {
  const response = await fetch(base + path, { headers });
  return { response, html: await response.text() };
}

test("SSR renders guest page data and SEO metadata in the HTML response", async () => {
  for (const [path, text] of [
    ["/", review.title],
    ["/search", media.title],
    ["/search?q=Матрица", media.title],
    [`/media-objects/movie/${mediaId}`, media.title],
    [`/reviews/${reviewId}`, "Текст рецензии доступен без JavaScript"],
    [`/profiles/${authorId}`, "Автор SSR"],
  ]) {
    const { response, html } = await page(path);
    assert.equal(response.status, 200, path + ": " + html.slice(0, 500));
    const body = html.split('<div id="root">')[1].split('<script id="__REVIEW_SSR__"')[0];
    assert.ok(body.includes(text), path);
    assert.match(body, /aria-label="Основная навигация"/, path);
    assert.match(body, /aria-label="Войти"/, path);
    assert.doesNotMatch(body, /aria-label="Добавить"/, path);
    assert.match(
      body,
      /bottom-nav__link--section[^>]*href="\/battles"|href="\/battles"[^>]*bottom-nav__link--section/,
      path,
    );
    if (path.startsWith("/reviews/") || path.startsWith("/media-objects/")) {
      assert.match(body, /bottom-nav--desktop-only/, path);
    }
    assert.ok(html.includes('id="__REVIEW_SSR__"'), path);
    assert.ok(!html.includes("<!--ssr-"), path);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  const home = await page("/");
  assert.match(home.html, /<h1[^>]*>Review Hub/);
  assert.match(
    home.html,
    /class="feed__desktop-filters" role="group" aria-label="Тип произведения"/,
  );
  assert.match(home.html, /aria-pressed="true">Все типы<\/button>/);
  assert.ok(home.html.includes('name="description" content="Review Hub (Ревью Хаб)'));
  const { html } = await page(`/media-objects/movie/${mediaId}`);
  assert.ok(html.includes(`<title>${mediaTitle}</title>`));
  assert.ok(html.includes(`href="https://review-hub.ru/media-objects/movie/${mediaId}"`));
  assert.ok(html.includes(`property="og:title" content="${mediaTitle}"`));
  const reviewPage = await page(`/reviews/${reviewId}`);
  assert.ok(
    reviewPage.html.includes(
      "<title>«Матрица SSR» — обзор: Опубликованный обзор SSR · Review Hub</title>",
    ),
  );
  assert.ok(
    reviewPage.html.includes(
      'name="description" content="Оценка 9/10. Содержание Текст рецензии доступен без JavaScript"',
    ),
  );
  assert.ok(reviewPage.html.includes('property="og:type" content="article"'));
  const reviewLd = jsonLd(reviewPage.html);
  assert.equal(reviewLd["@type"], "Review");
  assert.equal(reviewLd.reviewRating.ratingValue, 9);
  assert.equal(reviewLd.itemReviewed["@type"], "Movie");
  assert.equal(reviewLd.author.url, `https://review-hub.ru/profiles/${authorId}`);
});

test("review JSON-LD and description never reveal spoilers", async () => {
  const { html } = await page(`/reviews/${spoilerReviewId}`);
  assert.ok(!jsonLd(html).reviewBody.includes("герой выживает"));
  assert.ok(!html.match(/name="description" content="[^"]*герой выживает/));
});

test("SSR shows an open photo and keeps a spoiler photo out of the page and its description", async () => {
  const { html } = await page(`/reviews/${photoReviewId}`);
  assert.match(html, new RegExp(`<img[^>]*src="${openPhoto}"[^>]*width="640"`));
  assert.match(html, /alt="Фото 1, обзор «Матрица SSR»"/);
  assert.doesNotMatch(html, new RegExp(`<img[^>]*${hiddenPhoto}`));
  assert.match(html, /Нажмите, чтобы показать/);
  assert.match(html, /name="description" content="[^"]*Начало Конец/);
  assert.doesNotMatch(html, /name="description" content="[^"]*(img|storage)/);
});

test("SSR picks the interface language from Accept-Language without leaking it across requests", async () => {
  const [en, ru, none] = await Promise.all([
    page(`/reviews/${reviewId}`, { "Accept-Language": "en-US,en;q=0.9,ru;q=0.5" }),
    page(`/reviews/${reviewId}`, { "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.5" }),
    page(`/reviews/${reviewId}`),
  ]);
  assert.equal(en.response.status, 200);
  assert.match(en.html, /<html lang="en">/);
  assert.match(en.html, /aria-label="Main navigation"/);
  assert.match(
    en.html,
    /class="review-page__vote"[^>]*>\s*<a[^>]*href="\/profile"[^>]*>Sign in<\/a>/,
  );
  assert.match(en.html, /property="og:locale" content="en_US"/);
  assert.ok(en.html.includes("Getting your Review Hub ready"));
  assert.ok(
    en.html.includes("Текст рецензии доступен без JavaScript"),
    "user content stays as is",
  );
  assert.equal(en.response.headers.get("vary"), "Accept-Language");
  for (const { html } of [ru, none]) {
    assert.match(html, /<html lang="ru">/);
    assert.match(html, /aria-label="Основная навигация"/);
    assert.doesNotMatch(html, /Main navigation/);
    assert.ok(html.includes("Готовим ваш Review Hub"));
  }
  const notFound = await page("/definitely/unknown", { "Accept-Language": "en" });
  assert.equal(notFound.response.status, 404);
  assert.ok(notFound.html.includes("This page is unavailable or does not exist"));
});

test("media object pages are indexed only when they show published reviews", async () => {
  const { response, html } = await page(`/media-objects/movie/${mediaId}`);
  assert.equal(response.status, 200);
  assert.ok(html.includes(media.title));
  assert.equal(response.headers.get("x-robots-tag"), null);
  assert.ok(html.includes('name="robots" content="index, follow"'));
  const ld = jsonLd(html);
  assert.equal(ld["@type"], "Movie");
  assert.equal(ld.dateCreated, "1999");
  assert.equal(ld.review.length, 1);
  assert.deepEqual(ld.genre, ["Киберпанк", "Боевик"]);
  assert.ok(html.includes("<li>Киберпанк</li><li>Боевик</li>"));
  assert.ok(html.includes("<span>1999</span>"));
  assert.ok(html.includes("<span>США, Австралия</span>"));
  assert.ok(html.includes("31 марта 1999"));
  assert.ok(html.includes("Лана Вачовски, Лилли Вачовски"));
  assert.ok(html.includes("2 ч 16 мин"));
  // Описание — текст: разметка экранирована, перенос строки сохранён.
  assert.ok(
    html.includes("Первая строка &lt;script&gt;alert(1)&lt;/script&gt;\nВторая строка"),
  );
  assert.match(
    html,
    /href="https:\/\/www\.imdb\.com\/title\/tt0133093\/" target="_blank" rel="noopener noreferrer nofollow"[^>]*><svg class="media-page__link-icon"[^>]*aria-hidden="true"[\s\S]*?<\/svg>IMDb/,
  );

  const empty = await page(`/media-objects/movie/${emptyMediaId}`);
  assert.equal(empty.response.status, 200);
  assert.equal(empty.response.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.doesNotMatch(empty.html, /id="page-jsonld"/);
});

test("title pages link to online cinemas: search only in Russian", async () => {
  const ru = await page(`/media-objects/movie/${mediaId}`);
  const body = ru.html
    .split('<div id="root">')[1]
    .split('<script id="__REVIEW_SSR__"')[0];
  assert.ok(body.includes("Где посмотреть"));
  assert.ok(body.includes("Открыть на Кинопоиске"));
  assert.match(
    body,
    /href="https:\/\/www\.ivi\.tv\/search\?ivi_search=%D0%9C[^"]*%20SSR" target="_blank" rel="noopener noreferrer nofollow"/,
  );
  // Ссылка из блока не повторяется в общем списке ссылок.
  assert.equal(body.split("https://www.kinopoisk.ru/film/301/").length, 2);

  const en = await page(`/en/media-objects/movie/${mediaId}`);
  assert.ok(en.html.includes("Open on Kinopoisk"));
  assert.ok(!en.html.includes("ivi_search="));
});

test("SSR renders public list template and result pages for guests", async () => {
  const template = await page(`/list-templates/${templateId}`);
  assert.equal(template.response.status, 200, template.html.slice(0, 500));
  assert.ok(template.html.includes("Тир-лист SSR"));
  assert.ok(template.html.includes("Элемент SSR"));
  assert.ok(template.html.includes(`<title>Тир-лист SSR · Review Hub</title>`));
  assert.ok(template.html.includes("Войти и собрать свой"));
  const result = await page(`/list-results/${resultId}`);
  assert.equal(result.response.status, 200, result.html.slice(0, 500));
  assert.ok(result.html.includes("Топ SSR"));
  assert.ok(!result.html.includes("Собрать свой вариант"));
  assert.ok(!result.html.includes("По шаблону"));
});

test("SSR renders battles for guests without results", async () => {
  const { response, html } = await page(`/battles/${battleId}`);
  assert.equal(response.status, 200, html.slice(0, 500));
  assert.ok(html.includes("<title>Что лучше, SSR? · Review Hub</title>"));
  assert.match(html, /<h1[^>]*>Что лучше, SSR\?<\/h1>/);
  assert.ok(
    html.includes('property="og:image" content="https://cdn.example/matrix.jpg"'),
  );
  const body = html.split('<div id="root">')[1].split('<script id="__REVIEW_SSR__"')[0];
  assert.equal(body.match(/class="battle-card__option"/g)?.length, 2);
  assert.doesNotMatch(body, /battle-card__percent/);
  assert.ok(body.includes(`href="/media-objects/movie/${mediaId}"`));

  const section = await page("/battles");
  assert.equal(section.response.status, 200);
  assert.ok(section.html.includes(`href="/battles/${battleId}"`));
  assert.ok(section.html.includes("index, follow"));
});

test("search engines read the subscription page in both languages", async () => {
  for (const [path, heading, price, enter] of [
    ["/ultimate", "Своя аватарка", "каждые 30 дней", "Войти, чтобы подписаться"],
    ["/en/ultimate", "Your own avatar", "every 30 days", "Sign in to subscribe"],
  ]) {
    const { response, html } = await page(path);
    assert.equal(response.status, 200, html.slice(0, 500));
    const body = html.split('<div id="root">')[1].split('<script id="__REVIEW_SSR__"')[0];
    for (const text of ["<h1>review-hub ultimate</h1>", heading, "50 ⭐", price, enter])
      assert.ok(body.includes(text), `${path}: ${text}`);
    assert.ok(html.includes("index, follow"));
    assert.ok(!html.includes("noindex"));
    assert.ok(
      html.includes(`<link rel="canonical" href="https://review-hub.ru${path}">`),
    );
    assert.ok(html.includes('hreflang="en" href="https://review-hub.ru/en/ultimate"'));
  }
});

test("robots do not follow the links of the sample cards", async () => {
  const { html } = await page("/en/ultimate");
  const robots = await (await fetch(`${base}/robots.txt`)).text();
  const closed = [...robots.matchAll(/^Disallow: (.+)$/gm)].map(
    ([, rule]) => new RegExp(`^${rule.replace(/[.?+]/g, "\\$&").replaceAll("*", ".*")}`),
  );
  const links = [...html.matchAll(/href="(\/[^"]*(?:\/sample|\/profiles\/))"/g)];
  assert.ok(links.length >= 3, `${links.length} links`);
  for (const [, href] of links)
    assert.ok(
      closed.some((rule) => rule.test(href)),
      href,
    );
});

test("missing and hidden battles are a real 404, the editor is not", async () => {
  for (const path of [
    `/battles/${hiddenBattleId}`,
    "/battles/99999999-0000-4000-8000-00000000000f",
    "/battles/invalid",
    "/battles/new/extra",
  ])
    assert.equal((await page(path)).response.status, 404, path);
  const editor = await page("/battles/new");
  assert.equal(editor.response.status, 200);
  assert.ok(editor.html.includes("noindex, nofollow"));
});

test("guest 404 for hidden list objects returns a real 404", async () => {
  for (const path of [`/list-templates/${draftTemplateId}`, "/list-templates/invalid"]) {
    const { response } = await page(path);
    assert.equal(response.status, 404, path);
  }
});

test("guest can read a review and sees login instead of voting controls", async () => {
  const response = await fetch(`${base}/reviews/${reviewId}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes("Текст рецензии доступен без JavaScript"));
  assert.match(
    html,
    /class="review-page__vote"[^>]*>\s*<a[^>]*href="\/profile"[^>]*>Войти<\/a>/,
  );
  assert.doesNotMatch(html, /aria-label="(?:Нравится|Не нравится)"/);
});

test("review body renders from the review-api format without a DOM: spoilers hidden, entities as text", async () => {
  const html = await (await fetch(`${base}/reviews/${spoilerReviewId}`)).text();
  const root = html.split('<div id="root">')[1].split('<script id="__REVIEW_SSR__"')[0];
  assert.match(
    root,
    /<p>Финал: <span role="button"[^>]*>.*?Спойлер.*?<\/span> и всё<\/p>/s,
  );
  assert.ok(!root.includes("герой выживает"), "spoiler text must not be in SSR HTML");
  assert.ok(!root.includes("||"));
  assert.ok(root.includes("&lt;b&gt;не тег&lt;/b&gt; &amp; кавычки &#x27;x&#x27;"));
});

test("SSR bundle does not load a DOM implementation", async () => {
  // jsdom импортировался на прод-сервере больше минуты и задерживал старт SSR.
  const bundle = await readFile(
    new URL("../dist/server/entry-server.js", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(bundle, /from\s*["'](?:jsdom|dompurify)["']/);
});

test("review body in a foreign format is rendered only as text", async () => {
  const html = await (await fetch(`${base}/reviews/${foreignBodyReviewId}`)).text();
  const body = html
    .split('<div class="review-page__blocks">')[1]
    .split('<div class="review-page__vote"')[0];
  assert.ok(!/<(?:img|script|p)\b|<[a-z][^>]*\son[a-z]+=/i.test(body), body);
  assert.ok(body.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
});

test("comment editor is never server-rendered, so cold and warm SSR match", async () => {
  const pages = [];
  for (let i = 0; i < 2; i++)
    pages.push(await (await fetch(`${base}/reviews/${reviewId}`)).text());
  for (const html of pages) {
    assert.ok(html.includes('<div class="comment-composer" aria-busy="true">'));
    assert.ok(!html.includes('<form class="comment-composer"'));
    assert.ok(!html.includes("<!--$!-->"));
  }
});

test("internal search is rendered but not indexable, including query variations", async () => {
  for (const path of ["/search", "/search?q=Матрица"]) {
    const { response, html } = await page(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.ok(html.includes('name="robots" content="noindex, nofollow"'));
  }
});

test("private profiles, drafts, invalid IDs and unknown pages return real 404 without content", async () => {
  for (const path of [
    `/profiles/${privateId}`,
    `/reviews/${draftId}`,
    "/reviews/invalid",
    "/media-objects/invalid",
    "/unknown",
  ]) {
    const { response, html } = await page(path);
    assert.equal(response.status, 404, path);
    assert.ok(!html.includes("DRAFT SECRET"));
    assert.ok(!html.includes('id="__REVIEW_SSR__"'));
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
  }
});

test("SSR ignores incoming credentials and never serializes PII or private page data", async () => {
  const start = calls.length;
  const { html } = await page(`/profiles/${authorId}`, {
    Authorization: "Bearer test-only-marker",
    Cookie: "test=private-marker",
  });
  assert.ok(!html.includes("PII SECRET"));
  assert.ok(!html.includes("123456"));
  assert.ok(!html.includes("test-only-marker"));
  assert.ok(calls.slice(start).every((call) => !call.authorization && !call.cookie));
  const count = calls.length;
  const privatePage = await page("/settings");
  assert.equal(privatePage.response.status, 200);
  assert.equal(privatePage.response.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(calls.length, count);
});

test("request caches and metadata are isolated under parallel SSR", async () => {
  const [work, author] = await Promise.all([
    page(`/media-objects/movie/${mediaId}`),
    page(`/profiles/${authorId}`),
  ]);
  assert.ok(!work.html.includes('"queryKey":["profile"'));
  assert.ok(!author.html.includes('"queryKey":["media-object"'));
  assert.ok(work.html.includes(`<title>${mediaTitle}</title>`));
  assert.ok(author.html.includes("<title>Автор SSR · Review Hub</title>"));
});

test("API text and serialized hydration state cannot inject script or meta tags", async () => {
  const { response, html } = await page(`/media-objects/movie/${xssId}`);
  assert.equal(response.status, 200);
  assert.ok(!html.includes('<script>alert("xss")</script>'));
  assert.ok(html.includes("&lt;/script&gt;"));
  assert.equal(jsonLd(html).name, '</script><script>alert("xss")</script>');
  const state = html.match(
    /<script id="__REVIEW_SSR__" type="application\/json">([\s\S]*?)<\/script>/,
  )[1];
  assert.ok(!state.includes("<"));
  assert.ok(JSON.parse(state).queries.length > 0);
  assert.equal(
    JSON.parse(serializeState({ text: "</script>\u2028" })).text,
    "</script>\u2028",
  );
  assert.ok(
    !renderHead({
      title: '"><script>bad()</script>',
      description: "a&b",
      canonical: "https://example.com/",
      image: "",
      robots: "noindex",
    }).includes("<script>"),
  );
});

test("missing assets/API paths, traversal, HEAD and method handling", async () => {
  for (const path of ["/assets/missing.js", "/missing.xml", "/api/v1/auth/identity"])
    assert.equal((await page(path)).response.status, 404);
  for (const path of [
    "/%2e%2e/package.json",
    "/assets/..%2f..%2fpackage.json",
    "/assets/%00.js",
  ]) {
    const status = await new Promise((done, reject) => {
      const req = request(base, { path }, (res) => {
        res.resume();
        done(res.statusCode);
      });
      req.on("error", reject);
      req.end();
    });
    assert.equal(status, 400, path);
  }
  const document = await page(`/media-objects/movie/${mediaId}`);
  const script = document.html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  const asset = await fetch(base + script);
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get("content-type"), "text/javascript");
  assert.equal(asset.headers.get("cache-control"), "public, max-age=31536000, immutable");
  await asset.text();
  assert.equal((await fetch(base + "/healthz", { method: "HEAD" })).status, 200);
  assert.equal((await fetch(base + "/settings", { method: "POST" })).status, 405);
  const head = await fetch(base + `/media-objects/movie/${mediaId}`, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});

test("upstream failure returns 503 and Retry-After instead of an indexable empty success", async () => {
  failFeed = true;
  try {
    const { response, html } = await page("/");
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "30");
    assert.ok(!html.includes('id="__REVIEW_SSR__"'));
  } finally {
    failFeed = false;
  }
});

test("API rate limit fails fast to a client-rendered shell without retry pauses", async () => {
  rateLimitFeed = true;
  calls.length = 0;
  try {
    const started = performance.now();
    const { response, html } = await page("/");
    assert.ok(performance.now() - started < 1_000);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "30");
    assert.equal(response.headers.get("x-robots-tag"), null);
    assert.ok(html.includes('<div id="root"></div>'));
    assert.ok(!html.includes('id="__REVIEW_SSR__"'));
    assert.equal(calls.filter(({ url }) => url.startsWith("/v1/feed")).length, 1);
  } finally {
    rateLimitFeed = false;
  }
});

test("stalled API is bounded by the SSR data deadline", { timeout: 10_000 }, async () => {
  const { response } = await page(
    "/media-objects/movie/99999999-9999-4999-8999-999999999999",
  );
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "30");
});

test(
  "development middleware renders the same route using React Router ESM exports",
  { timeout: 15_000 },
  async () => {
    const development = await createAppServer({ dev: true });
    try {
      development.listen(0, "127.0.0.1");
      await once(development, "listening");
      const response = await fetch(
        `http://127.0.0.1:${development.address().port}/media-objects/movie/${mediaId}`,
      );
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.includes(media.title));
      assert.ok(html.includes('id="__REVIEW_SSR__"'));
      assert.ok(html.includes("/@vite/client"));
    } finally {
      development.closeAllConnections();
      await new Promise((done) => development.close(done));
    }
  },
);

test("dynamic sitemap index and chunks are served ahead of static files with guest API pagination", async () => {
  const start = calls.length;
  const { response, html: index } = await page("/sitemap.xml", {
    Authorization: "Bearer test-only-marker",
    Cookie: "test=private-marker",
    Host: "attacker.invalid",
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/xml; charset=utf-8");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.ok(index.includes("<sitemapindex"));
  assert.ok(!index.includes("attacker.invalid"));
  assert.ok(!index.includes("<lastmod>"));
  for (const path of [
    "/sitemap-pages.xml",
    "/sitemap-reviews-1.xml",
    "/sitemap-authors-1.xml",
    "/sitemap-media-1.xml",
  ]) {
    const chunk = await page(path);
    assert.equal(chunk.response.status, 200);
    assert.ok(chunk.html.includes("<urlset"));
    assert.ok(!chunk.html.includes(`/reviews/${draftId}`));
    assert.ok(!chunk.html.includes(`/profiles/${privateId}`));
    assert.ok(!chunk.html.includes("/search"));
  }
  assert.ok(index.includes("https://review-hub.ru/sitemap-media-1.xml"));
  const reviews = await page("/sitemap-reviews-1.xml");
  assert.ok(reviews.html.includes(`/reviews/${reviewId}`));
  assert.ok(!reviews.html.includes("/media-objects/"));
  const titles = await page("/sitemap-media-1.xml");
  assert.ok(
    titles.html.includes(
      `<loc>https://review-hub.ru/media-objects/movie/${mediaId}</loc>`,
    ),
  );
  assert.equal((await page("/sitemap-media-2.xml")).response.status, 404);
  const sitemapCalls = calls
    .slice(start)
    .filter((call) => call.url.startsWith("/v1/sitemap/"));
  // reviews (2 страницы), authors, media, list-results.
  assert.equal(sitemapCalls.length, 5);
  assert.ok(sitemapCalls.every((call) => !call.authorization && !call.cookie));
  assert.equal((await page("/sitemap-authors-2.xml")).response.status, 404);
  assert.equal((await page("/sitemap-unknown-1.xml")).response.status, 404);
  const head = await fetch(base + "/sitemap.xml", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});

test("SSR uses direct frame, backdrop and background URLs without fetching the shop catalog", async () => {
  const reviewPage = await page(`/reviews/${reviewId}`);
  assert.ok(reviewPage.html.includes('src="/storage/gemification/direct-frame.webp"'));
  assert.ok(
    reviewPage.html.includes(
      "--review-page-backdrop:url(&quot;/storage/gemification/direct-list.webp&quot;)",
    ),
  );
  const profilePage = await page(`/profiles/${authorId}`);
  assert.ok(
    profilePage.html.includes(
      "--profile-hero-bg:url(&quot;/storage/gemification/direct-bg.webp&quot;)",
    ),
  );
  assert.ok(profilePage.html.includes('src="/storage/gemification/direct-frame.webp"'));
  assert.ok(!calls.some(({ url }) => url.startsWith("/v1/shop/items")));
});

test("SSR forwards only a valid visitor IP to the API rate limiter", async () => {
  for (const [header, expected] of [
    ["203.0.113.7", "203.0.113.7"],
    ["2001:db8::1", "2001:db8::1"],
    ["1.1.1.1, 2.2.2.2", undefined],
    ["not-an-ip", undefined],
  ]) {
    calls.length = 0;
    const { response } = await page(`/reviews/${reviewId}`, {
      "X-Real-IP": header,
      "X-Forwarded-For": "198.51.100.66",
    });
    assert.equal(response.status, 200);
    const apiCalls = calls.filter((call) => call.url.startsWith("/v1/reviews/"));
    assert.ok(apiCalls.length > 0);
    for (const call of apiCalls) assert.equal(call.forwardedFor, expected);
  }
  calls.length = 0;
  await page(`/reviews/${reviewId}`);
  assert.ok(calls.every((call) => call.forwardedFor === undefined));
});

test("профиль без опубликованных обзоров закрыт от индекса, с обзорами — открыт", async () => {
  const empty = await page(`/profiles/${emptyAuthorId}`);
  assert.equal(empty.response.status, 200);
  assert.equal(empty.response.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.ok(empty.html.includes('name="robots" content="noindex, nofollow"'));
  const author = await page(`/profiles/${authorId}`);
  assert.equal(author.response.headers.get("x-robots-tag"), null);
  assert.ok(author.html.includes('name="robots" content="index, follow"'));
});

test("старый адрес /media-objects/:id отдаёт 301 на адрес с типом", async () => {
  const response = await fetch(`${base}/media-objects/${cardMediaId}?utm=x`, {
    redirect: "manual",
  });
  assert.equal(response.status, 301);
  assert.equal(
    response.headers.get("location"),
    `/media-objects/anime_series/${cardMediaId}?utm=x`,
  );
  const unknown = await page(`/media-objects/${unknownLegacyId}`);
  assert.equal(unknown.response.status, 404);
  assert.equal(unknown.response.headers.get("x-robots-tag"), "noindex, nofollow");
  const invalid = await fetch(`${base}/media-objects/not-a-uuid`, { redirect: "manual" });
  assert.equal(invalid.status, 404);
});

test("карточка с описанием без обзоров индексируется, пустая — нет", async () => {
  const card = await page(`/media-objects/anime_series/${cardMediaId}`);
  assert.equal(card.response.status, 200);
  assert.equal(card.response.headers.get("x-robots-tag"), null);
  assert.ok(card.html.includes('name="robots" content="index, follow"'));
  assert.ok(!("review" in jsonLd(card.html)));
  const empty = await page(`/media-objects/movie/${emptyMediaId}`);
  assert.equal(empty.response.headers.get("x-robots-tag"), "noindex, nofollow");
});

test("английская версия: язык по адресу /en, ссылки и hreflang", async () => {
  const card = await page(`/en/media-objects/anime_series/${cardMediaId}`);
  assert.equal(card.response.status, 200);
  assert.ok(card.html.includes('<html lang="en">'));
  assert.ok(card.html.includes('name="robots" content="index, follow"'));
  assert.ok(
    card.html.includes(
      `<link rel="canonical" href="https://review-hub.ru/en/media-objects/anime_series/${cardMediaId}">`,
    ),
  );
  for (const [lang, href] of [
    ["ru", `https://review-hub.ru/media-objects/anime_series/${cardMediaId}`],
    ["en", `https://review-hub.ru/en/media-objects/anime_series/${cardMediaId}`],
    ["x-default", `https://review-hub.ru/media-objects/anime_series/${cardMediaId}`],
  ])
    assert.ok(
      card.html.includes(`<link rel="alternate" hreflang="${lang}" href="${href}">`),
      lang,
    );
  // Внутренние ссылки английской страницы ведут на английские адреса.
  assert.match(card.html, /href="\/en\/?"/);
  assert.doesNotMatch(card.html, /href="\/(reviews|profiles|media-objects)\//);

  // Русская версия той же карточки — русская, со ссылкой на английскую.
  const ru = await page(`/media-objects/anime_series/${cardMediaId}`);
  assert.ok(ru.html.includes('<html lang="ru">'));
  assert.ok(ru.html.includes('hreflang="en"'));

  const home = await page("/en");
  assert.equal(home.response.status, 200);
  assert.ok(home.html.includes('<link rel="canonical" href="https://review-hub.ru/en">'));
});

test("английская версия обзора закрыта от индекса, русская — нет", async () => {
  const en = await page(`/en/reviews/${reviewId}`);
  assert.equal(en.response.status, 200);
  assert.equal(en.response.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.ok(
    en.html.includes(
      `<link rel="canonical" href="https://review-hub.ru/reviews/${reviewId}">`,
    ),
  );
  assert.doesNotMatch(en.html, /hreflang=/);
  // Без префикса в английском интерфейсе (Accept-Language) обзор остаётся в индексе.
  const plain = await page(`/reviews/${reviewId}`, { "Accept-Language": "en-US" });
  assert.ok(plain.html.includes('<html lang="en">'));
  assert.equal(plain.response.headers.get("x-robots-tag"), null);
  assert.ok(plain.html.includes('name="robots" content="index, follow"'));
});

test("/en/ перенаправляет на /en", async () => {
  const response = await fetch(`${base}/en/?x=1`, { redirect: "manual" });
  assert.equal(response.status, 301);
  assert.equal(response.headers.get("location"), "/en?x=1");
});

test("catalog pages render real links, own metadata and breadcrumbs", async () => {
  const index = await page("/catalog");
  assert.equal(index.response.status, 200, index.html.slice(0, 500));
  assert.match(index.html, /<h1[^>]*>Каталог<\/h1>/);
  assert.match(index.html, /<a[^>]*href="\/catalog\/anime_series"/);
  assert.match(index.html, /<a[^>]*href="\/catalog\/anime_series\/slice-of-life"/);

  const type = await page("/catalog/anime_series");
  assert.equal(type.response.status, 200);
  assert.match(type.html, /<h1[^>]*>Аниме-сериалы<\/h1>/);
  assert.ok(type.html.includes(`href="/media-objects/anime_series/${cardMediaId}"`));
  assert.ok(type.html.includes('href="/catalog/anime_series?page=2"'));
  assert.ok(type.html.includes('name="robots" content="index, follow"'));
  assert.equal(type.response.headers.get("x-robots-tag"), null);

  const genre = await page("/catalog/anime_series/slice-of-life?page=2");
  assert.equal(genre.response.status, 200);
  assert.ok(
    genre.html.includes(
      "<title>Аниме-сериалы в жанре «Повседневность» — страница 2 · Review Hub</title>",
    ),
  );
  assert.ok(
    genre.html.includes(
      'rel="canonical" href="https://review-hub.ru/catalog/anime_series/slice-of-life?page=2"',
    ),
  );
  // Первая страница — без параметра, иначе у неё два адреса.
  assert.ok(genre.html.includes('href="/catalog/anime_series/slice-of-life"'));
  assert.ok(!genre.html.includes("?page=1"));
  const ld = jsonLd(genre.html);
  assert.equal(ld["@type"], "BreadcrumbList");
  assert.deepEqual(
    ld.itemListElement.map(({ position, item }) => [position, item]),
    [
      [1, "https://review-hub.ru/catalog"],
      [2, "https://review-hub.ru/catalog/anime_series"],
      [3, "https://review-hub.ru/catalog/anime_series/slice-of-life"],
    ],
  );

  const first = await page("/catalog/anime_series?page=1&utm_source=x");
  assert.ok(
    first.html.includes(
      'rel="canonical" href="https://review-hub.ru/catalog/anime_series"',
    ),
  );
});

test("English catalog pages keep the /en prefix in links and metadata", async () => {
  const { response, html } = await page("/en/catalog/anime_series/slice-of-life");
  assert.equal(response.status, 200);
  assert.match(html, /<h1[^>]*>Anime series: Slice of life<\/h1>/);
  assert.ok(html.includes(`href="/en/media-objects/anime_series/${cardMediaId}"`));
  assert.equal(jsonLd(html).itemListElement[0].item, "https://review-hub.ru/en/catalog");
});

test("missing catalog pages are a real 404", async () => {
  for (const path of [
    "/catalog/podcast",
    "/catalog/game",
    "/catalog/anime_series/erotic",
    "/catalog/anime_series/..%2Fmovie",
    "/catalog/anime_series?page=4",
    "/catalog/anime_series?page=0",
    "/catalog/anime_series?page=02",
    "/catalog/anime_series?page=",
  ]) {
    const { response } = await page(path);
    assert.ok([400, 404].includes(response.status), `${path}: ${response.status}`);
  }
});

test("a title page links to its type and only to genres that have a page", async () => {
  const { html } = await page(`/media-objects/anime_series/${cardMediaId}`);
  assert.match(html, /<a[^>]*href="\/catalog"[^>]*>Каталог<\/a>/);
  assert.match(html, /<a[^>]*href="\/catalog\/anime_series"[^>]*>Аниме-сериалы<\/a>/);
  assert.match(
    html,
    /<li><a[^>]*href="\/catalog\/anime_series\/action"[^>]*>Боевик<\/a><\/li>/,
  );
  assert.ok(html.includes("<li>Киберпанк</li>"));
});

test("home and search link to the catalog", async () => {
  for (const path of ["/", "/search"])
    assert.match((await page(path)).html, /<a[^>]*href="\/catalog"/, path);
});
