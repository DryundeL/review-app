import { AsyncLocalStorage } from "node:async_hooks";
import { isIP } from "node:net";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { dehydrate } from "@tanstack/react-query";
import { AppProviders } from "@/app/providers";
import { AppRoutes } from "@/app/router";
import { createQueryClient } from "@/app/queryClient";
import {
  getMediaObject,
  getMediaTopReviews,
  getReview,
  listFeed,
  listUserReviews,
} from "@/entities/review";
import {
  fetchCatalogGenres,
  fetchCatalogIndex,
  fetchCatalogPage,
} from "@/entities/catalog";
import { fetchResult, fetchTemplate, isOwnerView } from "@/entities/list";
import { fetchBattle, fetchBattles } from "@/entities/battle";
import { fetchUltimate, ULTIMATE_GUEST_QUERY_KEY } from "@/entities/ultimate";
import { fetchPublicProfile } from "@/entities/user";
import { fetchProfileAchievements } from "@/entities/achievement";
import {
  fetchSearch,
  fetchSearchTrends,
  sanitizeSearchQuery,
  type SearchTrendsTab,
} from "@/entities/search";
import { ApiError, setForwardedForProvider } from "@/shared/api";
import { PageMetaContext } from "@/shared/hooks/pageMetaContext";
import {
  metaForPath,
  resolvePageMeta as resolveMeta,
  type PageMeta,
} from "@/shared/lib/pageMeta";
import {
  localeFromAcceptLanguage,
  setLocaleProvider,
  tr,
  type Locale,
} from "@/shared/i18n";
import { EN_PREFIX, localizedPath, splitLocalePath } from "@/shared/i18n/localePath";
import { parseCatalogPage } from "@/shared/lib/catalogPath";
import { isClientOnlyPath, isPublicPath } from "@/shared/lib/publicRoutes";
import { MEDIA_TYPES } from "@/shared/types/media";

type Visitor = { ip: string | undefined; locale: Locale };

const visitor = new AsyncLocalStorage<Visitor>();
setForwardedForProvider(() => visitor.getStore()?.ip);
setLocaleProvider(() => visitor.getStore()?.locale ?? "ru");

/** Язык из адреса /en, иначе из Accept-Language; сервер подставляет его и в оболочку. */
export function resolveLocale(acceptLanguage: unknown, url = "/"): Locale {
  return (
    splitLocalePath(new URL(url, "http://ssr.invalid").pathname).locale ??
    localeFromAcceptLanguage(acceptLanguage)
  );
}

/**
 * Только гостевые данные: cookies и авторизация посетителя не принимаются.
 * clientIp — X-Real-IP от хостового nginx; нужен только для rate limit API.
 * locale — из Accept-Language (resolveLocale); влияет только на язык интерфейса.
 */
export function render(
  url: string,
  requestSignal?: AbortSignal,
  clientIp?: unknown,
  locale: Locale = "ru",
) {
  const ip = typeof clientIp === "string" && isIP(clientIp) ? clientIp : undefined;
  return visitor.run({ ip, locale }, () => renderPage(url, requestSignal));
}

export function resolvePageMeta(meta: PageMeta, locale: Locale = "ru", url = "/") {
  const urlLocale = splitLocalePath(new URL(url, "http://ssr.invalid").pathname).locale;
  return visitor.run({ ip: undefined, locale }, () => resolveMeta(meta, urlLocale));
}

