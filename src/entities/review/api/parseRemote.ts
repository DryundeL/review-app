import { cosmeticImageUrls } from "../../../shared/lib/cosmeticImageUrls.ts";
import { z } from "zod";
import { unexpectedResponseError } from "../../../shared/api/errors.ts";
import { displayImageUrl } from "../../../shared/lib/imageUrl.ts";
import { battlePollSchema, toBattlePoll } from "../../battle/api/parseBattles.ts";
import { safeHttpsUrl } from "../../../shared/lib/safeHttpsUrl.ts";
import { isMediaType, type MediaType } from "../../../shared/types/media.ts";
import {
  parseCatalogDetails,
  parseCountries,
  parseGenres,
} from "./parseCatalogDetails.ts";
import type {
  MediaObjectSummary,
  CatalogMediaObject,
  FeedItem,
  FeedPage,
  MediaRatingSummary,
  RemoteReview,
  ReviewEditorData,
  RemoteReviewAuthor,
  RemoteReviewList,
} from "../model/remote.ts";

const uuid = z.string().uuid();

const mediaTypeSchema = z.custom<MediaType>((value) => isMediaType(value));

const mediaObjectSchema = z.object({
  id: uuid,
  title: z.string().min(1).max(256),
  type: mediaTypeSchema,
  originalTitle: z.string().min(1).max(256).optional().nullable(),
  releaseYear: z.number().int().min(1800).max(2200).optional().nullable(),
  posterUrl: z.string().optional().nullable(),
});

const authorSchema = z.object({
  id: uuid,
  username: z
    .string()
    .nullish()
    .transform((value) => value ?? ""),
  isFollowing: z
    .boolean()
    .nullish()
    .transform((value) => value ?? false),
  photoUrl: z.string().optional().nullable(),
  background: z.string().nullish(),
  avatarFrame: z.string().nullish(),
  backdrop: z.string().nullish(),
  nameplate: z.string().nullish(),
  badge: z.string().nullish(),
});

/**
 * Detail / create / update: author обязателен.
 * status с detail убран на бэке — если нет, считаем published.
 */
const reviewSummarySchema = z.object({
  id: uuid,
  authorId: uuid,
  author: authorSchema,
  mediaObject: mediaObjectSchema,
  title: z.string().refine((value) => Array.from(value).length <= 256),
  rating: z.number().int().min(1).max(10),
  status: z.enum(["draft", "published"]).optional().default("published"),
  hasSpoilers: z.boolean(),
  likesCount: z.number().int().nonnegative(),
  dislikesCount: z.number().int().nonnegative(),
  viewsCount: z.number().int().nonnegative(),
  commentsCount: z.number().nullish(),
  isFollowing: z.boolean().nullish(),
  viewerIsLike: z.boolean().nullish(),
});

/**
 * Лента/списки: status нужен для черновиков в профиле;
 * в feed может отсутствовать (тогда published).
 * isFollowing — на item или на author.
 */
const reviewListItemSchema = z.object({
  id: uuid,
  authorId: uuid,
  author: authorSchema.optional(),
  mediaObject: mediaObjectSchema,
  title: z.string().refine((value) => Array.from(value).length <= 256),
  rating: z.number().int().min(1).max(10).nullable(),
  status: z.enum(["draft", "published"]).optional().default("published"),
  hasUnpublishedChanges: z.boolean().optional().default(false),
  hasSpoilers: z.boolean().optional().default(false),
  likesCount: z.number().nonnegative().optional().default(0),
  dislikesCount: z.number().nonnegative().optional().default(0),
  viewsCount: z.number().nonnegative().optional().default(0),
  commentsCount: z.number().nullish(),
  isFollowing: z.boolean().nullish(),
  viewerIsLike: z.boolean().nullish(),
});

const reviewDetailSchema = reviewSummarySchema.extend({
  body: z.string(),
});

const listSchema = z.object({
  items: z.array(reviewListItemSchema),
  nextCursor: z.string().nullable().optional(),
});

const mediaInfoSchema = z
  .object({
    genre: z.string().max(100).optional(),
    releaseYear: z.number().int().min(1800).max(2100).optional(),
    releaseStatus: z.enum(["announced", "ongoing", "completed", "hiatus"]),
  })
  // Детали (описание, люди, ссылки…) разбирает parseCatalogDetails поштучно.
  .passthrough();

const catalogMediaSchema = z
  .object({
    id: uuid,
    title: z.string().min(1).max(256),
    type: mediaTypeSchema.optional(),
    primaryType: mediaTypeSchema.optional(),
    info: mediaInfoSchema,
    genres: z.unknown().optional(),
    countries: z.unknown().optional(),
    originalTitle: z.string().min(1).max(256).optional().nullable(),
    releaseYear: z.number().int().min(1800).max(2200).optional().nullable(),
    posterUrl: z.string().optional().nullable(),
    averageRating: z.number().nullish(),
    ratingsCount: z.number().nullish(),
  })
  .passthrough();

const mediaListSchema = z.union([
  z.object({ items: z.array(catalogMediaSchema) }),
  z.array(catalogMediaSchema),
]);

