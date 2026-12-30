import { FollowButton } from "@/features/follow-user";
import { LibraryControl } from "@/features/track-library";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { isMediaType, mediaTypeLabel } from "@/shared/types";
import {
  fetchSearch,
  fetchSearchTrends,
  sanitizeSearchQuery,
  type SearchAuthorHit,
  type SearchMediaHit,
  type SearchMediaTrend,
  type SearchReviewHit,
  type SearchTrendsTab,
  type SearchTypeTrend,
} from "@/entities/search";
import { AddTitleDialog, AddTitleLine } from "@/features/add-title";
import { useAuthSession } from "@/features/auth";
import { useFilterFeedStore } from "@/features/filter-feed";
import { UltimateStrip } from "@/features/promote-ultimate";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { useDebouncedValue } from "@/shared/hooks";
import { Button, Input, MediaPoster, UserAvatar, UserName } from "@/shared/ui";
import { NavIcon, sectionLinks } from "@/widgets/BottomNavigation";
import "./SearchPage.css";
import { plural, tr } from "@/shared/i18n";
import {
  mediaObjectKey,
  mediaObjectPath,
  type MediaObjectRef,
} from "@/shared/lib/mediaObject";

const TABS: { id: SearchTrendsTab; label: () => string }[] = [
  { id: "media", label: () => tr("Тайтлы", "Titles") },
  { id: "authors", label: () => tr("Авторы", "Authors") },
  { id: "types", label: () => tr("Типы", "Types") },
];

export function SearchPage() {
  const navigate = useNavigate();
  const { profile } = useAuthSession();
  const setFeedType = useFilterFeedStore((state) => state.setType);

  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(
    () => sanitizeSearchQuery(searchParams.get("q") ?? "") ?? "",
  );
  const [tab, setTab] = useState<SearchTrendsTab>(() => {
    const value = searchParams.get("tab");
    return value === "authors" || value === "types" ? value : "media";
  });

  const [addingTitle, setAddingTitle] = useState(false);

  const debouncedQuery = useDebouncedValue(query, 300);
  const activeQuery = sanitizeSearchQuery(debouncedQuery);
  const searching = activeQuery !== null;
  const pending = query.trim() !== debouncedQuery.trim();

  const trendsQuery = useQuery({
    queryKey: ["search-trends", tab],
    queryFn: ({ signal }) => fetchSearchTrends({ tab, limit: 10 }, signal),
    enabled: !searching,
  });

  const searchQuery = useQuery({
    queryKey: ["search", activeQuery],
    queryFn: ({ signal }) => fetchSearch({ q: activeQuery!, limit: 20 }, signal),
    enabled: searching,
  });

  const contentRef = useRef<HTMLElement>(null);
  useContentReveal(contentRef, Boolean(searching ? searchQuery.data : trendsQuery.data));

  const openTypeInFeed = (code: string) => {
    if (!isMediaType(code)) return;
    setFeedType(code);
    navigate("/");
  };

  return (
    <section className="search-page" ref={contentRef}>
      <header className="search-page__header">
        <h1 className="search-page__title">{tr("Поиск", "Search")}</h1>
        <div className="search-page__field">
          <Input
            className="search-page__input"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={tr(
              "Поиск @ника, обзоров, тайтлов",
              "Search @handles, reviews, titles",
            )}
            value={query}
            aria-label={tr("Поиск", "Search")}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              className="search-page__clear"
              aria-label={tr("Очистить поиск", "Clear search")}
              onClick={() => setQuery("")}
            >
              ×
            </button>
          ) : null}
        </div>
      </header>

      {!searching ? (
        <>
          <nav className="search-page__sections" aria-label={tr("Разделы", "Sections")}>
            {sectionLinks.map((link) => (
              <Link key={link.to} className="search-page__section-link" to={link.to}>
                <NavIcon name={link.icon} className="search-page__section-icon" />
                <span className="search-page__row-body">
                  <span className="search-page__row-title">{link.label()}</span>
                  <span className="search-page__row-meta">{link.hint()}</span>
                </span>
              </Link>
            ))}
          </nav>
          <UltimateStrip />
          <div
            className="search-page__tabs"
            role="tablist"
            aria-label={tr("Тренды", "Trends")}
          >
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={
                  tab === item.id
                    ? "search-page__tab search-page__tab--active"
                    : "search-page__tab"
                }
                onClick={() => setTab(item.id)}
              >
                {item.label()}
              </button>
            ))}
          </div>

          {trendsQuery.isLoading ? (
            <div
              className="search-page__skeleton"
              aria-busy="true"
              aria-label={tr("Загрузка трендов", "Loading trends")}
            >
              <div />
              <div />
              <div />
            </div>
          ) : null}

          {trendsQuery.isError ? (
            <div className="search-page__error" role="alert">
              <p>{tr("Не удалось загрузить тренды.", "Could not load trends.")}</p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void trendsQuery.refetch()}
              >
                {tr("Повторить", "Retry")}
              </Button>
            </div>
          ) : null}

          {trendsQuery.data ? (
            <TrendsList
              data={trendsQuery.data}
              viewerId={profile?.id ?? null}
              onPickMedia={(media) => navigate(mediaObjectPath(media))}
              onPickType={openTypeInFeed}
            />
          ) : null}
        </>
      ) : null}

      {searching ? (
        <>
          {searchQuery.isLoading || pending ? (
            <div
              className="search-page__skeleton"
              aria-busy="true"
              aria-label={tr("Поиск", "Search")}
            >
              <div />
              <div />
              <div />
            </div>
          ) : null}

          {searchQuery.isError && !pending ? (
            <div className="search-page__error" role="alert">
              <p>{tr("Не удалось выполнить поиск.", "Search failed.")}</p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void searchQuery.refetch()}
              >
                {tr("Повторить", "Retry")}
              </Button>
            </div>
          ) : null}

          {searchQuery.data && !pending ? (
            <>
              <SearchResults
                users={searchQuery.data.users}
                reviews={searchQuery.data.reviews}
                mediaObjects={searchQuery.data.mediaObjects}
                viewerId={profile?.id ?? null}
                onPickMedia={(media) => navigate(mediaObjectPath(media))}
              />
              <AddTitleLine onOpen={() => setAddingTitle(true)} />
            </>
          ) : null}
        </>
      ) : null}
      <AddTitleDialog
        open={addingTitle}
        onOpenChange={setAddingTitle}
        pickLabel={tr("Открыть", "Open")}
        onPick={(media) => navigate(mediaObjectPath(media))}
      />
    </section>
  );
}

