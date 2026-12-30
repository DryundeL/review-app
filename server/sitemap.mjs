import { z } from "zod";
import { setTimeout as delay } from "node:timers/promises";
import { escapeHtml } from "./html.mjs";

// Копия MediaType из src/shared/types/media.ts: сервер — чистый Node без сборки TS.
const MEDIA_TYPES = [
  "manga",
  "manhwa",
  "manhua",
  "light_novel",
  "comic",
  "book",
  "series",
  "movie",
  "dorama",
  "anime_series",
  "anime_movie",
  "cartoon_series",
  "cartoon_movie",
  "game",
];
const UUID = z
  .string()
  .uuid()
  .refine((id) => id !== "00000000-0000-0000-0000-000000000000")
  .transform((id) => id.toLowerCase());
const UPDATED_AT = z.string().datetime({ offset: true }).optional();
const MEDIA_TYPE = z.enum(MEDIA_TYPES);

/**
 * Сущности sitemap. key задаёт порядок обхода и формат курсора:
 * API отдаёт элементы по возрастанию key, nextCursor — key последнего элемента.
 * optional: 404/422 на первой странице значит «эндпоинт ещё не развёрнут»
 * (review-api отвечает VALIDATION_ERROR на неизвестную сущность) — группа пропускается.
 */
const ENTITIES = {
  reviews: {
    item: z.object({ id: UUID, updatedAt: UPDATED_AT }),
    cursor: UUID,
    key: ({ id }) => id,
    path: ({ id }) => `/reviews/${id}`,
  },
  authors: {
    item: z.object({ id: UUID, updatedAt: UPDATED_AT }),
    cursor: UUID,
    key: ({ id }) => id,
    path: ({ id }) => `/profiles/${id}`,
  },
  // Произведения с опубликованным обзором или описанием (правило noindex в MediaObjectPage);
  // id уникален лишь внутри type.
  media: {
    item: z.object({ type: MEDIA_TYPE, id: UUID, updatedAt: UPDATED_AT }),
    cursor: z
      .string()
      .regex(/^[a-z_]+:[0-9a-fA-F-]{36}$/)
      .transform((value) => {
        const [type, id] = value.split(":");
        return `${MEDIA_TYPE.parse(type)}:${UUID.parse(id)}`;
      }),
    key: ({ type, id }) => `${type}:${id}`,
    path: ({ type, id }) => `/media-objects/${type}/${id}`,
    // Карточка каталога есть и на английском (данные API по языку): /en/... тоже в индексе.
    english: true,
    optional: true,
  },
  // Опубликованные публичные топы; unlisted и скрытые модерацией API не отдаёт.
  "list-results": {
    item: z.object({ id: UUID, updatedAt: UPDATED_AT }),
    cursor: UUID,
    key: ({ id }) => id,
    path: ({ id }) => `/list-results/${id}`,
    optional: true,
  },
};
const pageSchema = (entity) =>
  z.object({
    items: z.array(entity.item).max(1000),
    nextCursor: z.union([z.literal(""), entity.cursor]),
  });
// Страницы каталога: GENRE_SLUG из src/shared/lib/catalogPath.ts.
const CATALOG = z.object({
  types: z
    .array(
      z.object({
        type: MEDIA_TYPE,
        genres: z
          .array(z.object({ slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) }))
          .max(1000),
      }),
    )
    .max(MEDIA_TYPES.length),
});
class EndpointMissing extends Error {}
const XML_LIMIT = 50 * 1024 * 1024;
const XML_HEADER = '<?xml version="1.0" encoding="UTF-8"?>';

export function isSitemapPath(path) {
  return (
    path === "/sitemap.xml" ||
    path === "/sitemap-pages.xml" ||
    /^\/sitemap-(reviews|authors|media|list-results)-[1-9][0-9]*\.xml$/.test(path)
  );
}

function xmlDocument(tag, entries) {
  const xml = `${XML_HEADER}\n<${tag} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</${tag}>`;
  if (Buffer.byteLength(xml, "utf8") > XML_LIMIT)
    throw new Error("Sitemap XML exceeds protocol size limit");
  return xml;
}

/** ponytail: XML хранится в памяти; при миллионах URL вынести части в файловое/object storage.
 * Один готовый набор XML на процесс; обновление атомарное, просроченные данные не выдаются. */
