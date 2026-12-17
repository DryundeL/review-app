import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  completionLabel,
  listCompletions,
  type CompletionItem,
} from "@/entities/completion";
import { ApiError } from "@/shared/api";
import { getLocale, tr } from "@/shared/i18n";
import { mediaObjectKey, mediaObjectPath } from "@/shared/lib/mediaObject";
import { MEDIA_TYPES, mediaTypeLabel, type MediaType } from "@/shared/types";
import { Button, MediaPoster } from "@/shared/ui";

const PAGE_SIZE = 20;
const MAX_OFFSET = 10_000;

export function ProfileCompletions({
  owner,
  type,
  onTypeChange,
}: {
  /** "me" — свой профиль через приватный эндпоинт. */
  owner: "me" | { userId: string };
  type: MediaType | null;
  onTypeChange: (type: MediaType | null) => void;
}) {
  const ownerKey = owner === "me" ? "me" : owner.userId;
  const query = useInfiniteQuery({
    queryKey: ["profile-completions", ownerKey, type],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      listCompletions(owner, { type, limit: PAGE_SIZE, offset: pageParam }, signal),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.items.length, 0);
      if (lastPage.items.length === 0 || loaded >= lastPage.total) return undefined;
      const next = allPages.length * PAGE_SIZE;
      return next <= MAX_OFFSET ? next : undefined;
    },
    retry: (count, error) =>
      !(error instanceof ApiError && (error.status === 404 || error.status === 401)) &&
      count < 2,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages[0]?.total;
  const notFound = query.error instanceof ApiError && query.error.status === 404;

  return (
    <div className="profile-page__completions">
      <div
        className="profile-page__subtabs"
        role="tablist"
        aria-label={tr("Тип произведения", "Title type")}
      >
        {[null, ...MEDIA_TYPES].map((option) => {
          const active = option === type;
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
              onClick={() => onTypeChange(option)}
            >
              {option ? mediaTypeLabel(option) : tr("Все", "All")}
              {active && total !== undefined ? (
                <span className="profile-page__tab-count">{total}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {query.isLoading ? (
        <div
          className="profile-page__skeleton"
          aria-busy="true"
          aria-label={tr("Загрузка отметок", "Loading marks")}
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
                  "Отметки недоступны: профиль закрыт",
                  "Marks are unavailable: the profile is private",
                )
              : tr("Не удалось загрузить отметки.", "Could not load marks.")}
          </p>
          {!notFound ? (
            <Button variant="secondary" onClick={() => void query.refetch()}>
              {tr("Повторить", "Retry")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {query.isSuccess && items.length === 0 ? (
        <div className="profile-page__empty" role="status">
          <p>
            {type
              ? tr("Отметок этого типа пока нет.", "No marks of this type yet.")
              : tr("Пока ничего не отмечено.", "Nothing marked yet.")}
          </p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="profile-page__completion-list">
          {items.map((item) => (
            <li key={mediaObjectKey(item.mediaObject)}>
              <CompletionRow item={item} />
            </li>
          ))}
        </ul>
      ) : null}

      {query.hasNextPage ? (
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

function CompletionRow({ item }: { item: CompletionItem }) {
  const { mediaObject } = item;
  return (
    <Link className="profile-page__completion" to={mediaObjectPath(mediaObject)}>
      <MediaPoster
        className="profile-page__completion-poster"
        title={mediaObject.title}
        posterUrl={mediaObject.posterUrl}
      />
      <span className="profile-page__completion-body">
        <span className="profile-page__completion-title">{mediaObject.title}</span>
        {mediaObject.originalTitle && mediaObject.originalTitle !== mediaObject.title ? (
          <span className="profile-page__completion-meta">
            {mediaObject.originalTitle}
          </span>
        ) : null}
        <span className="profile-page__completion-meta">
          {mediaTypeLabel(mediaObject.type)} · {completionLabel(mediaObject.type)}{" "}
          <time dateTime={item.completedAt}>{formatDate(item.completedAt)}</time>
        </span>
      </span>
    </Link>
  );
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(getLocale() === "en" ? "en-US" : "ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