function TrendsList({
  data,
  viewerId,
  onPickMedia,
  onPickType,
}: {
  data: Awaited<ReturnType<typeof fetchSearchTrends>>;
  viewerId: string | null;
  onPickMedia: (media: MediaObjectRef) => void;
  onPickType: (code: string) => void;
}) {
  if (data.items.length === 0) {
    return (
      <p className="search-page__empty" role="status">
        {tr("Пока нет трендов.", "No trends yet.")}
      </p>
    );
  }

  if (data.tab === "media") {
    return (
      <ul className="search-page__list">
        {data.items.map((item, index) => (
          <li key={mediaObjectKey(item)} data-reveal-id={`media:${mediaObjectKey(item)}`}>
            <MediaTrendRow
              item={item}
              rank={index + 1}
              onPick={() => onPickMedia(item)}
            />
          </li>
        ))}
      </ul>
    );
  }

  if (data.tab === "authors") {
    return (
      <ul className="search-page__list">
        {data.items.map((item) => (
          <li key={item.id} data-reveal-id={`author:${item.id}`}>
            <AuthorRow item={item} viewerId={viewerId} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="search-page__list">
      {data.items.map((item, index) => (
        <li key={item.code} data-reveal-id={`type:${item.code}`}>
          <TypeTrendRow
            item={item}
            rank={index + 1}
            onPick={() => onPickType(item.code)}
          />
        </li>
      ))}
    </ul>
  );
}

function SearchResults({
  users,
  reviews,
  mediaObjects,
  viewerId,
  onPickMedia,
}: {
  users: SearchAuthorHit[];
  reviews: SearchReviewHit[];
  mediaObjects: SearchMediaHit[];
  viewerId: string | null;
  onPickMedia: (media: MediaObjectRef) => void;
}) {
  const empty = users.length === 0 && reviews.length === 0 && mediaObjects.length === 0;
  if (empty) {
    return (
      <p className="search-page__empty" role="status">
        {tr("Ничего не найдено.", "Nothing found.")}
      </p>
    );
  }

  return (
    <>
      {users.length > 0 ? (
        <section
          className="search-page__section"
          aria-label={tr("Пользователи", "Users")}
        >
          <h2 className="search-page__section-title">{tr("Люди", "People")}</h2>
          <ul className="search-page__list">
            {users.map((item) => (
              <li key={item.id} data-reveal-id={`author:${item.id}`}>
                <AuthorRow item={item} viewerId={viewerId} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {reviews.length > 0 ? (
        <section className="search-page__section" aria-label={tr("Обзоры", "Reviews")}>
          <h2 className="search-page__section-title">{tr("Обзоры", "Reviews")}</h2>
          <ul className="search-page__list">
            {reviews.map((item) => (
              <li key={item.id} data-reveal-id={`review:${item.id}`}>
                <ReviewRow item={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {mediaObjects.length > 0 ? (
        <section className="search-page__section" aria-label={tr("Тайтлы", "Titles")}>
          <h2 className="search-page__section-title">{tr("Тайтлы", "Titles")}</h2>
          <ul className="search-page__list">
            {mediaObjects.map((item) => (
              <li
                key={mediaObjectKey(item)}
                data-reveal-id={`media:${mediaObjectKey(item)}`}
              >
                <MediaHitRow item={item} onPick={() => onPickMedia(item)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function AuthorRow({
  item,
  viewerId,
}: {
  item: SearchAuthorHit;
  viewerId: string | null;
}) {
  const isMe = viewerId !== null && viewerId === item.id;
  const display =
    item.firstName.trim() ||
    (item.username ? `@${item.username}` : tr("Пользователь", "User"));

  return (
    <div className="search-page__row search-page__row--author">
      <Link className="search-page__author-link" to={`/profiles/${item.id}`}>
        <UserAvatar
          className="search-page__avatar"
          label={display}
          photoUrl={item.photoUrl}
          frameUrl={item.avatarFrame}
        />
        <span className="search-page__row-body">
          <UserName
            className="search-page__row-title"
            nameplate={item.nameplate}
            badge={item.badge}
          >
            {display}
          </UserName>
          <span className="search-page__row-meta">
            {item.username ? `@${item.username} · ` : null}
            {item.followersCount}{" "}
            {plural(
              item.followersCount,
              ["подписчик", "подписчика", "подписчиков"],
              ["follower", "followers"],
            )}
          </span>
        </span>
      </Link>
      {!isMe ? <FollowButton userId={item.id} /> : null}
    </div>
  );
}

function MediaTrendRow({
  item,
  rank,
  onPick,
}: {
  item: SearchMediaTrend;
  rank: number;
  onPick: () => void;
}) {
  return (
    <MediaRow media={item} onPick={onPick}>
      <span className="search-page__rank" aria-hidden>
        {rank}
      </span>
      <MediaPoster
        className="search-page__poster"
        title={item.title}
        posterUrl={item.posterUrl}
      />
      <span className="search-page__row-body">
        <span className="search-page__row-title">{item.title}</span>
        <span className="search-page__row-meta">
          {mediaTypeLabel(item.type)} · {item.reviewsCount} {tr("обз.", "rev.")}
        </span>
      </span>
    </MediaRow>
  );
}

function MediaHitRow({ item, onPick }: { item: SearchMediaHit; onPick: () => void }) {
  return (
    <MediaRow media={item} onPick={onPick}>
      <MediaPoster
        className="search-page__poster"
        title={item.title}
        posterUrl={item.posterUrl}
      />
      <span className="search-page__row-body">
        <span className="search-page__row-title">{item.title}</span>
        <span className="search-page__row-meta">{mediaTypeLabel(item.type)}</span>
      </span>
    </MediaRow>
  );
}

/** Строка тайтла: переход на страницу и отдельная кнопка статуса (кнопки не вкладываются). */
function MediaRow({
  media,
  onPick,
  children,
}: {
  media: MediaObjectRef;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <div className="search-page__row search-page__row--author">
      <button
        type="button"
        className="search-page__author-link search-page__media-link"
        onClick={onPick}
      >
        {children}
      </button>
      <LibraryControl media={media} variant="compact" />
    </div>
  );
}

function TypeTrendRow({
  item,
  rank,
  onPick,
}: {
  item: SearchTypeTrend;
  rank: number;
  onPick: () => void;
}) {
  return (
    <button type="button" className="search-page__row" onClick={onPick}>
      <span className="search-page__rank" aria-hidden>
        {rank}
      </span>
      <span className="search-page__row-body">
        <span className="search-page__row-title">{item.label}</span>
        <span className="search-page__row-meta">
          {item.reviewsCount} {tr("обз.", "rev.")}
        </span>
      </span>
    </button>
  );
}

function ReviewRow({ item }: { item: SearchReviewHit }) {
  const authorLabel = item.username ? `@${item.username}` : tr("Автор", "Author");
  const backdrop = item.backdrop;

  return (
    <Link
      className={
        backdrop ? "search-page__row search-page__row--backdrop" : "search-page__row"
      }
      to={`/reviews/${item.id}`}
      // Подложки — тёмные картинки: поверх них всегда тёмная палитра.
      data-theme={backdrop ? "dark" : undefined}
      style={
        backdrop
          ? { ["--search-row-backdrop" as string]: `url("${backdrop}")` }
          : undefined
      }
    >
      <UserAvatar
        className="search-page__avatar search-page__avatar--review"
        label={authorLabel}
        photoUrl={item.photoUrl}
        frameUrl={item.avatarFrame}
      />
      <MediaPoster
        className="search-page__poster"
        title={item.mediaObject.title}
        posterUrl={item.mediaObject.posterUrl}
      />
      <span className="search-page__row-body">
        <span className="search-page__row-title">
          {item.title || item.mediaObject.title}
        </span>
        <span className="search-page__row-meta">
          <UserName nameplate={item.nameplate} badge={item.badge}>
            {authorLabel}
          </UserName>{" "}
          · {item.mediaObject.title} · ★{item.rating} · {item.likesCount} ♥
        </span>
      </span>
    </Link>
  );
}
