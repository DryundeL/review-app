import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchSearchTrends, type SearchTrendsTab } from "@/entities/search";
import { useAuthSession } from "@/features/auth";
import { UltimateCard } from "@/features/promote-ultimate";
import { mediaTypeLabel } from "@/shared/types";
import { MediaPoster, UserAvatar, UserName } from "@/shared/ui";
import "./RightRail.css";
import { plural, tr } from "@/shared/i18n";
import { mediaObjectKey, mediaObjectPath } from "@/shared/lib/mediaObject";

const VISIBLE = 5;

/** Максимум API трендов. */
const AUTHORS_POOL = 20;

/**
 * limit 10 — тот же ключ, что у страницы поиска, кэш общий.
 * Другой limit — отдельный ключ, иначе страница поиска получит чужой размер выборки.
 */
function useTrends<T extends SearchTrendsTab>(tab: T, limit = 10) {
  return useQuery({
    queryKey: limit === 10 ? ["search-trends", tab] : ["search-trends", tab, limit],
    queryFn: ({ signal }) => fetchSearchTrends({ tab, limit }, signal),
    staleTime: 5 * 60_000,
  });
}

/** Правая колонка на широком ПК: популярные тайтлы и авторы. */
export function RightRail() {
  return (
    <aside className="right-rail" aria-label={tr("Рекомендации", "Recommendations")}>
      <UltimateCard />
      <PopularMedia />
      <SuggestedAuthors />
    </aside>
  );
}

function PopularMedia() {
  const query = useTrends("media");
  const items = query.data?.tab === "media" ? query.data.items.slice(0, VISIBLE) : [];
  if (query.isError || (query.isSuccess && items.length === 0)) return null;

  return (
    <section className="right-rail__card" aria-labelledby="right-rail-media">
      <h2 id="right-rail-media" className="right-rail__title">
        {tr("Популярное", "Popular")}
      </h2>
      {query.isLoading ? <RailSkeleton /> : null}
      <ol className="right-rail__list">
        {items.map((item, index) => (
          <li key={mediaObjectKey(item)}>
            <Link className="right-rail__row" to={mediaObjectPath(item)}>
              <span className="right-rail__rank" aria-hidden>
                {index + 1}
              </span>
              <MediaPoster
                className="right-rail__poster"
                title={item.title}
                posterUrl={item.posterUrl}
              />
              <span className="right-rail__body">
                <span className="right-rail__name">{item.title}</span>
                <span className="right-rail__meta">
                  {mediaTypeLabel(item.type)} · {item.reviewsCount}{" "}
                  {plural(
                    item.reviewsCount,
                    ["обзор", "обзора", "обзоров"],
                    ["review", "reviews"],
                  )}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <Link className="right-rail__more" to="/search">
        {tr("Все тренды", "All trends")}
      </Link>
    </section>
  );
}

function SuggestedAuthors() {
  const { profile } = useAuthSession();
  // Берём с запасом: вершину трендов часто занимают сам пользователь и его подписки.
  const query = useTrends("authors", AUTHORS_POOL);
  const items =
    query.data?.tab === "authors"
      ? query.data.items
          .filter((item) => item.id !== profile?.id && !item.isFollowing)
          .slice(0, VISIBLE)
      : [];
  if (query.isError || (query.isSuccess && items.length === 0)) return null;

  return (
    <section className="right-rail__card" aria-labelledby="right-rail-authors">
      <h2 id="right-rail-authors" className="right-rail__title">
        {tr("Кого почитать", "Who to read")}
      </h2>
      {query.isLoading ? <RailSkeleton /> : null}
      <ul className="right-rail__list">
        {items.map((item) => {
          const display =
            item.firstName.trim() ||
            (item.username ? `@${item.username}` : tr("Пользователь", "User"));
          return (
            <li key={item.id}>
              <Link className="right-rail__row" to={`/profiles/${item.id}`}>
                <UserAvatar
                  className="right-rail__avatar"
                  label={display}
                  photoUrl={item.photoUrl}
                  frameUrl={item.avatarFrame}
                />
                <span className="right-rail__body">
                  <UserName
                    className="right-rail__name"
                    nameplate={item.nameplate}
                    badge={item.badge}
                  >
                    {display}
                  </UserName>
                  <span className="right-rail__meta">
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
            </li>
          );
        })}
      </ul>
      <Link className="right-rail__more" to="/search?tab=authors">
        {tr("Больше авторов", "More authors")}
      </Link>
    </section>
  );
}

function RailSkeleton() {
  return (
    <div
      className="right-rail__skeleton"
      aria-busy="true"
      aria-label={tr("Загрузка", "Loading")}
    >
      <div />
      <div />
      <div />
    </div>
  );
}
