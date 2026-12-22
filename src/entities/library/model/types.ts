import type { MediaType } from "../../../shared/types/media.ts";

export const LIBRARY_STATUSES = [
  "planned",
  "in_progress",
  "completed",
  "dropped",
] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];

export type ProgressUnit = "episodes" | "chapters" | "pages";

export const MAX_PROGRESS = 100_000;

export type LibraryEntry = {
  status: LibraryStatus;
  progress: number | null;
  /** Число из каталога; может устареть и оказаться меньше `progress`. */
  progressTotal: number | null;
  /** `null` — у фильмов и игр прогресса нет. */
  progressUnit: ProgressUnit | null;
  /** Быстрая оценка; в средний рейтинг не входит. */
  rating: number | null;
  reviewRating: number | null;
  reviewId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
};

/** Пропущенное поле не меняется, `null` очищает. */
export type LibraryChange = {
  status?: LibraryStatus;
  progress?: number | null;
  rating?: number | null;
};

export type LibraryItem = {
  mediaObject: {
    id: string;
    type: MediaType;
    title: string;
    originalTitle?: string;
    posterUrl?: string;
  };
  entry: LibraryEntry;
};

export type LibraryPage = {
  items: LibraryItem[];
  /** Учитывает оба фильтра. */
  total: number;
  /** Учитывает только фильтр по типу. */
  statusCounts: Record<LibraryStatus, number>;
};

export type ListLibraryParams = {
  status?: LibraryStatus | null;
  type?: MediaType | null;
  limit?: number;
  offset?: number;
};

export function isLibraryStatus(value: unknown): value is LibraryStatus {
  return (LIBRARY_STATUSES as readonly unknown[]).includes(value);
}
