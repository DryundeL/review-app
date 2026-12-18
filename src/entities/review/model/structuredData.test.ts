import assert from "node:assert/strict";
import { test } from "node:test";
import { mediaObjectJsonLd, reviewJsonLd } from "./structuredData.ts";
import type { CatalogMediaObject, RemoteReview } from "./remote.ts";

const site = "https://review-hub.ru";
const review: RemoteReview = {
  id: "r1",
  authorId: "a1",
  author: { id: "a1", username: "kuro", isFollowing: false },
  mediaObject: {
    id: "m1",
    title: "Матрица",
    type: "anime_series",
    originalTitle: "The Matrix",
    releaseYear: 1999,
    posterUrl: "javascript:alert(1)",
  },
  title: " Лучшее кино ",
  rating: 9,
  status: "published",
  hasSpoilers: true,
  likesCount: 0,
  dislikesCount: 0,
  viewsCount: 0,
  body: "<p>Финал: ||Нео выживает|| и всё.</p>",
};

test("reviewJsonLd: Review с оценкой, автором и произведением без спойлеров", () => {
  const data = reviewJsonLd(review, site);
  assert.equal(data["@type"], "Review");
  assert.equal(data.url, "https://review-hub.ru/reviews/r1");
  assert.equal(data.name, "Лучшее кино");
  assert.equal(data.reviewBody, "Финал: и всё.");
  assert.deepEqual(data.reviewRating, {
    "@type": "Rating",
    ratingValue: 9,
    bestRating: 10,
    worstRating: 1,
  });
  assert.deepEqual(data.author, {
    "@type": "Person",
    name: "kuro",
    url: "https://review-hub.ru/profiles/a1",
  });
  assert.deepEqual(data.itemReviewed, {
    "@type": "TVSeries",
    name: "Матрица",
    url: "https://review-hub.ru/media-objects/anime_series/m1",
    alternateName: "The Matrix",
    dateCreated: "1999",
  });
});

test("mediaObjectJsonLd: тип по виду произведения и только обзоры с автором", () => {
  const media: CatalogMediaObject = {
    id: "m2",
    title: "Берсерк",
    type: "manga",
    posterUrl: "https://cdn.example/p.webp",
    genres: ["Фэнтези"],
    countries: ["JP"],
    info: { genre: "Фэнтези", releaseYear: 1989, releaseStatus: "ongoing" },
  };
  const data = mediaObjectJsonLd(
    media,
    [review, { ...review, id: "r2", author: undefined }],
    site,
  );
  assert.equal(data["@type"], "ComicSeries");
  assert.equal(data.genre, "Фэнтези");
  assert.equal(data.dateCreated, "1989");
  assert.equal(data.image, "https://cdn.example/p.webp");
  assert.equal((data.review as unknown[]).length, 1);
  assert.equal("aggregateRating" in data, false);
  assert.equal("review" in mediaObjectJsonLd(media, [], site), false);
  assert.deepEqual(
    mediaObjectJsonLd({ ...media, genres: ["Фэнтези", "Драма"] }, [], site).genre,
    ["Фэнтези", "Драма"],
  );
});

test("mediaObjectJsonLd: aggregateRating по всем обзорам, только когда оценка видна", () => {
  const media: CatalogMediaObject = {
    id: "m3",
    title: "Ведьмак",
    type: "series",
    posterUrl: "",
    genres: [],
    countries: [],
    info: { genre: "", releaseStatus: "completed" },
    rating: { average: 7.7, count: 12 },
  };
  const data = mediaObjectJsonLd(media, [], site);
  assert.equal(data["@type"], "TVSeries");
  assert.deepEqual(data.aggregateRating, {
    "@type": "AggregateRating",
    ratingValue: 7.7,
    ratingCount: 12,
    bestRating: 10,
    worstRating: 1,
  });
  for (const rating of [
    undefined,
    { average: null, count: 0 },
    { average: 8, count: 0 },
  ]) {
    assert.equal(
      "aggregateRating" in mediaObjectJsonLd({ ...media, rating }, [], site),
      false,
    );
  }
});
