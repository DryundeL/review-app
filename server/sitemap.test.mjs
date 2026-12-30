import assert from "node:assert/strict";
import test from "node:test";
import { createSitemap } from "./sitemap.mjs";

const siteUrl = "https://review-hub.ru/";
const apiBase = "http://api.test";
const id = (number) =>
  `${number.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const empty = () => json({ items: [], nextCursor: "" });

function fixture(handler, { catalog = () => json({ types: [] }), ...options } = {}) {
  const calls = [];
  const service = createSitemap({
    apiBase,
    siteUrl,
    ...options,
    fetchImpl: async (url, init) => {
      if (new URL(url).pathname === "/v1/catalog") return catalog(init);
      calls.push({ url: new URL(url), init });
      return handler(new URL(url), init);
    },
  });
  return { service, calls };
}

test("sitemap traverses all cursors and builds canonical URLs from IDs without credentials or invented lastmod", async () => {
  const { service, calls } = fixture((url) => {
    if (url.pathname.endsWith("/reviews"))
      return url.searchParams.has("cursor")
        ? json({ items: [{ id: id(3) }], nextCursor: "" })
        : json({ items: [{ id: id(2) }], nextCursor: id(2) });
    if (url.pathname.endsWith("/authors"))
      return json({ items: [{ id: id(4) }], nextCursor: "" });
    if (url.pathname.endsWith("/media")) return json({}, 404);
    if (url.pathname.endsWith("/list-results")) return json({}, 404);
    throw new Error("unexpected endpoint");
  });
  const index = await service.get("/sitemap.xml");
  assert.ok(index.includes("<sitemapindex"));
  assert.ok(index.includes("https://review-hub.ru/sitemap-authors-1.xml"));
  assert.ok((await service.get("/sitemap-pages.xml")).includes(`<loc>${siteUrl}</loc>`));
  const reviews = await service.get("/sitemap-reviews-1.xml");
  assert.ok(reviews.includes(`/reviews/${id(2)}`));
  assert.ok(reviews.includes(`/reviews/${id(3)}`));
  assert.ok(!index.includes("sitemap-media"));
  assert.equal(await service.get("/sitemap-media-1.xml"), null);
  assert.ok((await service.get("/sitemap-authors-1.xml")).includes(`/profiles/${id(4)}`));
  assert.ok(!index.includes("<lastmod>"));
  assert.ok(!reviews.includes("<lastmod>"));
  assert.equal(calls.length, 5);
  assert.ok(
    calls.every(
      ({ init, url }) =>
        !init.headers.Authorization &&
        !init.headers.Cookie &&
        init.credentials === "omit" &&
        url.searchParams.get("limit") === "1000",
    ),
  );
  assert.equal(await service.get("/sitemap-authors-2.xml"), null);
});

test("sitemap splits after 50000 URLs and does not stop at one API page", async () => {
  const { service, calls } = fixture((url) => {
    if (!url.pathname.endsWith("/reviews")) return empty();
    const start = url.searchParams.has("cursor")
      ? parseInt(url.searchParams.get("cursor").slice(0, 8), 16) + 1
      : 1;
    const end = Math.min(start + 999, 50001);
    return json({
      items: Array.from({ length: end - start + 1 }, (_, index) => ({
        id: id(start + index),
      })),
      nextCursor: end < 50001 ? id(end) : "",
    });
  });
  const index = await service.get("/sitemap.xml");
  assert.ok(index.includes("sitemap-reviews-2.xml"));
  assert.equal(
    ((await service.get("/sitemap-reviews-1.xml")).match(/<url>/g) ?? []).length,
    50000,
  );
  assert.equal(
    ((await service.get("/sitemap-reviews-2.xml")).match(/<url>/g) ?? []).length,
    1,
  );
  assert.equal(calls.filter(({ url }) => url.pathname.endsWith("/reviews")).length, 51);
});

test("cache refresh removes old URLs and concurrent requests share one generation", async () => {
  let now = 0;
  let current = id(1);
  const { service, calls } = fixture(
    (url) =>
      url.pathname.endsWith("/media")
        ? empty()
        : json({ items: [{ id: current }], nextCursor: "" }),
    { now: () => now },
  );
  await Promise.all([service.get("/sitemap.xml"), service.get("/sitemap-authors-1.xml")]);
  assert.equal(calls.length, 4);
  current = id(2);
  now = 300001;
  const authors = await service.get("/sitemap-authors-1.xml");
  assert.ok(authors.includes(id(2)));
  assert.ok(!authors.includes(id(1)));
  assert.equal(calls.length, 8);
});

test("failed refresh never serves a stale or partial sitemap and retries after cooldown", async () => {
  let now = 0;
  let fail = false;
  const { service, calls } = fixture(
    (url) =>
      fail
        ? json({}, 500)
        : url.pathname.endsWith("/media")
          ? empty()
          : json({ items: [{ id: id(1) }], nextCursor: "" }),
    { now: () => now },
  );
  await service.get("/sitemap.xml");
  fail = true;
  now = 300001;
  await assert.rejects(service.get("/sitemap.xml"));
  const failedCount = calls.length;
  await assert.rejects(service.get("/sitemap.xml"));
  assert.equal(calls.length, failedCount);
  fail = false;
  now += 30001;
  assert.ok((await service.get("/sitemap.xml")).includes("<sitemapindex"));
});

test("invalid IDs, out-of-order items and non-advancing cursors fail closed", async () => {
  for (const payload of [
    { items: [{ id: "../settings" }], nextCursor: "" },
    { items: [{ id: "00000000-0000-0000-0000-000000000000" }], nextCursor: "" },
    { items: [{ id: id(2) }, { id: id(1) }], nextCursor: "" },
    { items: [{ id: id(2) }], nextCursor: id(1) },
    { items: [], nextCursor: id(1) },
    { items: [{ id: id(1) }] },
  ]) {
    const { service } = fixture(() => json(payload));
    await assert.rejects(service.get("/sitemap.xml"));
  }
  const { service } = fixture(() => json({ items: [{ id: id(1) }], nextCursor: id(1) }));
  await assert.rejects(service.get("/sitemap.xml"));
});

test("429 uses bounded retry and unknown sitemap names never call the API", async () => {
  let limited = false;
  const { service, calls } = fixture((url) => {
    if (url.pathname.endsWith("/authors") && !limited) {
      limited = true;
      return new Response(null, { status: 429, headers: { "Retry-After": "0" } });
    }
    return empty();
  });
  assert.equal(await service.get("/sitemap-settings-1.xml"), null);
  assert.equal(calls.length, 0);
  assert.ok((await service.get("/sitemap.xml")).includes("sitemap-pages.xml"));
  assert.equal(calls.length, 5);
  assert.equal(await service.get("/sitemap-authors-1.xml"), null);
});

test("cancelling one HTTP request does not cancel the shared build", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const { service, calls } = fixture(async () => {
    await gate;
    return empty();
  });
  const controller = new AbortController();
  const cancelled = service.get("/sitemap.xml", controller.signal);
  const other = service.get("/sitemap.xml");
  controller.abort();
  await assert.rejects(cancelled);
  assert.ok(calls.every(({ init }) => !init.signal.aborted));
  release();
  assert.ok((await other).includes("<sitemapindex"));
  assert.equal(calls.length, 4);
});

test("media sitemap addresses titles by type and id, pages by (type, id) and keeps API lastmod", async () => {
  const { service, calls } = fixture((url) => {
    if (!url.pathname.endsWith("/media")) return empty();
    return url.searchParams.get("cursor") === `movie:${id(1)}`
      ? json({
          items: [{ type: "movie", id: id(2) }],
          nextCursor: "",
        })
      : json({
          items: [
            { type: "anime_series", id: id(9), updatedAt: "2026-12-01T10:00:00+03:00" },
            { type: "movie", id: id(1) },
          ],
          nextCursor: `movie:${id(1)}`,
        });
  });
  const index = await service.get("/sitemap.xml");
  assert.ok(index.includes("https://review-hub.ru/sitemap-media-1.xml"));
  const media = await service.get("/sitemap-media-1.xml");
  assert.ok(
    media.includes(
      `<url><loc>https://review-hub.ru/media-objects/anime_series/${id(9)}</loc><lastmod>2026-12-01T07:00:00.000Z</lastmod></url>`,
    ),
  );
  assert.ok(
    media.includes(
      `<url><loc>https://review-hub.ru/media-objects/movie/${id(1)}</loc></url>`,
    ),
  );
  assert.ok(media.includes(`/media-objects/movie/${id(2)}`));
  assert.equal(calls.filter(({ url }) => url.pathname.endsWith("/media")).length, 2);
});

