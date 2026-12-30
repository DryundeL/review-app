import type { Locale } from "./locale.ts";

/** Английская версия сайта живёт под этим префиксом; русская — без префикса. */
export const EN_PREFIX = "/en";

/** Язык из адреса и путь без префикса. locale null — адрес без языкового префикса. */
export function splitLocalePath(pathname: string): {
  locale: Locale | null;
  path: string;
} {
  if (pathname === EN_PREFIX || pathname === `${EN_PREFIX}/`)
    return { locale: "en", path: "/" };
  if (pathname.startsWith(`${EN_PREFIX}/`))
    return { locale: "en", path: pathname.slice(EN_PREFIX.length) };
  return { locale: null, path: pathname };
}

/** Путь страницы на нужном языке. */
export function localizedPath(path: string, locale: Locale): string {
  if (locale !== "en") return path;
  return path === "/" ? EN_PREFIX : `${EN_PREFIX}${path}`;
}

/**
 * Страницы, у которых английская версия несёт английский контент: интерфейс и
 * данные каталога. Обзоры, профили и топы пишут пользователи по-русски — их
 * английская версия была бы дублем и в индекс не идёт.
 */
export function isBilingualPath(path: string): boolean {
  // Каноничный адрес страницы каталога содержит ?page.
  const pathname = path.split("?", 1)[0]!;
  return (
    pathname === "/" ||
    pathname === "/lists" ||
    pathname === "/ultimate" ||
    /^\/catalog(?:\/[^/]+){0,2}$/.test(pathname) ||
    /^\/media-objects\/[^/]+\/[^/]+$/.test(pathname)
  );
}
