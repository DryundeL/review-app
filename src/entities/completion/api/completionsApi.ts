import { apiClient, ApiError } from "@/shared/api";
import { tr } from "@/shared/i18n";
import { isMediaType, type MediaType } from "@/shared/types";
import type {
  CompletionList,
  CompletionState,
  ListCompletionsParams,
} from "../model/types";
import { parseCompletionListText, parseCompletionStateText } from "./parseCompletions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_OFFSET = 10_000;

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", tr("Не найдено.", "Not found."));
}

function completionPath(type: string, id: string): string {
  if (!isMediaType(type) || !UUID.test(id)) throw notFound();
  return `/v1/media-objects/${type}/${id}/completion`;
}

function clampLimit(limit?: number): number {
  if (typeof limit !== "number" || !Number.isFinite(limit)) return PAGE_LIMIT;
  return Math.min(Math.max(Math.floor(limit), 1), MAX_LIMIT);
}

function clampOffset(offset?: number): number {
  if (typeof offset !== "number" || !Number.isFinite(offset)) return 0;
  return Math.min(Math.max(Math.floor(offset), 0), MAX_OFFSET);
}

export function fetchCompletion(
  type: MediaType,
  id: string,
  signal?: AbortSignal,
): Promise<CompletionState> {
  return apiClient(completionPath(type, id), {
    signal,
    parse: parseCompletionStateText,
  });
}

/** Идемпотентно: повторная отметка сохраняет исходную дату. */
export function markCompleted(type: MediaType, id: string): Promise<CompletionState> {
  return apiClient(completionPath(type, id), {
    method: "PUT",
    parse: parseCompletionStateText,
  });
}

/** Отсутствующая отметка — не ошибка, сервер отвечает 204. */
export async function unmarkCompleted(type: MediaType, id: string): Promise<void> {
  await apiClient(completionPath(type, id), { method: "DELETE" });
}

/** `owner: "me"` читает свой профиль приватным эндпоинтом с Bearer. */
export function listCompletions(
  owner: "me" | { userId: string },
  params: ListCompletionsParams = {},
  signal?: AbortSignal,
): Promise<CompletionList> {
  let path = "/v1/profile/completions";
  if (owner !== "me") {
    if (!UUID.test(owner.userId)) throw notFound();
    path = `/v1/profiles/${owner.userId}/completions`;
  }
  const type = params.type && isMediaType(params.type) ? params.type : undefined;
  return apiClient(path, {
    query: {
      ...(type ? { type } : {}),
      limit: clampLimit(params.limit),
      offset: clampOffset(params.offset),
    },
    signal,
    parse: parseCompletionListText,
  });
}
