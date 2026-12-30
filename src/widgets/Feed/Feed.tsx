import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { listFeed, type FeedItem, type FeedSort } from "@/entities/review";
import { fetchReviewTypes, type ReviewType } from "@/entities/settings";
import { useAuthSession } from "@/features/auth";
import { setFeedFilterOwner, useFilterFeedStore } from "@/features/filter-feed";
import { UltimateCard } from "@/features/promote-ultimate";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { getScrollRoot } from "@/shared/lib/pageScroll";
import { AppImage, Button, Modal } from "@/shared/ui";
import { FeedBattleItem } from "./FeedBattleItem";
import { FeedListItem } from "./FeedListItem";
import { FeedReviewItem } from "./FeedReviewItem";
import "./Feed.css";
import { tr } from "@/shared/i18n";

const PAGE_SIZE = 20;

/** The Ultimate offer follows this many posts. */
const POSTS_BEFORE_PROMO = 3;

const SORT_OPTIONS: { value: FeedSort; label: () => string }[] = [
  { value: "new", label: () => tr("Новые", "Newest") },
  { value: "views", label: () => tr("По просмотрам", "Most viewed") },
  { value: "likes", label: () => tr("По лайкам", "Most liked") },
];

export function Feed() {
  const { profile } = useAuthSession();
  const {
    sort,
    mode: storedMode,
    type,
    setSort,
    setMode,
    toggleType,
    clearType,
  } = useFilterFeedStore();
  // У гостя нет подписок и персональной ленты — только общая лента с фильтрами.
  const mode = profile ? storedMode : "all";
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement | null>(null);
  const typesQuery = useQuery({
    queryKey: ["review-types"],
    queryFn: ({ signal }) => fetchReviewTypes(signal),
    staleTime: 5 * 60 * 1000,
  });
  const filterTypes = typesQuery.data ?? [];
  const typesStatus = typesQuery.isPending ? (
    <p role="status">{tr("Загрузка типов…", "Loading types…")}</p>
  ) : typesQuery.isError ? (
    <div role="alert">
      <p>{tr("Не удалось загрузить типы.", "Could not load types.")}</p>
      <Button onClick={() => void typesQuery.refetch()}>
        {tr("Повторить", "Retry")}
      </Button>
    </div>
  ) : filterTypes.length === 0 ? (
    <p role="status">
      {tr("Типы временно недоступны.", "Types are temporarily unavailable.")}
    </p>
  ) : null;

  function scrollFilters(direction: -1 | 1) {
    const rail = filtersRef.current;
    if (!rail) return;
    rail.scrollBy({
      left: direction * rail.clientWidth * 0.75,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }

  useEffect(() => {
    setFeedFilterOwner(profile?.id);
    void useFilterFeedStore.persist.rehydrate();
  }, [profile?.id]);

  const feedQuery = useInfiniteQuery({
    queryKey: ["feed", sort, mode, type],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      listFeed(
        {
          sort,
          mode,
          type: type ?? undefined,
          cursor: pageParam,
          limit: PAGE_SIZE,
        },
        signal,
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    // true: после «Назад» (invalidate) лента перезапросится; иначе останется stale-кэш
    refetchOnMount: true,
    refetchOnReconnect: false,
  });

  const items = feedQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const contentRef = useRef<HTMLElement>(null);
  useContentReveal(contentRef, items.length > 0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasNextPage = feedQuery.hasNextPage;
  const isFetchingNextPage = feedQuery.isFetchingNextPage;
  const fetchNextPage = feedQuery.fetchNextPage;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (!hasNextPage || isFetchingNextPage) return;
        void fetchNextPage();
      },
      { root: getScrollRoot(), rootMargin: "200px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const sortLabel =
    SORT_OPTIONS.find((option) => option.value === sort)?.label() ??
    tr("Новые", "Newest");
  const typeLabel = type
    ? (filterTypes.find((item) => item.code === type)?.label ?? type)
    : null;

  return (
    <section className="feed" ref={contentRef}>
      {profile ? (
        <div
          className="feed__tabs"
          role="tablist"
          aria-label={tr("Режим ленты", "Feed mode")}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "all"}
            className={mode === "all" ? "feed__tab feed__tab--active" : "feed__tab"}
            onClick={() => setMode("all")}
          >
            {tr("Для тебя", "For you")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "following"}
            className={mode === "following" ? "feed__tab feed__tab--active" : "feed__tab"}
            onClick={() => setMode("following")}
          >
            {tr("Подписки", "Following")}
          </button>
        </div>
      ) : null}

      <div className="feed__controls">
        <label className="feed__sort-control">
          <span className="sr-only">{tr("Сортировка", "Sort")}</span>
          <select
            value={sort}
            aria-label={tr("Сортировка", "Sort")}
            onChange={(event) => setSort(event.target.value as FeedSort)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label()}
              </option>
            ))}
          </select>
          <span className="feed__sort-face" aria-hidden>
            {sortLabel}
            <SortCaret />
          </span>
        </label>

        <button
          type="button"
          className={
            type ? "feed__filter-btn feed__filter-btn--active" : "feed__filter-btn"
          }
          aria-haspopup="dialog"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen(true)}
        >
          {typeLabel ?? tr("Тип", "Type")}
        </button>

        <div className="feed__filter-rail">
          <button
            type="button"
            className="feed__filter-arrow"
            aria-label={tr("Прокрутить типы влево", "Scroll types left")}
            onClick={() => scrollFilters(-1)}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <div
            ref={filtersRef}
            className="feed__desktop-filters"
            role="group"
            aria-label={tr("Тип произведения", "Media type")}
          >
            <button
              type="button"
              className={!type ? "feed__chip feed__chip--active" : "feed__chip"}
              aria-pressed={!type}
              onClick={clearType}
            >
              {tr("Все типы", "All types")}
            </button>
            {filterTypes.map((item) => (
              <button
                key={item.code}
                type="button"
                className={
                  type === item.code ? "feed__chip feed__chip--active" : "feed__chip"
                }
                aria-pressed={type === item.code}
                onClick={() => toggleType(item.code)}
              >
                <TypeContent item={item} />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="feed__filter-arrow"
            aria-label={tr("Прокрутить типы вправо", "Scroll types right")}
            onClick={() => scrollFilters(1)}
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>

        <Link className="chip catalog-link" to="/catalog">
          {tr("Каталог", "Catalog")}
        </Link>
      </div>
      <div className="feed__types-status">{filtersOpen ? null : typesStatus}</div>

      <Modal
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title={tr("Тип произведения", "Media type")}
        className="feed__filters-modal"
      >
        {typesStatus}
        <div
          className="feed__filter-grid"
          role="group"
          aria-label={tr("Тип произведения", "Media type")}
        >
          {filterTypes.map((item) => {
            const active = type === item.code;
            return (
              <button
                key={item.code}
                type="button"
                className={active ? "feed__chip feed__chip--active" : "feed__chip"}
                aria-pressed={active}
                onClick={() => {
                  toggleType(item.code);
                  setFiltersOpen(false);
                }}
              >
                <TypeContent item={item} />
              </button>
            );
          })}
        </div>
        {type ? (
          <Button
            type="button"
            variant="ghost"
            className="feed__filter-clear"
            onClick={() => {
              clearType();
              setFiltersOpen(false);
            }}
          >
            {tr("Сбросить фильтр", "Reset filter")}
          </Button>
        ) : null}
      </Modal>

      {feedQuery.isLoading ? (
        <div
          className="feed__skeleton"
          aria-busy="true"
          aria-label={tr("Загрузка ленты", "Loading feed")}
        >
          <div />
          <div />
          <div />
        </div>
      ) : null}

      {feedQuery.isError ? (
        <div className="feed__error" role="alert">
          <p>{tr("Не удалось загрузить ленту.", "Could not load the feed.")}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void feedQuery.refetch()}
          >
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}

      {!feedQuery.isLoading && !feedQuery.isError && items.length === 0 ? (
        <p className="feed__empty" role="status">
          {mode === "following"
            ? tr(
                "Пока нет публикаций от тех, на кого вы подписаны.",
                "No posts from people you follow yet.",
              )
            : tr(
                "Нет публикаций по выбранным фильтрам.",
                "No posts match the selected filters.",
              )}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="feed__list">
          {items.map((item, index) => {
            const id = feedItemId(item);
            return (
              <Fragment key={id}>
                <li data-reveal-id={id}>
                  <FeedCard item={item} viewerId={profile?.id ?? null} />
                </li>
                {index === Math.min(POSTS_BEFORE_PROMO, items.length) - 1 ? (
                  <li className="feed__promo">
                    <UltimateCard />
                  </li>
                ) : null}
              </Fragment>
            );
          })}
        </ul>
      ) : null}

      <div ref={sentinelRef} className="feed__sentinel" aria-hidden />

      {feedQuery.isFetchingNextPage ? (
        <p className="feed__loading-more" role="status">
          {tr("Загрузка…", "Loading…")}
        </p>
      ) : null}
    </section>
  );
}

function feedItemId(item: FeedItem): string {
  switch (item.kind) {
    case "review":
      return `review:${item.review.id}`;
    case "list":
      return `list:${item.list.id}`;
    case "battle":
      return `battle:${item.battle.id}`;
  }
}

function FeedCard({ item, viewerId }: { item: FeedItem; viewerId: string | null }) {
  switch (item.kind) {
    case "review":
      return <FeedReviewItem review={item.review} viewerId={viewerId} />;
    case "list":
      return <FeedListItem list={item.list} viewerId={viewerId} />;
    case "battle":
      return <FeedBattleItem battle={item.battle} viewerId={viewerId} />;
  }
}

function TypeContent({ item }: { item: ReviewType }) {
  return (
    <>
      {item.imageUrl ? (
        <AppImage
          className="feed__type-image"
          src={item.imageUrl}
          alt=""
          width={24}
          height={24}
          loading="lazy"
        />
      ) : null}
      <span>{item.label}</span>
    </>
  );
}

function SortCaret() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden focusable="false">
      <path
        d="M3 4.5 6 7.5 9 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