async function renderPage(url: string, requestSignal?: AbortSignal) {
  const location = new URL(url, "http://ssr.invalid");
  // Английская версия живёт под /en: роутер работает с путём без префикса.
  const { locale: urlLocale, path: pathname } = splitLocalePath(location.pathname);
  const basename = urlLocale === "en" ? EN_PREFIX : undefined;
  if (location.pathname === `${EN_PREFIX}/`)
    return {
      html: "",
      status: 301,
      redirect: `${EN_PREFIX}${location.search}`,
      meta: null,
      state: null,
    };
  const queryClient = createQueryClient();
  const meta: { current: PageMeta | null } = { current: metaForPath(pathname) };
  const signal = requestSignal
    ? AbortSignal.any([requestSignal, AbortSignal.timeout(5_000)])
    : AbortSignal.timeout(5_000);
  try {
    const legacyMedia = LEGACY_MEDIA_PATH.exec(pathname);
    if (legacyMedia) {
      const id = legacyMedia[1]!.toLowerCase();
      const type = await resolveLegacyMediaType(id, signal);
      return {
        html: "",
        status: 301,
        redirect: `${localizedPath(`/media-objects/${type}/${id}`, urlLocale ?? "ru")}${location.search}`,
        meta: null,
        state: null,
      };
    }
    if (!isPublicPath(pathname)) {
      const status = isClientOnlyPath(pathname) ? 200 : 404;
      return {
        html: status === 404 ? errorHtml(404) : "",
        status,
        meta: { ...meta.current, noindex: true },
        state: null,
      };
    }
    if (pathname === "/") {
      await queryClient.fetchInfiniteQuery({
        queryKey: ["feed", "new", "all", null],
        initialPageParam: undefined,
        queryFn: () => listFeed({ sort: "new", mode: "all", limit: 20 }, signal),
        retry: false,
      });
    } else if (pathname === "/search") {
      const q = sanitizeSearchQuery(location.searchParams.get("q") ?? "");
      const requestedTab = location.searchParams.get("tab");
      const tab: SearchTrendsTab =
        requestedTab === "authors" || requestedTab === "types" ? requestedTab : "media";
      if (q)
        await queryClient.fetchQuery({
          queryKey: ["search", q],
          queryFn: () => fetchSearch({ q, limit: 20 }, signal),
          retry: false,
        });
      else
        await queryClient.fetchQuery({
          queryKey: ["search-trends", tab],
          queryFn: () => fetchSearchTrends({ tab, limit: 10 }, signal),
          retry: false,
        });
    } else if (pathname === "/catalog") {
      await queryClient.fetchQuery({
        queryKey: ["catalog"],
        queryFn: () => fetchCatalogIndex(signal),
        retry: false,
      });
    } else if (pathname.startsWith("/catalog/")) {
      const [, , type = "", slug] = pathname.split("/");
      const page = parseCatalogPage(location.searchParams.get("page"));
      await queryClient.fetchQuery({
        queryKey: ["catalog-page", type, slug ?? null, page],
        queryFn: () => fetchCatalogPage({ type, slug, page }, signal),
        retry: false,
      });
    } else if (pathname === "/ultimate") {
      await queryClient.fetchQuery({
        queryKey: ULTIMATE_GUEST_QUERY_KEY,
        queryFn: () => fetchUltimate(signal),
        retry: false,
      });
    } else if (pathname === "/lists") {
      // Данные списков клиент загружает сам: SSR отдаёт оболочку страницы.
    } else if (pathname === "/battles") {
      await queryClient.fetchInfiniteQuery({
        queryKey: ["battles", "all"],
        initialPageParam: undefined,
        queryFn: () => fetchBattles(undefined, signal),
        retry: false,
      });
    } else if (pathname.startsWith("/battles/")) {
      const id = pathname.split("/")[2]!;
      const battle = await queryClient.fetchQuery({
        queryKey: ["battle", id],
        queryFn: () => fetchBattle(id, signal),
        retry: false,
      });
      // Скрытую битву сервер отдаёт только автору, а SSR всегда гостевой.
      if (battle.moderation) throw new ApiError(404, "NOT_FOUND", "Не найдено.");
    } else if (/^\/list-templates\/[^/]+$/.test(pathname)) {
      const id = pathname.split("/")[2]!;
      const template = await queryClient.fetchQuery({
        queryKey: ["list-template", id],
        queryFn: () => fetchTemplate(id, signal),
        retry: false,
      });
      // SSR всегда гостевой; поля владельца означают чужую утечку — не рендерим.
      if (isOwnerView(template)) throw new ApiError(404, "NOT_FOUND", "Не найдено.");
    } else if (/^\/list-results\/[^/]+$/.test(pathname)) {
      const id = pathname.split("/")[2]!;
      const result = await queryClient.fetchQuery({
        queryKey: ["list-result", id],
        queryFn: () => fetchResult(id, signal),
        retry: false,
      });
      if (isOwnerView(result)) throw new ApiError(404, "NOT_FOUND", "Не найдено.");
    } else {
      const id = pathname.split("/")[2]!;
      if (pathname.startsWith("/reviews/")) {
        const review = await queryClient.fetchQuery({
          queryKey: ["review", id],
          queryFn: () => getReview(id, signal),
          retry: false,
        });
        if (review.status !== "published")
          throw new ApiError(404, "NOT_FOUND", "Не найдено.");
      } else if (pathname.startsWith("/media-objects/")) {
        // Без декодирования: допустимые тип и UUID его не требуют, остальное API-слой отсечёт 404.
        const [, , type = "", mediaId = ""] = pathname.split("/");
        await queryClient.fetchQuery({
          queryKey: ["media-object", type, mediaId],
          queryFn: () => getMediaObject(type, mediaId, signal),
          retry: false,
        });
        await Promise.all([
          queryClient.prefetchQuery({
            queryKey: ["media-top-reviews", type, mediaId, null],
            queryFn: () => getMediaTopReviews(type, mediaId, signal),
            retry: false,
          }),
          queryClient.prefetchQuery({
            queryKey: ["catalog-genres", type],
            queryFn: () => fetchCatalogGenres(type, signal),
            retry: false,
          }),
        ]);
      } else {
        const profile = await queryClient.fetchQuery({
          queryKey: ["profile", id],
          queryFn: () => fetchPublicProfile(id, signal),
          retry: false,
        });
        if (profile.isProfilePrivate || profile.isMe)
          throw new ApiError(404, "NOT_FOUND", "Не найдено.");
        await Promise.all([
          queryClient.prefetchQuery({
            queryKey: ["user-reviews", id],
            queryFn: () => listUserReviews(id, 50, signal),
            retry: false,
          }),
          queryClient.prefetchQuery({
            queryKey: ["profile-achievements", id],
            queryFn: () => fetchProfileAchievements(id, signal),
            retry: false,
          }),
        ]);
      }
    }
    const html = renderToString(
      <PageMetaContext.Provider value={meta}>
        <AppProviders queryClient={queryClient}>
          <StaticRouter
            basename={basename}
            location={location.pathname + location.search}
          >
            <AppRoutes />
          </StaticRouter>
        </AppProviders>
      </PageMetaContext.Provider>,
    );
    return { html, meta: meta.current, status: 200, state: dehydrate(queryClient) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      // Лимит API посетителя исчерпан. 503 + Retry-After — временная ошибка для
      // поисковиков (без noindex), а пустой #root даёт браузеру отрисовать SPA,
      // которая загрузит данные сама, без паузы на сервере.
      return { html: "", status: 503, meta: meta.current, state: null };
    }
    const status = error instanceof ApiError && error.status === 404 ? 404 : 503;
    return {
      html: errorHtml(status),
      status,
      meta: {
        path: pathname,
        title:
          status === 404
            ? tr("Страница недоступна", "Page unavailable")
            : tr("Сервис временно недоступен", "Service temporarily unavailable"),
        noindex: true,
      },
      state: null,
    };
  } finally {
    queryClient.clear();
  }
}

