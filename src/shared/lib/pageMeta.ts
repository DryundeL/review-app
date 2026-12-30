import { appConfig } from "../config/index.ts";
import { getLocale, tr, type Locale } from "../i18n/index.ts";
import { isBilingualPath, localizedPath, splitLocalePath } from "../i18n/localePath.ts";

export type PageMeta = {
  title?: string;
  description?: string;
  path?: string;
  image?: string;
  noindex?: boolean;
  /** og:type; обзоры — article, остальное — website. */
  type?: "website" | "article";
  /** Разметка schema.org для поисковиков; уходит в head как JSON-LD. */
  jsonLd?: Record<string, unknown>;
};

const JSON_LD_ID = "page-jsonld";

const SITE_NAME = "Review Hub";

function defaultDescription(): string {
  return tr(
    "Review Hub (Ревью Хаб) — обзоры аниме, манги, фильмов и сериалов. Делитесь рецензиями, ставьте оценки и находите, что посмотреть или почитать.",
    "Review Hub — reviews of anime, manga, movies and TV series. Share reviews, rate titles and find what to watch or read next.",
  );
}

function upsertMeta(attr: "name" | "property", key: string, content: string): void {
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function upsertLink(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
}

export type HreflangLink = { hreflang: "ru" | "en" | "x-default"; href: string };

/**
 * Ставит title/description/OG/canonical/hreflang. Без сторонних SEO-библиотек.
 * urlLocale — язык из адреса (`en` для /en/...), а не язык интерфейса: адрес без
 * префикса может отрисоваться по-английски по Accept-Language, но он остаётся
 * русской страницей и не должен закрываться от индекса.
 */
export function resolvePageMeta(meta: PageMeta, urlLocale: Locale | null = null) {
  const title = meta.title
    ? meta.title.includes(SITE_NAME)
      ? meta.title
      : `${meta.title} · ${SITE_NAME}`
    : `${SITE_NAME} — ${tr("обзоры аниме, манги, фильмов и сериалов", "reviews of anime, manga, movies and TV series")}`;
  const description = meta.description?.trim() || defaultDescription();
  const path = meta.path ?? "/";
  const bilingual = isBilingualPath(path);
  const absolute = (localePath: string) =>
    new URL(localePath, appConfig.siteUrl).toString();
  // Английский адрес страницы с русским пользовательским текстом — дубль.
  const noindex = Boolean(meta.noindex) || (urlLocale === "en" && !bilingual);
  const canonical = absolute(localizedPath(path, bilingual ? getLocale() : "ru"));
  const image =
    meta.image?.trim() || new URL("/favicon.png", appConfig.siteUrl).toString();
  const robots = noindex ? "noindex, nofollow" : "index, follow";
  const type = meta.type ?? "website";
  // Закрытой странице разметка не нужна: не даём поисковику данные, которые он не покажет.
  const jsonLd = noindex ? undefined : meta.jsonLd;
  const alternates: HreflangLink[] =
    !noindex && bilingual
      ? [
          { hreflang: "ru", href: absolute(path) },
          { hreflang: "en", href: absolute(localizedPath(path, "en")) },
          { hreflang: "x-default", href: absolute(path) },
        ]
      : [];

  return { title, description, canonical, image, robots, type, jsonLd, alternates };
}

export function applyPageMeta(meta: PageMeta): void {
  const { title, description, canonical, image, robots, type, jsonLd, alternates } =
    resolvePageMeta(meta, splitLocalePath(window.location.pathname).locale);
  document.title = title;
  upsertMeta("name", "description", description);
  upsertMeta("name", "robots", robots);
  upsertMeta("property", "og:type", type);
  upsertMeta("property", "og:site_name", SITE_NAME);
  upsertMeta("property", "og:title", title);
  upsertMeta("property", "og:description", description);
  upsertMeta("property", "og:url", canonical);
  upsertMeta("property", "og:image", image);
  upsertMeta("name", "twitter:card", "summary");
  upsertMeta("name", "twitter:title", title);
  upsertMeta("name", "twitter:description", description);
  upsertMeta("name", "twitter:image", image);
  upsertLink("canonical", canonical);
  syncAlternates(alternates);
  syncJsonLd(jsonLd);
}

/** Набор hreflang меняется вместе со страницей: старые ссылки удаляем целиком. */
function syncAlternates(alternates: HreflangLink[]): void {
  for (const el of document.head.querySelectorAll('link[rel="alternate"][hreflang]'))
    el.remove();
  for (const { hreflang, href } of alternates) {
    const el = document.createElement("link");
    el.rel = "alternate";
    el.hreflang = hreflang;
    el.href = href;
    document.head.appendChild(el);
  }
}

/** textContent не разбирается как HTML, поэтому строки API не могут закрыть тег. */
function syncJsonLd(jsonLd: Record<string, unknown> | undefined): void {
  let el = document.getElementById(JSON_LD_ID);
  if (!jsonLd) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("script");
    el.id = JSON_LD_ID;
    el.setAttribute("type", "application/ld+json");
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(jsonLd);
}

/** Мета по pathname для публичных и служебных экранов. */
export function metaForPath(pathname: string): PageMeta {
  if (pathname === "/") {
    return { path: "/", title: undefined, description: defaultDescription() };
  }
  if (pathname === "/search") {
    return {
      path: "/search",
      title: tr("Поиск", "Search"),
      noindex: true,
      description: tr(
        "Поиск аниме, манги, фильмов и обзоров в Review Hub.",
        "Search anime, manga, movies and reviews on Review Hub.",
      ),
    };
  }
  if (pathname.startsWith("/profiles/")) {
    return {
      path: pathname,
      title: tr("Профиль", "Profile"),
      description: tr(
        "Публичный профиль автора обзоров в Review Hub.",
        "Public profile of a reviewer on Review Hub.",
      ),
    };
  }
  if (pathname === "/lists") {
    return {
      path: "/lists",
      title: tr("Топы и шаблоны", "Tops and templates"),
      description: tr(
        "Тир-листы, топы и подборки по аниме, фильмам, играм и другим темам.",
        "Tier lists, tops and collections about anime, movies, games and more.",
      ),
    };
  }
  if (pathname === "/battles") {
    return {
      path: "/battles",
      title: tr("Битвы мнений", "Opinion battles"),
      description: tr(
        "Что лучше? Голосуйте в битвах аниме, фильмов, игр и других тем и создавайте свои.",
        "Which is better? Vote in battles about anime, movies, games and more, or start your own.",
      ),
    };
  }
  if (pathname === "/ultimate") {
    return {
      path: "/ultimate",
      title: tr("Подписка review-hub ultimate", "review-hub ultimate subscription"),
      description: tr(
        "Своя аватарка, фото в обзорах, рамки и значки, обзоры до 50 000 символов, большие битвы и тир-листы, свои произведения в каталоге.",
        "Your own avatar, photos in reviews, frames and badges, reviews up to 50,000 characters, bigger battles and tier lists, your titles in the catalog.",
      ),
    };
  }
  // Страницы типов и жанров уточняют мету сами; для них это запасной вариант.
  if (/^\/catalog(?:\/[^/]+){0,2}$/.test(pathname)) {
    return {
      path: pathname,
      title: tr("Каталог", "Catalog"),
      description: tr(
        "Каталог Review Hub: аниме, манга, фильмы, сериалы, книги и игры по типам и жанрам, с описаниями, оценками и отзывами.",
        "Review Hub catalog: anime, manga, movies, TV series, books and games by type and genre, with descriptions, ratings and reviews.",
      ),
    };
  }
  if (/^\/reviews\/[^/]+$/.test(pathname)) {
    return {
      path: pathname,
      title: tr("Обзор", "Review"),
      description: defaultDescription(),
    };
  }
  // Запасная мета публичных страниц (например, 503 при лимите API): без noindex,
  // иначе временный сбой выглядит для поисковика как закрытая страница.
  if (/^\/media-objects\/[^/]+\/[^/]+$/.test(pathname)) {
    return { path: pathname, title: tr("Произведение", "Title") };
  }
  if (/^\/list-results\/[^/]+$/.test(pathname)) {
    return { path: pathname, title: tr("Топ", "Top") };
  }
  if (/^\/list-templates\/[^/]+$/.test(pathname)) {
    return { path: pathname, title: tr("Шаблон", "Template") };
  }
  if (/^\/battles\/(?!new$)[^/]+$/.test(pathname)) {
    return { path: pathname, title: tr("Битва мнений", "Battle") };
  }

  // ЛК / черновики / настройки — не для индекса
  return {
    path: pathname,
    title: routeFallbackTitle(pathname),
    noindex: true,
  };
}

function routeFallbackTitle(pathname: string): string {
  if (/^\/list-templates\/[^/]+\/edit$/.test(pathname))
    return tr("Редактор шаблона", "Template editor");
  if (/^\/list-results\/[^/]+\/edit$/.test(pathname))
    return tr("Редактор топа", "Top editor");
  if (pathname === "/battles/new") return tr("Новая битва", "New battle");
  if (pathname === "/create" || pathname.endsWith("/edit"))
    return tr("Редактор обзора", "Review editor");
  if (pathname === "/notifications") return tr("Уведомления", "Notifications");
  if (pathname === "/settings") return tr("Настройки", "Settings");
  if (pathname === "/achievements") return tr("Достижения", "Achievements");
  if (pathname === "/profile") return tr("Мой профиль", "My profile");
  return SITE_NAME;
}

export function truncateMeta(text: string, max = 160): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max - 1).trimEnd()}…`;
}