function optionalCatalogFields(raw: {
  originalTitle?: string | null;
  releaseYear?: number | null;
  posterUrl?: string | null;
}): Pick<MediaObjectSummary, "originalTitle" | "releaseYear" | "posterUrl"> {
  const fields: Pick<MediaObjectSummary, "originalTitle" | "releaseYear" | "posterUrl"> =
    {};
  const originalTitle = raw.originalTitle?.trim();
  if (originalTitle) fields.originalTitle = originalTitle;
  if (typeof raw.releaseYear === "number") fields.releaseYear = raw.releaseYear;
  const posterUrl = safeHttpsUrl(raw.posterUrl ?? undefined);
  if (posterUrl) fields.posterUrl = posterUrl;
  return fields;
}

function toMediaSummary(raw: z.infer<typeof mediaObjectSchema>): MediaObjectSummary {
  return {
    id: raw.id,
    title: raw.title,
    type: raw.type,
    ...optionalCatalogFields(raw),
  };
}

/**
 * Новые необязательные счётчики не должны ронять ответ целиком:
 * некорректное значение просто скрывает счётчик.
 */
function isCount(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Сводка оценок есть, только если бэкенд прислал корректный ratingsCount.
 * Среднее вне 1–10 или без оценок не показываем — тогда null.
 */
function toRatingSummary(
  raw: z.infer<typeof catalogMediaSchema>,
): MediaRatingSummary | undefined {
  if (!isCount(raw.ratingsCount)) return undefined;
  const count = Math.floor(raw.ratingsCount);
  const value = raw.averageRating;
  const average =
    count > 0 && typeof value === "number" && value >= 1 && value <= 10
      ? Math.round(value * 10) / 10
      : null;
  return { average, count };
}

function toCatalogMediaSummary(
  raw: z.infer<typeof catalogMediaSchema>,
): CatalogMediaObject | null {
  const type = raw.type ?? raw.primaryType;
  if (!type) return null;
  const rating = toRatingSummary(raw);
  const { genre, releaseYear, releaseStatus } = raw.info;
  return {
    id: raw.id,
    title: raw.title,
    type,
    genres: parseGenres(raw.genres, genre),
    countries: parseCountries(raw.countries),
    info: {
      ...parseCatalogDetails(raw.info),
      ...(genre ? { genre } : {}),
      ...(releaseYear !== undefined ? { releaseYear } : {}),
      releaseStatus,
    },
    ...optionalCatalogFields({ ...raw, releaseYear: raw.info.releaseYear }),
    ...(rating ? { rating } : {}),
  };
}

function mapAuthor(
  author: z.infer<typeof authorSchema>,
  itemIsFollowing?: boolean | null,
): RemoteReviewAuthor {
  const photoUrl = displayImageUrl(author.photoUrl ?? undefined);
  return {
    id: author.id,
    username: author.username,
    isFollowing: itemIsFollowing ?? author.isFollowing,
    ...cosmeticImageUrls(author),
    ...(photoUrl ? { photoUrl } : {}),
  };
}

function mapSummary(
  item: z.infer<typeof reviewSummarySchema> | z.infer<typeof reviewListItemSchema>,
) {
  const author = item.author ? mapAuthor(item.author, item.isFollowing) : undefined;

  return {
    id: item.id,
    authorId: item.authorId,
    ...(author ? { author } : {}),
    mediaObject: toMediaSummary(item.mediaObject),
    title: item.title,
    rating: item.rating === null ? null : Math.round(item.rating),
    hasUnpublishedChanges:
      "hasUnpublishedChanges" in item ? item.hasUnpublishedChanges : false,
    status: item.status,
    hasSpoilers: item.hasSpoilers,
    likesCount: item.likesCount,
    dislikesCount: item.dislikesCount,
    viewsCount: item.viewsCount,
    ...(isCount(item.commentsCount)
      ? { commentsCount: Math.floor(item.commentsCount) }
      : {}),
    ...(author
      ? { isFollowing: author.isFollowing }
      : item.isFollowing != null
        ? { isFollowing: item.isFollowing }
        : {}),
    ...(typeof item.viewerIsLike === "boolean"
      ? { viewerIsLike: item.viewerIsLike }
      : {}),
  };
}

export function parseRemoteReview(payload: unknown): RemoteReview {
  const parsed = reviewDetailSchema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  const summary = mapSummary(parsed.data);
  if (!summary.author) throw unexpectedResponseError();
  return {
    ...summary,
    author: summary.author,
    body: parsed.data.body,
  };
}

export function parseRemoteReviewText(text: string): RemoteReview {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  return parseRemoteReview(payload);
}

export function parseRemoteReviewListText(text: string): RemoteReviewList {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  const parsed = listSchema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  return {
    items: parsed.data.items.map(mapSummary),
    nextCursor: parsed.data.nextCursor ?? null,
  };
}

/** Топ в ленте: автор обязателен, у результата нет mediaObject и rating. */
const feedListItemSchema = z.object({
  kind: z.literal("list"),
  id: uuid,
  authorId: uuid,
  author: authorSchema,
  title: z.string().refine((value) => Array.from(value).length <= 256),
  isFollowing: z.boolean().nullish(),
  likesCount: z.number().int().nonnegative().optional().default(0),
  dislikesCount: z.number().int().nonnegative().optional().default(0),
  viewsCount: z.number().int().nonnegative().optional().default(0),
  commentsCount: z.number().nullish(),
  viewerIsLike: z.boolean().nullish(),
  list: z.object({
    typeCode: z.string().min(1),
    format: z.enum(["tiers", "ranked", "collection"]),
    coverUrl: z.unknown().optional(),
    templateTitle: z.string().optional().default(""),
  }),
});

/** Битва в ленте: вопрос лежит в title, варианты и голоса — в battle. */
const feedBattleItemSchema = z.object({
  kind: z.literal("battle"),
  id: uuid,
  authorId: uuid,
  author: authorSchema,
  title: z.string().min(1),
  battle: battlePollSchema,
});

const feedPageSchema = z.object({
  items: z.array(z.unknown()),
  nextCursor: z.string().nullable().optional(),
});

/**
 * Элемент ленты по kind. Без kind — обзор (старый бэкенд).
 * Неизвестный kind пропускаем: новые виды карточек не должны ломать ленту.
 * Битый элемент известного вида — ошибка ответа, как и раньше.
 */
function parseFeedItem(raw: unknown): FeedItem | null {
  const kind =
    typeof raw === "object" && raw !== null && "kind" in raw
      ? (raw as { kind: unknown }).kind
      : "review";
  if (kind === "review") {
    const parsed = reviewListItemSchema.safeParse(raw);
    if (!parsed.success) throw unexpectedResponseError();
    return { kind: "review", review: mapSummary(parsed.data) };
  }
  if (kind === "list") {
    const parsed = feedListItemSchema.safeParse(raw);
    if (!parsed.success) throw unexpectedResponseError();
    const item = parsed.data;
    const coverUrl = displayImageUrl(item.list.coverUrl);
    return {
      kind: "list",
      list: {
        id: item.id,
        authorId: item.authorId,
        author: mapAuthor(item.author, item.isFollowing),
        title: item.title,
        typeCode: item.list.typeCode,
        format: item.list.format,
        ...(coverUrl ? { coverUrl } : {}),
        templateTitle: item.list.templateTitle,
        likesCount: item.likesCount,
        dislikesCount: item.dislikesCount,
        viewsCount: item.viewsCount,
        ...(isCount(item.commentsCount)
          ? { commentsCount: Math.floor(item.commentsCount) }
          : {}),
        ...(typeof item.viewerIsLike === "boolean"
          ? { viewerIsLike: item.viewerIsLike }
          : {}),
      },
    };
  }
  if (kind === "battle") {
    const parsed = feedBattleItemSchema.safeParse(raw);
    if (!parsed.success) throw unexpectedResponseError();
    const item = parsed.data;
    return {
      kind: "battle",
      battle: {
        id: item.id,
        authorId: item.authorId,
        author: mapAuthor(item.author),
        question: item.title,
        ...toBattlePoll(item.battle),
      },
    };
  }
  return null;
}

export function parseFeedText(text: string): FeedPage {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  const parsed = feedPageSchema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  const items: FeedItem[] = [];
  for (const raw of parsed.data.items) {
    const item = parseFeedItem(raw);
    if (item) items.push(item);
  }
  return { items, nextCursor: parsed.data.nextCursor ?? null };
}

/** Null when the value is not a title. */
export function parseMediaObject(payload: unknown): CatalogMediaObject | null {
  const parsed = catalogMediaSchema.safeParse(payload);
  return parsed.success ? toCatalogMediaSummary(parsed.data) : null;
}

export function parseMediaObjectText(text: string): CatalogMediaObject {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  const media = parseMediaObject(payload);
  if (!media) throw unexpectedResponseError();
  return media;
}

export function parseMediaObjectsText(text: string): CatalogMediaObject[] {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  const parsed = mediaListSchema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  const items = Array.isArray(parsed.data) ? parsed.data : parsed.data.items;
  return items
    .map(toCatalogMediaSummary)
    .filter((item): item is CatalogMediaObject => item !== null);
}

export function parseTopReviewsText(text: string): RemoteReviewList {
  const list = parseRemoteReviewListText(text);
  if (list.items.length > 5 || list.items.some((item) => item.status !== "published")) {
    throw unexpectedResponseError();
  }
  return { items: list.items };
}

const editorSchema = z.object({
  id: uuid,
  mediaObject: mediaObjectSchema,
  status: z.enum(["draft", "published"]),
  title: z.string().refine((value) => Array.from(value).length <= 256),
  rating: z.number().int().min(1).max(10).nullable(),
  body: z.string(),
  revision: z.number().int().nonnegative(),
  hasUnpublishedChanges: z.boolean(),
  publishedAt: z.string().optional(),
});

export function parseReviewEditorText(text: string): ReviewEditorData {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw unexpectedResponseError();
  }
  const parsed = editorSchema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  return { ...parsed.data, mediaObject: toMediaSummary(parsed.data.mediaObject) };
}
