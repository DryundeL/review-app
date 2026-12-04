import { DEFAULT_LOCALE, type Locale } from "./locale.ts";
import { ruPlural } from "../lib/ruPlural.ts";

export type { Locale } from "./locale.ts";
export {
  DEFAULT_LOCALE,
  isLocale,
  localeFromAcceptLanguage,
  localeFromLanguageCode,
} from "./locale.ts";

/**
 * Локаль фиксируется один раз на загрузку страницы: в браузере её задаёт
 * main.tsx до первого рендера, на SSR — точка входа через AsyncLocalStorage
 * (запросы разных посетителей идут параллельно). Без провайдера — русский.
 *
 * Строки нельзя переводить на уровне модуля: на сервере модуль общий для всех
 * запросов, поэтому tr() вызывается только во время рендера или обработки.
 */
let provider: (() => Locale) | null = null;

export function setLocaleProvider(next: () => Locale): void {
  provider = next;
}

export function getLocale(): Locale {
  return provider?.() ?? DEFAULT_LOCALE;
}

/** Строка интерфейса на текущем языке. */
export function tr(ru: string, en: string): string {
  return getLocale() === "en" ? en : ru;
}

/** Склонение по числу: русские формы one/few/many, английские one/other. */
export function plural(
  count: number,
  ru: readonly [one: string, few: string, many: string],
  en: readonly [one: string, other: string],
): string {
  if (getLocale() === "en") return Math.abs(count) === 1 ? en[0] : en[1];
  return ruPlural(count, ...ru);
}

/** BCP 47-тег для Intl / toLocaleString. */
export function intlLocale(): string {
  return getLocale() === "en" ? "en-US" : "ru-RU";
}
