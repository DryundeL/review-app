import { useQuery } from "@tanstack/react-query";
import { cn } from "@/shared/lib/cn";
import { Fragment, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchCatalogGenres } from "@/entities/catalog";
import {
  catalogDetailRows,
  catalogSummary,
  genreLabel,
  getMediaObject,
  getMediaTopReviews,
  linkLabel,
  MediaLinkIcon,
  mediaObjectJsonLd,
  type MediaLink,
  type MediaRatingSummary,
  type WatchButton,
  watchButtonLabel,
  whereToWatch,
} from "@/entities/review";
import { useAuthSession } from "@/features/auth";
import { LibraryControl } from "@/features/track-library";
import { usePageMeta } from "@/shared/hooks";
import { ApiError } from "@/shared/api";
import { appConfig } from "@/shared/config";
import { catalogPath } from "@/shared/lib/catalogPath";
import { truncateMeta } from "@/shared/lib/pageMeta";
import { safeHttpsUrl } from "@/shared/lib/safeHttpsUrl";
import { mediaTypeLabel, mediaTypePluralLabel } from "@/shared/types";
import { Breadcrumbs, Button, MediaPoster } from "@/shared/ui";
import { FeedReviewItem } from "@/widgets/Feed";
import "./MediaObjectPage.css";
import { tr } from "@/shared/i18n";
import { createReviewPath } from "@/shared/lib/mediaObject";

/** Длинное описание сворачиваем, чтобы обзоры не уезжали за несколько экранов. */
const DESCRIPTION_COLLAPSE_AT = 600;

function MediaDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const collapsible = text.length > DESCRIPTION_COLLAPSE_AT;
  const collapsed = collapsible && !expanded;
  return (
    <section className="media-page__about" aria-labelledby="media-about-title">
      <h2 id="media-about-title">{tr("Описание", "Description")}</h2>
      {/* Обычный текст с \n: только текстовый узел, никакого HTML. */}
      <p
        id="media-description"
        className={cn(
          "media-page__description",
          collapsed && "media-page__description--collapsed",
        )}
      >
        {text}
      </p>
      {collapsible ? (
        <button
          type="button"
          className="media-page__more"
          aria-expanded={expanded}
          aria-controls="media-description"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? tr("Свернуть", "Show less") : tr("Показать полностью", "Show more")}
        </button>
      ) : null}
    </section>
  );
}

function ExternalLink({ link, label }: { link: MediaLink; label: string }) {
  return (
    <a
      className={`media-page__link media-page__link--${link.kind}`}
      href={link.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
    >
      <MediaLinkIcon link={link} className="media-page__link-icon" />
      {label}
      <span className="media-page__link-arrow" aria-hidden>
        ↗
      </span>
    </a>
  );
}

function WhereToWatch({
  visible,
  more,
}: {
  visible: WatchButton[];
  more: WatchButton[];
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section
      className="media-page__about media-page__links media-page__watch"
      aria-labelledby="media-watch-title"
    >
      <h2 id="media-watch-title">{tr("Где посмотреть", "Where to watch")}</h2>
      <ul id="media-watch-list">
        {(expanded ? [...visible, ...more] : visible).map((button) => (
          <li key={button.kind} data-action={button.action}>
            <ExternalLink link={button} label={watchButtonLabel(button)} />
          </li>
        ))}
      </ul>
      {more.length ? (
        <button
          type="button"
          className="media-page__more"
          aria-expanded={expanded}
          aria-controls="media-watch-list"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? tr("Свернуть", "Show less") : tr("Ещё", "More")}
        </button>
      ) : null}
    </section>
  );
}

