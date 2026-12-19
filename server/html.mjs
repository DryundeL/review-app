export function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

/** JSON внутри script не должен закрывать тег или создавать HTML из данных API. */
export function serializeState(state) {
  return JSON.stringify(state).replace(
    /[<>&\u2028\u2029]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

const STARTUP_TITLE = {
  ru: "Готовим ваш Review Hub",
  en: "Getting your Review Hub ready",
};
const STARTUP_LABEL = { ru: "Загрузка приложения", en: "Loading the app" };

function documentLocale(locale) {
  return locale === "en" ? "en" : "ru";
}

export function renderHead(
  {
    title,
    description,
    canonical,
    image,
    robots,
    type = "website",
    jsonLd,
    alternates = [],
  },
  locale,
) {
  const meta = (attribute, name, content) =>
    `<meta ${attribute}="${name}" content="${escapeHtml(content)}">`;
  return [
    `<title>${escapeHtml(title)}</title>`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    ...alternates.map(
      ({ hreflang, href }) =>
        `<link rel="alternate" hreflang="${escapeHtml(hreflang)}" href="${escapeHtml(href)}">`,
    ),
    meta("name", "description", description),
    meta("name", "robots", robots),
    meta("property", "og:type", type === "article" ? "article" : "website"),
    meta("property", "og:site_name", "Review Hub"),
    meta("property", "og:locale", documentLocale(locale) === "en" ? "en_US" : "ru_RU"),
    meta("property", "og:title", title),
    meta("property", "og:description", description),
    meta("property", "og:url", canonical),
    meta("property", "og:image", image),
    meta("name", "twitter:card", "summary"),
    meta("name", "twitter:title", title),
    meta("name", "twitter:description", description),
    meta("name", "twitter:image", image),
    // serializeState экранирует < > &: строки API не закроют script.
    ...(jsonLd
      ? [
          `<script id="page-jsonld" type="application/ld+json">${serializeState(jsonLd)}</script>`,
        ]
      : []),
  ].join("\n");
}

export function renderDocument(template, result, values, locale) {
  const lang = documentLocale(locale);
  return template
    .replace('<html lang="ru">', () => `<html lang="${lang}">`)
    .replace("<!--ssr-startup-label-->", () => STARTUP_LABEL[lang])
    .replace("<!--ssr-startup-title-->", () => STARTUP_TITLE[lang])
    .replace("<!--ssr-head-->", () => renderHead(values, lang))
    .replace("<!--ssr-outlet-->", () => result.html)
    .replace("<!--ssr-state-->", () =>
      result.state
        ? `<script id="__REVIEW_SSR__" type="application/json">${serializeState(result.state)}</script>`
        : "",
    );
}
