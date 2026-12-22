import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  LIBRARY_STATUSES,
  listLibrary,
  progressText,
  statusName,
  type LibraryItem,
  type LibraryStatus,
} from "@/entities/library";
import { ApiError } from "@/shared/api";
import { getLocale, tr } from "@/shared/i18n";
import { mediaObjectKey, mediaObjectPath } from "@/shared/lib/mediaObject";
import { isMediaType, MEDIA_TYPES, mediaTypeLabel, type MediaType } from "@/shared/types";
import { Button, MediaPoster } from "@/shared/ui";

const PAGE_SIZE = 20;
const MAX_OFFSET = 10_000;

export type LibraryFilter = { status: LibraryStatus | null; type: MediaType | null };

export function ProfileLibrary({
  owner,
  status,
  type,
  onFilterChange,
}: LibraryFilter & {
  /** "me" — свой профиль через приватный эндпоинт. */
  owner: "me" | { userId: string };
  onFilterChange: (filter: LibraryFilter) => void;
}) {
  const ownerKey = owner === "me" ? "me" : owner.userId;
  const query = useInfiniteQuery({
    queryKey: ["profile-library", ownerKey, status, type],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      listLibrary(owner, { status, type, limit: PAGE_SIZE, offset: pageParam }, signal),
    getNextPageParam: (lastPage, allPages) => {
      const next = allPages.length * PAGE_SIZE;
      return next < lastPage.total && next <= MAX_OFFSET ? next : undefined;
    },
    // Счётчики зависят только от типа: при смене статуса не мигают.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === ownerKey && previousQuery.queryKey[3] === type
        ? previous
        : undefined,
    retry: (count, error) =>
      !(error instanceof ApiError && (error.status === 404 || error.status === 401)) &&
      count < 2,
  });

  const counts = query.data?.pages[0]?.statusCounts;
  // Пока грузится другая вкладка, от прежней берём только счётчики.
  const loading = query.isLoading || query.isPlaceholderData;
  // Правка между запросами страниц сдвигает порядок, и запись может прийти дважды.
  const items = loading
    ? []
    : [
        ...new Map(
          (query.data?.pages ?? [])
            .flatMap((page) => page.items)
            .map((item) => [mediaObjectKey(item.mediaObject), item] as const),
        ).values(),
      ];
  const notFound = query.error instanceof ApiError && query.error.status === 404;

  return (
    <div className="profile-page__library">
      <div
        className="profile-page__subtabs"
        role="tablist"
        aria-label={tr("Статус", "Status")}
      >
        {[null, ...LIBRARY_STATUSES].map((option) => {
          const active = option === status;
          return (
            <button
              key={option ?? "all"}
              type="button"
              role="tab"
              aria-selected={active}
              className={
                active
                  ? "profile-page__subtab profile-page__subtab--active"
                  : "profile-page__subtab"
              }
              onClick={() => onFilterChange({ status: option, type })}
            >
              {option ? statusName(option) : tr("Все", "All")}
              {counts ? (
                <span className="profile-page__tab-count">
                  {option
                    ? counts[option]
                    : LIBRARY_STATUSES.reduce((sum, key) => sum + counts[key], 0)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <select
        className="profile-page__library-type"
        aria-label={tr("Тип произведения", "Title type")}
        value={type ?? ""}
        onChange={(event) => {
          const next = event.target.value;
          onFilterChange({ status, type: isMediaType(next) ? next : null });
        }}
      >
        <option value="">{tr("Все типы", "All types")}</option>
        {MEDIA_TYPES.map((option) => (
          <option key={option} value={option}>
            {mediaTypeLabel(option)}
          </option>
        ))}
      </select>

      {loading ? (
        <div
          className="profile-page__skeleton"
          aria-busy="true"
          aria-label={tr("Загрузка библиотеки", "Loading library")}
        >
          <div />
          <div />
        </div>
      ) : null}

      {query.isError ? (
        <div className="profile-page__error" role="alert">
          <p>
            {notFound
              ? tr(
                  "Библиотека недоступна: профиль закрыт",
                  "The library is unavailable: the profile is private",
                )
              : tr("Не удалось загрузить библиотеку.", "Could not load the library.")}
          </p>
          {!notFound ? (
            <Button variant="secondary" onClick={() => void query.refetch()}>
              {tr("Повторить", "Retry")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {query.isSuccess && !loading && items.length === 0 ? (
        <div className="profile-page__empty" role="status">
          <p>
            {status || type
              ? tr("С такими фильтрами ничего нет.", "Nothing matches these filters.")
              : tr("В библиотеке пока пусто.", "The library is empty.")}
          </p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="profile-page__library-list">
          {items.map((item) => (
            <li key={mediaObjectKey(item.mediaObject)}>
              <LibraryRow item={item} />
            </li>
          ))}
        </ul>
      ) : null}

      {query.hasNextPage && !loading ? (
        <Button
          type="button"
          variant="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? tr("Загрузка…", "Loading…") : tr("Ещё", "More")}
        </Button>
      ) : null}
    </div>
  );
}

function LibraryRow({ item: { mediaObject, entry } }: { item: LibraryItem }) {
  const progress = progressText(entry);
  return (
    <div className="profile-page__library-row">
      <Link className="profile-page__library-link" to={mediaObjectPath(mediaObject)}>
        <MediaPoster
          className="profile-page__library-poster"
          title={mediaObject.title}
          posterUrl={mediaObject.posterUrl}
        />
        <span className="profile-page__library-body">
          <span className="profile-page__library-title">{mediaObject.title}</span>
          {mediaObject.originalTitle &&
          mediaObject.originalTitle !== mediaObject.title ? (
            <span className="profile-page__library-meta">
              {mediaObject.originalTitle}
            </span>
          ) : null}
          <span className="profile-page__library-meta">
            {mediaTypeLabel(mediaObject.type)} · {statusName(entry.status)}
            {entry.completedAt ? (
              <>
                {" "}
                <time dateTime={entry.completedAt}>{formatDate(entry.completedAt)}</time>
              </>
            ) : null}
          </span>
          {progress ? (
            <span className="profile-page__library-meta">{progress}</span>
          ) : null}
        </span>
      </Link>
      {entry.reviewRating !== null && entry.reviewId !== null ? (
        <Link
          className="profile-page__library-rating profile-page__library-rating--review"
          to={`/reviews/${entry.reviewId}`}
          aria-label={tr(
            `Оценка ${entry.reviewRating}: открыть обзор`,
            `Rating ${entry.reviewRating}: open the review`,
          )}
        >
          ★ {entry.reviewRating}
        </Link>
      ) : entry.rating !== null ? (
        <span className="profile-page__library-rating">★ {entry.rating}</span>
      ) : null}
    </div>
  );
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(getLocale() === "en" ? "en-US" : "ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