function MediaLinks({ links }: { links: MediaLink[] }) {
  return (
    <nav className="media-page__links" aria-label={tr("Ссылки", "Links")}>
      <ul>
        {links.map((link) => (
          <li key={link.kind}>
            <ExternalLink link={link} label={linkLabel(link.kind)} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ratingsCountLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  const ru =
    mod10 === 1 && mod100 !== 11
      ? "оценка"
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? "оценки"
        : "оценок";
  return tr(`${count} ${ru}`, `${count} ${count === 1 ? "rating" : "ratings"}`);
}

function MediaRating({ rating }: { rating: MediaRatingSummary }) {
  if (rating.average === null) {
    return (
      <p className="media-page__rating media-page__rating--empty">
        {tr("Оценок пока нет", "No ratings yet")}
      </p>
    );
  }
  const average = rating.average.toFixed(1);
  return (
    <p
      className="media-page__rating"
      aria-label={tr(
        `Средняя оценка ${average}, ${ratingsCountLabel(rating.count)}`,
        `Average rating ${average}, ${ratingsCountLabel(rating.count)}`,
      )}
    >
      <span className="media-page__rating-badge" aria-hidden>
        <span className="media-page__rating-star">★</span>
        {average}
      </span>
      <span className="media-page__rating-count" aria-hidden>
        {ratingsCountLabel(rating.count)}
      </span>
    </p>
  );
}

export function MediaObjectPage() {
  const { mediaType = "", mediaId = "" } = useParams<{
    mediaType: string;
    mediaId: string;
  }>();
  const { profile } = useAuthSession();
  const mediaQuery = useQuery({
    queryKey: ["media-object", mediaType, mediaId],
    queryFn: ({ signal }) => getMediaObject(mediaType, mediaId, signal),
    retry: (count, error) =>
      !(error instanceof ApiError && error.status === 404) && count < 2,
  });
  const topQuery = useQuery({
    queryKey: ["media-top-reviews", mediaType, mediaId, profile?.id ?? null],
    queryFn: ({ signal }) => getMediaTopReviews(mediaType, mediaId, signal),
    retry: (count, error) =>
      !(error instanceof ApiError && error.status === 404) && count < 2,
  });
  // Ссылка только на жанр, у которого есть страница. Без ответа жанры остаются текстом.
  const genresQuery = useQuery({
    queryKey: ["catalog-genres", mediaType],
    queryFn: ({ signal }) => fetchCatalogGenres(mediaType, signal),
    staleTime: 5 * 60_000,
  });
  const genreSlugs = new Map(genresQuery.data?.map((item) => [item.genre, item.slug]));
  const media = mediaQuery.data;
  const shownReviews = topQuery.data?.items.slice(0, 5) ?? [];
  const year = media?.info.releaseYear;
  const watch = media ? whereToWatch(media) : { visible: [], more: [] };
  // Ссылки из «Где посмотреть» в общем списке не повторяем.
  const otherLinks =
    media?.info.links?.filter(
      (link) => !watch.visible.some((button) => button.kind === link.kind),
    ) ?? [];
  const detailRows = media ? catalogDetailRows(media) : [];
  // Оригинальное название, совпадающее с основным, — шум.
  const showOriginalTitle =
    !!media?.originalTitle &&
    media.originalTitle.trim().toLocaleLowerCase() !==
      media.title.trim().toLocaleLowerCase();
  const heading = media ? `${media.title}${year ? ` (${year})` : ""}` : "";
  usePageMeta({
    path: `/media-objects/${encodeURIComponent(mediaType)}/${encodeURIComponent(mediaId)}`,
    title: media
      ? `${heading} — ${tr("отзывы и оценки", "reviews and ratings")}`
      : tr("Произведение", "Title"),
    description: media
      ? truncateMeta(
          `${mediaTypeLabel(media.type)} «${media.title}»${media.originalTitle && media.originalTitle !== media.title ? ` (${media.originalTitle})` : ""}${year ? `, ${year}` : ""}. ${tr(
            "Обзоры и оценки читателей Review Hub",
            "Reader reviews and ratings on Review Hub",
          )}${media.genres.length ? `. ${media.genres.length > 1 ? tr("Жанры", "Genres") : tr("Жанр", "Genre")}: ${media.genres.map(genreLabel).join(", ")}` : ""}.`,
        )
      : undefined,
    image: safeHttpsUrl(media?.posterUrl),
    // Карточку без обзоров индексируем, только если есть описание: пустая карточка
    // ничего не даёт поиску, а с описанием она собирает показы по названию тайтла.
    noindex: !media || (shownReviews.length === 0 && !media.info.description?.trim()),
    jsonLd: media ? mediaObjectJsonLd(media, shownReviews, appConfig.siteUrl) : undefined,
  });
  return (
    <section className="media-page screen" aria-busy={mediaQuery.isLoading}>
      {mediaQuery.isLoading ? (
        <p role="status">{tr("Загрузка произведения…", "Loading title…")}</p>
      ) : null}
      {mediaQuery.isError ? (
        <div role="alert">
          <h1>
            {mediaQuery.error instanceof ApiError && mediaQuery.error.status === 404
              ? tr("Произведение не найдено", "Title not found")
              : tr("Не удалось загрузить произведение", "Could not load the title")}
          </h1>
          <Button variant="secondary" onClick={() => void mediaQuery.refetch()}>
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}
      {media && !mediaQuery.isError ? (
        <>
          <header className="media-page__header">
            <MediaPoster
              className="media-page__poster"
              title={media.title}
              posterUrl={media.posterUrl}
            />
            <div>
              <Breadcrumbs
                items={[
                  { label: tr("Каталог", "Catalog"), to: catalogPath() },
                  {
                    label: mediaTypePluralLabel(media.type),
                    to: catalogPath(media.type),
                  },
                ]}
              />
              <h1>{media.title}</h1>
              {showOriginalTitle ? <p>{media.originalTitle}</p> : null}
              <p className="media-page__summary">
                {catalogSummary(media).map((part, index) => (
                  <Fragment key={index}>
                    {index ? <span aria-hidden> · </span> : null}
                    <span>{part}</span>
                  </Fragment>
                ))}
              </p>
              {media.genres.length ? (
                <ul className="media-page__genres" aria-label={tr("Жанры", "Genres")}>
                  {media.genres.map((genre) => {
                    const slug = genreSlugs.get(genre);
                    return (
                      <li key={genre}>
                        {slug ? (
                          <Link to={catalogPath(media.type, slug)}>
                            {genreLabel(genre)}
                          </Link>
                        ) : (
                          genreLabel(genre)
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {media.rating ? <MediaRating rating={media.rating} /> : null}
            </div>
          </header>
          {watch.visible.length ? (
            // key: «Ещё» не остаётся раскрытым при переходе к другому произведению.
            <WhereToWatch key={media.id} {...watch} />
          ) : null}
          {detailRows.length ? (
            <dl className="media-page__info">
              {detailRows.map((row) => (
                <Fragment key={row.key}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </Fragment>
              ))}
            </dl>
          ) : null}
          {media.info.description ? (
            <MediaDescription text={media.info.description} />
          ) : null}
          {otherLinks.length ? <MediaLinks links={otherLinks} /> : null}
          <Button asChild variant="secondary" className="media-page__search-button">
            <Link to="/search">
              <span aria-hidden>←</span> {tr("К поиску", "Back to search")}
            </Link>
          </Button>
          <div className="media-page__actions">
            <Button asChild>
              <Link to={createReviewPath(media)}>
                {tr("Написать обзор", "Write a review")}
              </Link>
            </Button>
            <LibraryControl media={media} />
          </div>
          <h2>{tr("Популярные обзоры", "Popular reviews")}</h2>
          {topQuery.isLoading ? (
            <p role="status">{tr("Загрузка обзоров…", "Loading reviews…")}</p>
          ) : null}
          {topQuery.isError ? (
            <div role="alert">
              <p>{tr("Не удалось загрузить обзоры.", "Could not load reviews.")}</p>
              <Button variant="secondary" onClick={() => void topQuery.refetch()}>
                {tr("Повторить", "Retry")}
              </Button>
            </div>
          ) : null}
          {topQuery.data && !topQuery.isError ? (
            topQuery.data.items.length ? (
              <ul className="media-page__reviews">
                {shownReviews.map((review) => (
                  <li key={review.id}>
                    <FeedReviewItem review={review} viewerId={profile?.id ?? null} />
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status">
                {tr(
                  "У этого произведения пока нет опубликованных обзоров.",
                  "This title has no published reviews yet.",
                )}
              </p>
            )
          ) : null}
        </>
      ) : null}
    </section>
  );
}
