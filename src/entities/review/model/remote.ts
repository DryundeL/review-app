import type { BattleSummary } from "@/entities/battle";
import type { MediaType } from "@/shared/types";

export type ReviewStatus = "draft" | "published";

export type MediaObjectSummary = {
  id: string;
  title: string;
  type: MediaType;
  /** Оригинальное название; может отсутствовать. */
  originalTitle?: string;
  /** Год релиза; omitempty на бэке — поля может не быть. */
  releaseYear?: number;
  posterUrl?: string;
};

export type MediaRatingSummary = {
  /** Среднее по опубликованным обзорам с оценкой, 1–10; null — оценок нет. */
  average: number | null;
  count: number;
};

/** Внешняя страница произведения; url — только https. */
export type MediaLink = { kind: string; url: string };

/** Списки людей и компаний. */
export type MediaPeopleField =
  | "authors"
  | "artists"
  | "illustrators"
  | "translators"
  | "publishers"
  | "creators"
  | "directors"
  | "writers"
  | "cast"
  | "studios"
  | "networks"
  | "developers";

/** Целые неотрицательные числа; episodeDuration и runtime — в минутах. */
export type MediaCountField =
  | "volumes"
  | "chapters"
  | "pages"
  | "seasons"
  | "episodes"
  | "episodeDuration"
  | "runtime"
  | "seriesNumber";

/**
 * Детали из info. Все поля необязательные: набор зависит от типа произведения.
 * Коды (platforms, demographic и т.п.) могут расширяться — неизвестный показываем как есть.
 */
export type CatalogMediaDetails = Partial<Record<MediaPeopleField, string[]>> &
  Partial<Record<MediaCountField, number>> & {
    /** YYYY-MM-DD */
    releaseDate?: string;
    /** YYYY-MM-DD */
    endDate?: string;
    description?: string;
    alternativeTitles?: string[];
    ageRating?: string;
    links?: MediaLink[];
    demographic?: string;
    format?: string;
    source?: string;
    /** ISO 639-1 */
    language?: string;
    isbn13?: string;
    seriesName?: string;
    platforms?: string[];
    gameModes?: string[];
    earlyAccess?: true;
  };

export type CatalogMediaObject = MediaObjectSummary & {
  /** Всегда массив; для старого ответа без genres — из info.genre. */
  genres: string[];
  /** ISO 3166-1 alpha-2 в верхнем регистре. */
  countries: string[];
  info: CatalogMediaDetails & {
    /** Устаревшее: первый жанр. Читайте genres. */
    genre?: string;
    releaseYear?: number;
    releaseStatus: "announced" | "ongoing" | "completed" | "hiatus";
  };
  /** Только в GET /media-objects/:type/:id; нет поля — бэкенд ещё не отдаёт. */
  rating?: MediaRatingSummary;
};

/** A title read from its source by a link; it is not in the catalog yet, so it has no id. */
export type TitleCandidate = Omit<MediaObjectSummary, "id"> & {
  countries: string[];
  source: MediaLink;
};

/** Exactly one of `existing` and `candidate` is set. */
export type TitleLookup = {
  existing: CatalogMediaObject | null;
  candidate: TitleCandidate | null;
  similar: CatalogMediaObject[];
};

export type RemoteReviewAuthor = {
  id: string;
  username: string;
  /** Подписан ли текущий viewer на автора (feed, detail, create/update). */
  isFollowing: boolean;
  /** HTTPS-аватар; omitempty — поля может не быть. */
  photoUrl?: string;
  background?: string;
  avatarFrame?: string;
  backdrop?: string;
  nameplate?: string;
  badge?: string;
};

/** Элемент списка: без body, с флагом спойлеров и вложенным mediaObject. */
export type RemoteReviewSummary = {
  id: string;
  authorId: string;
  /** Лента и списки профиля обычно отдают; без auth isFollowing = false. */
  author?: RemoteReviewAuthor;
  mediaObject: MediaObjectSummary;
  title: string;
  rating: number | null;
  /** В detail может отсутствовать на бэке — парсер подставляет published. В списках профиля различает draft. */
  status: ReviewStatus;
  hasUnpublishedChanges?: boolean;
  hasSpoilers: boolean;
  likesCount: number;
  dislikesCount: number;
  viewsCount: number;
  /** Число комментариев (с ответами); нет поля — бэкенд ещё не отдаёт, счётчик скрыт. */
  commentsCount?: number;
  /** Алиас author.isFollowing, если бэкенд кладёт флаг на item. */
  isFollowing?: boolean;
  /**
   * Голос текущего viewer'а: true = like, false = dislike.
   * Если поля нет — UI опирается на локальный кэш после PUT /vote.
   */
  viewerIsLike?: boolean;
};

/** Публичная опубликованная версия; рабочая версия имеет отдельный контракт. */
export type RemoteReview = Omit<RemoteReviewSummary, "author"> & {
  author: RemoteReviewAuthor;
  body: string;
};

export type RemoteReviewList = {
  items: RemoteReviewSummary[];
  nextCursor?: string | null;
};

export type FeedListFormat = "tiers" | "ranked" | "collection";

/** Результат топа в ленте (kind = "list"). */
export type FeedListSummary = {
  id: string;
  authorId: string;
  author: RemoteReviewAuthor;
  title: string;
  typeCode: string;
  format: FeedListFormat;
  coverUrl?: string;
  templateTitle: string;
  likesCount: number;
  dislikesCount: number;
  viewsCount: number;
  commentsCount?: number;
  viewerIsLike?: boolean;
};

/** Битва мнений в ленте (kind = "battle"); лайков, просмотров и комментариев у неё нет. */
export type FeedBattleSummary = BattleSummary & {
  authorId: string;
  author: RemoteReviewAuthor;
};

export type FeedItem =
  | { kind: "review"; review: RemoteReviewSummary }
  | { kind: "list"; list: FeedListSummary }
  | { kind: "battle"; battle: FeedBattleSummary };

export type FeedPage = {
  items: FeedItem[];
  nextCursor: string | null;
};

export type FeedSort = "new" | "views" | "likes";
export type FeedMode = "all" | "following";

export type ListFeedParams = {
  sort?: FeedSort;
  mode?: FeedMode;
  type?: string;
  cursor?: string;
  limit?: number;
};

/** GET /v1/media-objects — substring ILIKE по title и original_title. */
export type ListMediaObjectsParams = {
  q?: string;
  type?: MediaType;
  limit?: number;
};

export type ReviewEditorData = {
  id: string;
  mediaObject: MediaObjectSummary;
  status: ReviewStatus;
  title: string;
  rating: number | null;
  body: string;
  revision: number;
  hasUnpublishedChanges: boolean;
  publishedAt?: string;
};

export type UpdateReviewInput = {
  title: string;
  rating: number | null;
  body: string;
  revision: number;
};

export type CreateReviewInput = Omit<UpdateReviewInput, "revision"> & {
  mediaObjectType: MediaType;
  mediaObjectId: string;
};
