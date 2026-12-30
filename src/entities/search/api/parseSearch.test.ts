import assert from "node:assert/strict";
import test from "node:test";
import {
  cosmetics,
  noCosmetics,
  pickCosmetics,
  unsafeCosmetics,
} from "../../../shared/lib/cosmeticFixtures.ts";
import { parseSearchText, parseSearchTrendsText } from "./parseSearch.ts";

test("parses media trends and strips unsafe poster urls", () => {
  const result = parseSearchTrendsText(
    JSON.stringify({
      tab: "media",
      items: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          title: "Title",
          type: "manga",
          posterUrl: "https://cdn.example/p.jpg",
          reviewsCount: 42,
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          title: "Bad poster",
          type: "anime_series",
          posterUrl: "javascript:alert(1)",
          reviewsCount: 1,
        },
      ],
    }),
  );
  assert.equal(result.tab, "media");
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0]?.posterUrl, "https://cdn.example/p.jpg");
  assert.equal(result.items[1]?.posterUrl, undefined);
});

test("parses unified search; empty sections default to []", () => {
  const result = parseSearchText(
    JSON.stringify({
      users: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          username: "ann",
          firstName: "Ann",
          followersCount: 12,
          isFollowing: true,
          photoUrl: "https://cdn.example/u.jpg",
        },
      ],
      reviews: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          title: "Обзор",
          authorId: "11111111-1111-4111-8111-111111111111",
          username: "ann",
          photoUrl: "javascript:alert(1)",
          mediaObject: {
            id: "33333333-3333-4333-8333-333333333333",
            title: "Title",
            type: "manga",
          },
          rating: 8,
        },
      ],
    }),
  );
  assert.equal(result.users[0]?.username, "ann");
  assert.equal(result.users[0]?.photoUrl, "https://cdn.example/u.jpg");
  assert.equal(result.reviews[0]?.photoUrl, undefined);
  assert.deepEqual(result.mediaObjects, []);
});

test("search review hit maps nested author cosmetics", () => {
  const result = parseSearchText(
    JSON.stringify({
      reviews: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          title: "Обзор",
          authorId: "11111111-1111-4111-8111-111111111111",
          author: {
            id: "11111111-1111-4111-8111-111111111111",
            username: "ann",
            photoUrl: "https://cdn.example/a.jpg",
            avatarFrame: "/storage/gemification/frame_gold.webp",
            backdrop: "/storage/gemification/list_dark.webp",
          },
          mediaObject: {
            id: "33333333-3333-4333-8333-333333333333",
            title: "Title",
            type: "manga",
          },
          rating: 8,
        },
      ],
    }),
  );

  assert.equal(result.reviews[0]?.username, "ann");
  assert.equal(result.reviews[0]?.photoUrl, "https://cdn.example/a.jpg");
  assert.equal(result.reviews[0]?.avatarFrame, "/storage/gemification/frame_gold.webp");
  assert.equal(result.reviews[0]?.backdrop, "/storage/gemification/list_dark.webp");
});

test("search preserves direct nested and flat cosmetic URLs without codes", () => {
  const item = {
    id: "11111111-1111-4111-8111-111111111111",
    authorId: "22222222-2222-4222-8222-222222222222",
    title: "Review",
    rating: 8,
    mediaObject: {
      id: "33333333-3333-4333-8333-333333333333",
      title: "Movie",
      type: "movie",
    },
    avatarFrame: "/storage/gemification/direct-frame.webp",
    backdrop: "/storage/gemification/direct-list.webp",
  };
  for (const review of [
    item,
    {
      ...item,
      avatarFrame: undefined,
      backdrop: undefined,
      author: {
        username: "ann",
        avatarFrame: item.avatarFrame,
        backdrop: item.backdrop,
      },
    },
  ]) {
    const result = parseSearchText(JSON.stringify({ reviews: [review] })).reviews[0];
    assert.equal(result?.avatarFrame, item.avatarFrame);
    assert.equal(result?.backdrop, item.backdrop);
  }
});

test("authors and reviews keep storage cosmetics and drop foreign ones", () => {
  const hits = (extra: object) => {
    const user = {
      id: "11111111-1111-4111-8111-111111111111",
      username: "ann",
      ...extra,
    };
    const review = {
      id: "22222222-2222-4222-8222-222222222222",
      authorId: user.id,
      title: "Review",
      rating: 8,
      mediaObject: {
        id: "33333333-3333-4333-8333-333333333333",
        title: "Movie",
        type: "movie",
      },
    };
    const result = parseSearchText(
      JSON.stringify({
        users: [user],
        reviews: [
          { ...review, ...extra },
          { ...review, author: { username: "ann", ...extra } },
        ],
      }),
    );
    const trends = parseSearchTrendsText(
      JSON.stringify({ tab: "authors", items: [user] }),
    );
    return [
      ...result.users,
      ...result.reviews,
      ...(trends.tab === "authors" ? trends.items : []),
    ];
  };
  assert.equal(hits(cosmetics).length, 4);
  for (const hit of hits(cosmetics)) assert.deepEqual(pickCosmetics(hit), cosmetics);
  for (const hit of hits(unsafeCosmetics))
    assert.deepEqual(pickCosmetics(hit), noCosmetics);
});

test("an uploaded avatar of a found person is kept", () => {
  const photoUrl = "/storage/images/11111111-1111-4111-8111-111111111111.webp";
  const result = parseSearchText(
    JSON.stringify({
      users: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          username: "ann",
          firstName: "Ann",
          followersCount: 0,
          isFollowing: false,
          photoUrl,
        },
      ],
      reviews: [],
    }),
  );
  assert.equal(result.users[0]?.photoUrl, photoUrl);
});
