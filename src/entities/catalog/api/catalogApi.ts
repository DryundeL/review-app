import { apiClient, ApiError } from "@/shared/api";
import { tr } from "@/shared/i18n";
import { GENRE_SLUG } from "@/shared/lib/catalogPath";
import { isMediaType } from "@/shared/types";
import type { CatalogGenre, CatalogPage, CatalogSection } from "../model/types";
import {
  parseCatalogGenresText,
  parseCatalogIndexText,
  parseCatalogPageText,
} from "./parseCatalog";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", tr("Не найдено.", "Not found."));
}

export function fetchCatalogIndex(signal?: AbortSignal): Promise<CatalogSection[]> {
  return apiClient("/v1/catalog", { auth: false, signal, parse: parseCatalogIndexText });
}

/** Жанры типа, у которых есть страница: только на них можно ставить ссылки. */
export async function fetchCatalogGenres(
  type: string,
  signal?: AbortSignal,
): Promise<CatalogGenre[]> {
  if (!isMediaType(type)) throw notFound();
  return apiClient(`/v1/catalog/${type}/genres`, {
    auth: false,
    signal,
    parse: parseCatalogGenresText,
  });
}

/** Параметры приходят из адреса: недопустимые — это 404 без запроса к API. */
export async function fetchCatalogPage(
  { type, slug, page }: { type: string; slug?: string; page: number | null },
  signal?: AbortSignal,
): Promise<CatalogPage> {
  if (!isMediaType(type) || page === null || (slug && !GENRE_SLUG.test(slug)))
    throw notFound();
  return apiClient(`/v1/catalog/${type}`, {
    auth: false,
    query: { genre: slug, page: page > 1 ? page : undefined },
    signal,
    parse: parseCatalogPageText,
  });
}