export function createSitemap({ apiBase, siteUrl, fetchImpl = fetch, now = Date.now }) {
  const origin = new URL(siteUrl);
  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  )
    throw new Error("Invalid canonical site URL");
  const base = apiBase.replace(/\/$/, "");
  const shutdown = new AbortController();
  let snapshot = null;
  let pending = null;
  let retryAt = 0;
  const reportedMissing = new Set();

  function loadPage(entity, cursor, generationSignal) {
    const url = new URL(`${base}/v1/sitemap/${entity}`);
    url.searchParams.set("limit", "1000");
    if (cursor) url.searchParams.set("cursor", cursor);
    const optional = ENTITIES[entity].optional && !cursor;
    return loadJson(url, pageSchema(ENTITIES[entity]), optional, generationSignal);
  }

  /** Главная, подписка и каталог с типами и жанрами. Какие из них существуют, решает API. */
  async function pagePaths(generationSignal) {
    try {
      const url = new URL(`${base}/v1/catalog`);
      const { types } = await loadJson(url, CATALOG, true, generationSignal);
      const sections = types.flatMap(({ type, genres }) => [
        `/catalog/${type}`,
        ...genres.map(({ slug }) => `/catalog/${type}/${slug}`),
      ]);
      return ["", "/ultimate", "/catalog", ...sections];
    } catch (error) {
      if (error instanceof EndpointMissing) return ["", "/ultimate"];
      throw error;
    }
  }

  async function loadJson(url, schema, optional, generationSignal) {
    const signal = AbortSignal.any([shutdown.signal, generationSignal]);
    for (let attempt = 0; ; attempt++) {
      const response = await fetchImpl(url, {
        headers: { Accept: "application/json" },
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)]),
      });
      if (response.status === 429 && attempt < 2) {
        const retry = response.headers.get("Retry-After");
        const seconds = retry === null ? NaN : Number(retry);
        const milliseconds = Number.isFinite(seconds)
          ? seconds * 1000
          : Date.parse(retry ?? "") - now();
        await response.body?.cancel();
        await delay(
          Math.min(
            Math.max(Number.isFinite(milliseconds) ? milliseconds : 1000, 0),
            10_000,
          ),
          undefined,
          { signal },
        );
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        if (optional && (response.status === 404 || response.status === 422))
          throw new EndpointMissing("Sitemap API endpoint is not deployed");
        throw new Error("Sitemap API request failed");
      }
      const text = await response.text();
      if (text.length > 256_000) throw new Error("Sitemap API page exceeds size limit");
      return schema.parse(JSON.parse(text));
    }
  }

  async function build() {
    const generation = new AbortController();
    const files = new Map();
    try {
      const [pages, ...groups] = await Promise.all([
        pagePaths(generation.signal),
        ...Object.entries(ENTITIES).map(async ([entity, config]) => {
          const names = [];
          let entries = [];
          let cursor = "";
          let previous = "";
          function flush() {
            if (!entries.length) return;
            const name = `/sitemap-${entity}-${names.length + 1}.xml`;
            files.set(name, xmlDocument("urlset", entries));
            names.push(name);
            entries = [];
            if (files.size > 50_000)
              throw new Error("Sitemap index exceeds protocol count limit");
          }
          do {
            let page;
            try {
              page = await loadPage(entity, cursor, generation.signal);
            } catch (error) {
              if (error instanceof EndpointMissing) {
                // Один раз на процесс: сборка повторяется каждые 5 минут.
                if (!reportedMissing.has(entity))
                  console.warn(`Sitemap: /v1/sitemap/${entity} is unavailable, skipping`);
                reportedMissing.add(entity);
                return [];
              }
              throw error;
            }
            for (const item of page.items) {
              const key = config.key(item);
              if (key <= previous || key <= cursor)
                throw new Error("Sitemap keys must advance in API order");
              previous = key;
              // lastmod — только из API: выдуманная дата хуже отсутствующей.
              const lastmod = item.updatedAt
                ? `<lastmod>${escapeHtml(new Date(item.updatedAt).toISOString())}</lastmod>`
                : "";
              const path = config.path(item);
              for (const localePath of config.english ? [path, `/en${path}`] : [path]) {
                const loc = escapeHtml(new URL(localePath, origin).href);
                entries.push(`<url><loc>${loc}</loc>${lastmod}</url>`);
                if (entries.length === 50_000) flush();
              }
            }
            if (
              page.nextCursor &&
              (!page.items.length ||
                page.nextCursor < previous ||
                page.nextCursor <= cursor)
            )
              throw new Error("Sitemap cursor does not advance");
            cursor = page.nextCursor;
          } while (cursor);
          flush();
          return names;
        }),
      ]);
      files.set(
        "/sitemap-pages.xml",
        xmlDocument(
          "urlset",
          pages
            .flatMap((path) => [path || "/", `/en${path}`])
            .map(
              (path) => `<url><loc>${escapeHtml(new URL(path, origin).href)}</loc></url>`,
            ),
        ),
      );
      const names = ["/sitemap-pages.xml", ...groups.flat()];
      files.set(
        "/sitemap.xml",
        xmlDocument(
          "sitemapindex",
          names.map(
            (name) =>
              `<sitemap><loc>${escapeHtml(new URL(name, origin).href)}</loc></sitemap>`,
          ),
        ),
      );
      return { files, expiresAt: now() + 5 * 60_000 };
    } finally {
      generation.abort();
    }
  }

  function refresh() {
    if (pending) return pending;
    if (now() < retryAt)
      return Promise.reject(new Error("Sitemap rebuild is in cooldown"));
    pending = build()
      .then((next) => {
        snapshot = next;
        return next;
      })
      .catch((error) => {
        retryAt = now() + 30_000;
        throw error;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  }

  return {
    async get(path, signal) {
      if (!isSitemapPath(path)) return null;
      const ready =
        snapshot && now() < snapshot.expiresAt
          ? snapshot
          : await waitForBuild(refresh(), signal);
      return ready.files.get(path) ?? null;
    },
    close() {
      shutdown.abort();
    },
  };
}

// Долгая генерация продолжается совместно для всех запросов, но не удерживает HTTP до таймаута nginx.
function waitForBuild(task, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => finish(reject, new Error("Sitemap is still building")),
      20_000,
    );
    const abort = () => finish(reject, signal.reason);
    function finish(callback, result) {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      callback(result);
    }
    task.then(
      (value) => finish(resolve, value),
      (error) => finish(reject, error),
    );
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}
