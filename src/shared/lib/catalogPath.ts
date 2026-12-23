// Относительный импорт с `.ts`: файл тестируется `node --test` без алиасов.
import type { MediaType } from "../types/media.ts";

/** Slug жанра из API; им же ограничиваем то, что пришло в адресе. */
export const GENRE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Адрес страницы каталога. У первой страницы нет `?page`, иначе у неё два адреса. */
export function catalogPath(type?: MediaType, slug?: string, page = 1): string {
  const path = ["/catalog", type, slug].filter(Boolean).join("/");
  return page > 1 ? `${path}?page=${page}` : path;
}

/** Номер из `?page`; null — такой страницы не бывает (404). */
export function parseCatalogPage(raw: string | null): number | null {
  if (raw === null) return 1;
  return /^[1-9]\d{0,3}$/.test(raw) ? Number(raw) : null;
}

/** Номера для пагинации: края, по соседней с каждой стороны и пропуски между ними. */
export function paginationItems(
  page: number,
  pages: number,
): (number | "gap-start" | "gap-end")[] {
  const from = Math.max(2, page - 1);
  const to = Math.min(pages - 1, page + 1);
  const items: (number | "gap-start" | "gap-end")[] = [1];
  if (from > 2) items.push("gap-start");
  for (let n = from; n <= to; n++) items.push(n);
  if (to < pages - 1) items.push("gap-end");
  if (pages > 1) items.push(pages);
  return items;
}
