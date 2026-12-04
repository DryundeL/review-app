export type Locale = "ru" | "en";

export const DEFAULT_LOCALE: Locale = "ru";

function primarySubtag(tag: string): string {
  return tag.trim().toLowerCase().split(/[-_]/)[0] ?? "";
}

export function isLocale(value: unknown): value is Locale {
  return value === "ru" || value === "en";
}

/**
 * Язык настроек аккаунта / Telegram language_code → локаль интерфейса.
 * Правило совпадает с review-api: префикс ru — русский, иначе английский,
 * иначе интерфейс и системные тексты API разошлись бы по языку.
 */
export function localeFromLanguageCode(code: unknown): Locale | null {
  if (typeof code !== "string" || code.length === 0 || code.length > 35) return null;
  const language = primarySubtag(code);
  if (!/^[a-z]{2,3}$/.test(language)) return null;
  return language === "ru" ? "ru" : "en";
}

/**
 * Accept-Language → первая поддерживаемая локаль по убыванию q.
 * Пустой или неподходящий заголовок (поисковые боты) — локаль по умолчанию.
 */
export function localeFromAcceptLanguage(header: unknown): Locale {
  if (typeof header !== "string" || header.length === 0 || header.length > 512)
    return DEFAULT_LOCALE;
  const ranges = header
    .split(",")
    .slice(0, 20)
    .map((part, index) => {
      const [tag = "", ...params] = part.split(";");
      const q = params
        .map((param) => param.trim().match(/^q=([01](?:\.\d{0,3})?)$/i)?.[1])
        .find((value) => value !== undefined);
      return { language: primarySubtag(tag), q: q === undefined ? 1 : Number(q), index };
    })
    .filter((range) => range.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const { language } of ranges) if (isLocale(language)) return language;
  return DEFAULT_LOCALE;
}