test("media sitemap fails closed on unknown types, bad order, bad cursors and server errors", async () => {
  // Фабрики, а не clone(): отмена тела у ветки tee ждёт вторую ветку и зависает.
  for (const response of [
    () => json({ items: [{ type: "../settings", id: id(1) }], nextCursor: "" }),
    () => json({ items: [{ id: id(1) }], nextCursor: "" }),
    () =>
      json({ items: [{ type: "movie", id: id(1), updatedAt: "вчера" }], nextCursor: "" }),
    () =>
      json({
        items: [
          { type: "movie", id: id(1) },
          { type: "anime_series", id: id(2) },
        ],
        nextCursor: "",
      }),
    () => json({ items: [{ type: "movie", id: id(2) }], nextCursor: `movie:${id(1)}` }),
    () =>
      json({ items: [{ type: "movie", id: id(1) }], nextCursor: `settings:${id(2)}` }),
    () => json({ items: [{ type: "movie", id: id(1) }], nextCursor: id(2) }),
    () => json({}, 500),
  ]) {
    const { service } = fixture((url) =>
      url.pathname.endsWith("/media") ? response() : empty(),
    );
    await assert.rejects(service.get("/sitemap.xml"));
  }
});

test("media endpoint that is not deployed yet (404 or 422) is skipped", async () => {
  for (const status of [404, 422]) {
    const { service } = fixture((url) =>
      url.pathname.endsWith("/media") ? json({}, status) : empty(),
    );
    const index = await service.get("/sitemap.xml");
    assert.ok(index.includes("sitemap-pages.xml"));
    assert.ok(!index.includes("sitemap-media"));
  }
});

