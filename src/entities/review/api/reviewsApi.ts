import { apiClient, ApiError, viewerRequestOptions } from "@/shared/api";
import type {
  CatalogMediaObject,
  CreateReviewInput,
  FeedPage,
  ListFeedParams,
  ListMediaObjectsParams,
  RemoteReview,
  ReviewEditorData,
  RemoteReviewList,
  TitleLookup,
  UpdateReviewInput,
} from "../model/remote";
import {
  parseFeedText,
  parseTopReviewsText,
  parseReviewEditorText,
  parseMediaObjectText,
  parseMediaObjectsText,
  parseRemoteReviewListText,
  parseRemoteReviewText,
} from "./parseRemote";
import { parseTitleLookupText } from "./parseTitleLookup";
import { tr } from "@/shared/i18n";
import { isMediaType, type MediaType } from "@/shared/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string): string {
  if (!UUID.test(value)) {
    throw new ApiError(404, "NOT_FOUND", tr("Не найдено.", "Not found."));
  }
  return value;
}

function assertMediaType(value: string): MediaType {
  if (!isMediaType(value)) {
    throw new ApiError(404, "NOT_FOUND", tr("Не найдено.", "Not found."));
  }
  return value;
}

function clampLimit(limit?: number): number {
  if (typeof limit !== "number" || !Number.isFinite(limit)) return 20;
  const rounded = Math.floor(limit);
  if (rounded < 1 || rounded > 50) return 20;
  return rounded;
}

export function getReviewDraft(
  mediaObjectType: string,
  mediaObjectId: string,
  signal?: AbortSignal,
): Promise<ReviewEditorData> {
  return apiClient("/v1/reviews/draft", {
    query: {
      mediaObjectType: assertMediaType(mediaObjectType),
      mediaObjectId: assertUuid(mediaObjectId),
    },
    signal,
    parse: parseReviewEditorText,
  });
}

export function createReview(
  input: CreateReviewInput,
  signal?: AbortSignal,
): Promise<ReviewEditorData> {
  return apiClient("/v1/reviews", {
    method: "POST",
    body: input,
    signal,
    parse: parseReviewEditorText,
  });
}

export function updateReview(
  id: string,
  input: UpdateReviewInput,
  signal?: AbortSignal,
): Promise<ReviewEditorData> {
  return apiClient(`/v1/reviews/${assertUuid(id)}/draft`, {
    method: "PUT",
    // Without this mark review-api takes the app for one that loses photos.
    body: { ...input, photosShown: true },
    signal,
    parse: parseReviewEditorText,
  });
}

export function publishReview(id: string, revision: number): Promise<ReviewEditorData> {
  return apiClient(`/v1/reviews/${assertUuid(id)}/publish`, {
    method: "POST",
    body: { revision },
    parse: parseReviewEditorText,
  });
}

export function getReview(id: string, signal?: AbortSignal): Promise<RemoteReview> {
  const reviewId = assertUuid(id);
  return apiClient(`/v1/reviews/${reviewId}`, {
    method: "GET",
    signal,
    parse: parseRemoteReviewText,
  });
}

export function deleteReview(id: string, signal?: AbortSignal): Promise<void> {
  const reviewId = assertUuid(id);
  return apiClient(`/v1/reviews/${reviewId}`, {
    method: "DELETE",
    signal,
  });
}

export function listMyReviews(
  limit?: number,
  signal?: AbortSignal,
): Promise<RemoteReviewList> {
  return apiClient("/v1/profile/reviews", {
    method: "GET",
    query: { limit: clampLimit(limit) },
    signal,
    parse: parseRemoteReviewListText,
  });
}

export function listUserReviews(
  userId: string,
  limit?: number,
  signal?: AbortSignal,
): Promise<RemoteReviewList> {
  const id = assertUuid(userId);
  return apiClient(`/v1/profiles/${id}/reviews`, {
    method: "GET",
    query: { limit: clampLimit(limit) },
    signal,
    parse: parseRemoteReviewListText,
  });
}

export function listFeed(
  params: ListFeedParams = {},
  signal?: AbortSignal,
): Promise<FeedPage> {
  const sort = params.sort ?? "new";
  const mode = params.mode ?? "all";
  return apiClient("/v1/feed", {
    method: "GET",
    query: {
      sort,
      mode,
      type: params.type,
      cursor: params.cursor,
      limit: clampLimit(params.limit),
    },
    signal,
    parse: parseFeedText,
  });
}

export function voteReview(
  id: string,
  isLike: boolean,
  signal?: AbortSignal,
): Promise<void> {
  const reviewId = assertUuid(id);
  return apiClient(`/v1/reviews/${reviewId}/vote`, {
    method: "PUT",
    body: { isLike },
    signal,
  });
}

/**
 * Просмотр обзора. С `visitorId` — гостевой: без токена, с `X-Visitor-Id`.
 * Фоновый запрос: на 429 не повторяется.
 */
export function viewReview(
  id: string,
  options: { visitorId?: string; signal?: AbortSignal } = {},
): Promise<void> {
  const reviewId = assertUuid(id);
  return apiClient(`/v1/reviews/${reviewId}/view`, {
    method: "PUT",
    ...viewerRequestOptions(options.visitorId),
    retryRateLimited: false,
    signal: options.signal,
  });
}

const MEDIA_QUERY_MAX = 80;

function sanitizeMediaQuery(q?: string): string | undefined {
  if (typeof q !== "string") return undefined;
  const trimmed = q.trim().slice(0, MEDIA_QUERY_MAX);
  return trimmed.length > 0 ? trimmed : undefined;
}

export function listMediaObjects(
  params: ListMediaObjectsParams = {},
  signal?: AbortSignal,
): Promise<CatalogMediaObject[]> {
  return apiClient("/v1/media-objects", {
    method: "GET",
    auth: false,
    query: {
      q: sanitizeMediaQuery(params.q),
      type: params.type,
      limit: clampLimit(params.limit),
    },
    signal,
    parse: parseMediaObjectsText,
  });
}

export function getMediaObject(
  type: string,
  id: string,
  signal?: AbortSignal,
): Promise<CatalogMediaObject> {
  return apiClient(`/v1/media-objects/${assertMediaType(type)}/${assertUuid(id)}`, {
    method: "GET",
    auth: false,
    signal,
    parse: parseMediaObjectText,
  });
}

/** Reads a title from its source by a link. A refusal by the limit is shown at once, not waited out. */
export function lookupTitle(url: string, signal?: AbortSignal): Promise<TitleLookup> {
  return apiClient("/v1/media-objects/lookup", {
    body: { url },
    signal,
    retryRateLimited: false,
    parse: parseTitleLookupText,
  });
}

/** Adds the title to the catalog; one that is already there is returned as it is. */
export function addTitle(url: string): Promise<CatalogMediaObject> {
  return apiClient("/v1/media-objects", {
    body: { url },
    retryRateLimited: false,
    parse: parseMediaObjectText,
  });
}

/** Размер и порядок топа определяет сервер; пагинация не применяется. */
export function getMediaTopReviews(
  type: string,
  id: string,
  signal?: AbortSignal,
): Promise<RemoteReviewList> {
  const path = `/v1/media-objects/${assertMediaType(type)}/${assertUuid(id)}/top-reviews`;
  return apiClient(path, {
    signal,
    parse: parseTopReviewsText,
  });
}
