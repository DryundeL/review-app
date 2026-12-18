// Относительные импорты с `.ts`: файл тестируется `node --test` без алиасов.
import type { MediaType } from "../../../shared/types/media.ts";
import { reviewVisibleText } from "../../../shared/lib/reviewHtml.ts";
import { safeHttpsUrl } from "../../../shared/lib/safeHttpsUrl.ts";
import type {
  CatalogMediaObject,
  MediaObjectSummary,
  RemoteReview,
  RemoteReviewSummary,
} from "./remote.ts";

/**
 * Типы schema.org, для которых Google поддерживает сниппеты отзывов:
 * Movie, Book, подтипы Game (VideoGame) и CreativeWorkSeries (TVSeries, ComicSeries).
 */
const SCHEMA_TYPE: Record<MediaType, string> = {
  movie: "Movie",
  anime_movie: "Movie",
  cartoon_movie: "Movie",
  series: "TVSeries",
  dorama: "TVSeries",
  anime_series: "TVSeries",
  cartoon_series: "TVSeries",
  book: "Book",
  light_novel: "Book",
  manga: "ComicSeries",
  manhwa: "ComicSeries",
  manhua: "ComicSeries",
  comic: "ComicSeries",
  game: "VideoGame",
};

const MAX_REVIEW_BODY = 5_000;

function absolute(path: string, siteUrl: string): string {
  return new URL(path, siteUrl).toString();
}

function mediaPath(media: { type: string; id: string }): string {
  return `/media-objects/${encodeURIComponent(media.type)}/${encodeURIComponent(media.id)}`;
}

function rating(value: number) {
  return { "@type": "Rating", ratingValue: value, bestRating: 10, worstRating: 1 };
}

function creativeWork(
  media: MediaObjectSummary & Partial<Pick<CatalogMediaObject, "info" | "genres">>,
  siteUrl: string,
): Record<string, unknown> {
  const year = media.info?.releaseYear ?? media.releaseYear;
  const genres = media.genres?.length
    ? media.genres
    : media.info?.genre
      ? [media.info.genre]
      : [];
  const image = safeHttpsUrl(media.posterUrl);
  return {
    "@type": SCHEMA_TYPE[media.type] ?? "CreativeWork",
    name: media.title,
    url: absolute(mediaPath(media), siteUrl),
    ...(media.originalTitle && media.originalTitle !== media.title
      ? { alternateName: media.originalTitle }
      : {}),
    ...(year ? { dateCreated: String(year) } : {}),
    ...(genres.length ? { genre: genres.length === 1 ? genres[0] : genres } : {}),
    ...(image ? { image } : {}),
  };
}

function author(
  review: { authorId: string; author?: { username: string } },
  siteUrl: string,
) {
  return {
    "@type": "Person",
    name: review.author?.username ?? "",
    url: absolute(`/profiles/${encodeURIComponent(review.authorId)}`, siteUrl),
  };
}

/** Review для страницы обзора. Текст — только видимый без клика, без спойлеров. */
export function reviewJsonLd(
  review: RemoteReview,
  siteUrl: string,
): Record<string, unknown> {
  const body = reviewVisibleText(review.body).slice(0, MAX_REVIEW_BODY);
  return {
    "@context": "https://schema.org",
    "@type": "Review",
    url: absolute(`/reviews/${encodeURIComponent(review.id)}`, siteUrl),
    ...(review.title.trim() ? { name: review.title.trim() } : {}),
    ...(body ? { reviewBody: body } : {}),
    itemReviewed: creativeWork(review.mediaObject, siteUrl),
    ...(review.rating !== null ? { reviewRating: rating(review.rating) } : {}),
    author: author(review, siteUrl),
    publisher: { "@type": "Organization", name: "Review Hub", url: siteUrl },
  };
}

/**
 * Средняя оценка по всем опубликованным обзорам. Google требует, чтобы она была
 * видна на странице, поэтому условие то же, что у блока оценки: среднее не null.
 */
function aggregateRating(media: CatalogMediaObject): Record<string, unknown> | undefined {
  const summary = media.rating;
  if (!summary || summary.average === null || summary.count < 1) return undefined;
  return {
    "@type": "AggregateRating",
    ratingValue: summary.average,
    ratingCount: summary.count,
    bestRating: 10,
    worstRating: 1,
  };
}

/** Произведение со средней оценкой и списком показанных на странице обзоров. */
export function mediaObjectJsonLd(
  media: CatalogMediaObject,
  reviews: RemoteReviewSummary[],
  siteUrl: string,
): Record<string, unknown> {
  const items = reviews.filter((review) => review.author?.username);
  const aggregate = aggregateRating(media);
  return {
    "@context": "https://schema.org",
    ...creativeWork(media, siteUrl),
    ...(aggregate ? { aggregateRating: aggregate } : {}),
    ...(items.length
      ? {
          review: items.map((review) => ({
            "@type": "Review",
            url: absolute(`/reviews/${encodeURIComponent(review.id)}`, siteUrl),
            ...(review.title.trim() ? { name: review.title.trim() } : {}),
            ...(review.rating !== null ? { reviewRating: rating(review.rating) } : {}),
            author: author(review, siteUrl),
          })),
        }
      : {}),
  };
}