test("only the optional media endpoint may be missing", async () => {
  const { service } = fixture((url) =>
    url.pathname.endsWith("/reviews") ? json({}, 404) : empty(),
  );
  await assert.rejects(service.get("/sitemap.xml"));
});

test("published tops go to their own sitemap file; a missing endpoint is skipped", async () => {
  const { service } = fixture((url) =>
    url.pathname.endsWith("/list-results")
      ? json({
          items: [{ id: id(7), updatedAt: "2026-11-27T16:45:46Z" }],
          nextCursor: "",
        })
      : empty(),
  );
  const index = await service.get("/sitemap.xml");
  assert.ok(index.includes("https://review-hub.ru/sitemap-list-results-1.xml"));
  const tops = await service.get("/sitemap-list-results-1.xml");
  assert.ok(tops.includes(`<loc>https://review-hub.ru/list-results/${id(7)}</loc>`));
  assert.ok(tops.includes("<lastmod>2026-11-27T16:45:46.000Z</lastmod>"));

  const old = fixture((url) =>
    url.pathname.endsWith("/list-results") ? json({}, 404) : empty(),
  );
  assert.ok(!(await old.service.get("/sitemap.xml")).includes("sitemap-list-results"));
  assert.equal(await old.service.get("/sitemap-list-results-1.xml"), null);
});

test("английские адреса: главная и карточки произведений, обзоры — только русские", async () => {
  const { service } = fixture((url) => {
    if (url.pathname.endsWith("/media"))
      return json({ items: [{ type: "movie", id: id(5) }], nextCursor: "" });
    if (url.pathname.endsWith("/reviews"))
      return json({ items: [{ id: id(6) }], nextCursor: "" });
    return empty();
  });
  await service.get("/sitemap.xml");
  const pages = await service.get("/sitemap-pages.xml");
  assert.ok(pages.includes("<loc>https://review-hub.ru/</loc>"));
  assert.ok(pages.includes("<loc>https://review-hub.ru/en</loc>"));
  assert.ok(pages.includes("<loc>https://review-hub.ru/ultimate</loc>"));
  assert.ok(pages.includes("<loc>https://review-hub.ru/en/ultimate</loc>"));
  const media = await service.get("/sitemap-media-1.xml");
  assert.ok(
    media.includes(`<loc>https://review-hub.ru/media-objects/movie/${id(5)}</loc>`),
  );
  assert.ok(
    media.includes(`<loc>https://review-hub.ru/en/media-objects/movie/${id(5)}</loc>`),
  );
  const reviews = await service.get("/sitemap-reviews-1.xml");
  assert.ok(!reviews.includes("/en/"));
});

test("страницы каталога попадают в sitemap-pages на двух языках, без страниц ?page=", async () => {
  let request;
  const { service } = fixture(empty, {
    catalog: (init) => {
      request = init;
      return json({
        types: [
          {
            type: "movie",
            count: 60,
            genres: [{ genre: "slice of life", slug: "slice-of-life", count: 50 }],
          },
        ],
      });
    },
  });
  const pages = await service.get("/sitemap-pages.xml");
  for (const path of ["/catalog", "/catalog/movie", "/catalog/movie/slice-of-life"])
    for (const prefix of ["", "/en"])
      assert.ok(pages.includes(`<loc>https://review-hub.ru${prefix}${path}</loc>`), path);
  assert.ok(!pages.includes("page="));
  assert.equal(request.credentials, "omit");
});

test("без эндпоинта каталога sitemap работает, на чужих данных — ошибка", async () => {
  const old = fixture(empty, { catalog: () => json({}, 404) });
  const pages = await old.service.get("/sitemap-pages.xml");
  assert.ok(pages.includes("<loc>https://review-hub.ru/en</loc>"));
  assert.ok(pages.includes("<loc>https://review-hub.ru/ultimate</loc>"));
  assert.ok(pages.includes("<loc>https://review-hub.ru/en/ultimate</loc>"));
  assert.ok(!pages.includes("/catalog"));
  for (const catalog of [
    () => json({}, 500),
    () => json({ types: [{ type: "../settings", genres: [] }] }),
    () => json({ types: [{ type: "movie", genres: [{ slug: "a/../b" }] }] }),
  ])
    await assert.rejects(fixture(empty, { catalog }).service.get("/sitemap.xml"));
});
