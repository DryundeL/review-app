import { apiClient, ApiError } from "@/shared/api";
import { tr } from "@/shared/i18n";
import type { MediaObjectRef } from "@/shared/lib/mediaObject";
import { isMediaType } from "@/shared/types";
import {
  isLibraryStatus,
  type LibraryChange,
  type LibraryEntry,
  type LibraryPage,
  type ListLibraryParams,
} from "../model/types";
import {
  parseEntryText,
  parseLibraryPageText,
  parseSavedEntryText,
} from "./parseLibrary";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_OFFSET = 10_000;

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", tr("Не найдено.", "Not found."));
}

function entryPath({ type, id }: MediaObjectRef): string {
  if (!isMediaType(type) || !UUID.test(id)) throw notFound();
  return `/v1/media-objects/${type}/${id}/library-entry`;
}

function clamp(value: number | undefined, min: number, max: number, fallback: number) {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(Math.max(Math.floor(value), min), max);
}

export async function fetchLibraryEntry(
  media: MediaObjectRef,
  signal?: AbortSignal,
): Promise<LibraryEntry | null> {
  return apiClient(entryPath(media), { signal, parse: parseEntryText });
}

/** Создаёт запись, если её нет. Значения итоговые, поэтому повтор безопасен. */
export async function updateLibraryEntry(
  media: MediaObjectRef,
  change: LibraryChange,
): Promise<LibraryEntry> {
  return apiClient(entryPath(media), {
    method: "PATCH",
    body: change,
    parse: parseSavedEntryText,
  });
}

/** Безвозвратно, вместе с историей. Отсутствующая запись — не ошибка. */
export async function deleteLibraryEntry(media: MediaObjectRef): Promise<void> {
  await apiClient(entryPath(media), { method: "DELETE" });
}

/** `owner: "me"` читает свою библиотеку приватным эндпоинтом с Bearer. */
export async function listLibrary(
  owner: "me" | { userId: string },
  params: ListLibraryParams = {},
  signal?: AbortSignal,
): Promise<LibraryPage> {
  let path = "/v1/profile/library";
  if (owner !== "me") {
    if (!UUID.test(owner.userId)) throw notFound();
    path = `/v1/profiles/${owner.userId}/library`;
  }
  return apiClient(path, {
    query: {
      ...(isLibraryStatus(params.status) ? { status: params.status } : {}),
      ...(isMediaType(params.type) ? { type: params.type } : {}),
      limit: clamp(params.limit, 1, MAX_LIMIT, PAGE_LIMIT),
      offset: clamp(params.offset, 0, MAX_OFFSET, 0),
    },
    signal,
    parse: parseLibraryPageText,
  });
}