/** Старый формат адреса произведения, без типа: /media-objects/:id. */
const LEGACY_MEDIA_PATH =
  /^\/media-objects\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;

/**
 * Тип произведения по id для 301 со старых адресов, по которым ещё есть показы в поиске.
 * API ищет только по паре тип+id, поэтому проверяем все типы параллельно. Такие адреса
 * открывают в основном поисковые роботы, у них нет лимита API.
 * 404 — только если все типы ответили 404; иначе ошибку обрабатывает общий catch (503).
 */
async function resolveLegacyMediaType(id: string, signal: AbortSignal) {
  const results = await Promise.allSettled(
    MEDIA_TYPES.map((type) => getMediaObject(type, id, signal).then(() => type)),
  );
  const found = results.find((result) => result.status === "fulfilled");
  if (found) return found.value;
  const failure = results.find(
    (result) =>
      result.status === "rejected" &&
      !(result.reason instanceof ApiError && result.reason.status === 404),
  );
  if (failure) throw (failure as PromiseRejectedResult).reason;
  throw new ApiError(404, "NOT_FOUND", "Не найдено.");
}

function errorHtml(status: number) {
  return renderToString(
    <main className="screen">
      <h1>
        {status === 404
          ? tr(
              "Страница недоступна или не существует",
              "This page is unavailable or does not exist",
            )
          : tr("Не удалось загрузить страницу", "Could not load the page")}
      </h1>
      <a href="/">{tr("На главную", "Go to home")}</a>
    </main>,
  );
}
