import assert from "node:assert/strict";
import test from "node:test";
import {
  cosmetics,
  noCosmetics,
  pickCosmetics,
  unsafeCosmetics,
} from "../../../shared/lib/cosmeticFixtures.ts";
import {
  parseFeedText,
  parseRemoteReview,
  parseRemoteReviewListText,
} from "./parseRemote.ts";

const authorId = "11111111-1111-4111-8111-111111111111";
const reviewId = "22222222-2222-4222-8222-222222222222";
const mediaId = "33333333-3333-4333-8333-333333333333";

const mediaObject = {
  id: mediaId,
  title: "Title",
  type: "manga",
};

const detailBase = {
  id: reviewId,
  authorId,
  mediaObject,
  title: "Обзор",
  rating: 8,
  hasSpoilers: false,
  likesCount: 0,
  dislikesCount: 0,
  viewsCount: 0,
  body: "<p>Текст</p>",
};

test("parseRemoteReview requires author like feed", () => {
  const review = parseRemoteReview({
    ...detailBase,
    author: {
      id: authorId,
      username: "ann",
      isFollowing: true,
      photoUrl: "https://cdn.example/a.jpg",
    },
    likesCount: 1,
    viewsCount: 3,
  });

  assert.deepEqual(review.author, {
    id: authorId,
    username: "ann",
    isFollowing: true,
    photoUrl: "https://cdn.example/a.jpg",
  });
  assert.equal(review.isFollowing, true);
  assert.equal(review.status, "published");
});

test("parseRemoteReview accepts missing status", () => {
  const review = parseRemoteReview({
    ...detailBase,
    author: { id: authorId, username: "ann" },
  });

  assert.equal(review.status, "published");
});

test("parseRemoteReview strips unsafe author.photoUrl", () => {
  const review = parseRemoteReview({
    ...detailBase,
    author: {
      id: authorId,
      username: "ann",
      photoUrl: "javascript:alert(1)",
    },
  });

  assert.equal(review.author.photoUrl, undefined);
});

test("parseRemoteReview defaults missing isFollowing to false", () => {
  const review = parseRemoteReview({
    ...detailBase,
    author: { id: authorId, username: "ann" },
  });

  assert.equal(review.author.isFollowing, false);
});

test("parseRemoteReview rejects payload without author", () => {
  assert.throws(() => parseRemoteReview({ ...detailBase }));
});

test("feed list maps author.isFollowing, photoUrl and cosmetics", () => {
  const list = parseRemoteReviewListText(
    JSON.stringify({
      items: [
        {
          id: reviewId,
          authorId,
          author: {
            id: authorId,
            username: "ann",
            isFollowing: false,
            photoUrl: "https://cdn.example/a.jpg",
            avatarFrame: "/storage/gemification/frame_gold.webp",
            backdrop: "/storage/gemification/list_dark.webp",
          },
          mediaObject,
          title: "Обзор",
          rating: 8,
          hasSpoilers: false,
          likesCount: 0,
          dislikesCount: 0,
          viewsCount: 0,
        },
      ],
      nextCursor: null,
    }),
  );

  assert.deepEqual(list.items[0]?.author, {
    id: authorId,
    username: "ann",
    isFollowing: false,
    photoUrl: "https://cdn.example/a.jpg",
    avatarFrame: "/storage/gemification/frame_gold.webp",
    backdrop: "/storage/gemification/list_dark.webp",
  });
});

test("parseRemoteReview strips invalid author cosmetics", () => {
  const review = parseRemoteReview({
    ...detailBase,
    author: {
      id: authorId,
      username: "ann",
      avatarFrame: "../evil",
      backdrop: "NOT_VALID",
    },
  });

  assert.equal(review.author.avatarFrame, undefined);
  assert.equal(review.author.backdrop, undefined);
});

test("parseRemoteReview maps viewerIsLike", () => {
  const review = parseRemoteReview({
    ...detailBase,
    author: { id: authorId, username: "ann" },
    viewerIsLike: true,
  });
  assert.equal(review.viewerIsLike, true);
});

test("catalog reads metadata from info and strips unsafe poster URLs", async () => {
  const { parseMediaObjectText } = await import("./parseRemote.ts");
  const media = parseMediaObjectText(
    JSON.stringify({
      ...mediaObject,
      releaseYear: 2001,
      info: { genre: "sci-fi", releaseYear: 1999, releaseStatus: "completed" },
      posterUrl: "javascript:alert(1)",
    }),
  );
  assert.deepEqual(media.info, {
    genre: "sci-fi",
    releaseYear: 1999,
    releaseStatus: "completed",
  });
  assert.equal(media.releaseYear, 1999);
  assert.equal(media.posterUrl, undefined);
});

test("catalog requires info and validates its bounds", async () => {
  const { parseMediaObjectText, parseMediaObjectsText } =
    await import("./parseRemote.ts");
  assert.throws(() => parseMediaObjectText(JSON.stringify(mediaObject)));
  for (const info of [
    { releaseStatus: "unknown" },
    { releaseStatus: "completed", releaseYear: 2101 },
    { releaseStatus: "completed", releaseYear: 1999.5 },
    { releaseStatus: "completed", genre: "x".repeat(101) },
  ])
    assert.throws(() => parseMediaObjectText(JSON.stringify({ ...mediaObject, info })));
  const items = parseMediaObjectsText(
    JSON.stringify({ items: [{ ...mediaObject, info: { releaseStatus: "announced" } }] }),
  );
  assert.equal(items[0]?.info.releaseStatus, "announced");
  assert.equal(items[0]?.releaseYear, undefined);
});

test("catalog reads genres, countries and type details", async () => {
  const { parseMediaObjectText } = await import("./parseRemote.ts");
  const media = parseMediaObjectText(
    JSON.stringify({
      ...mediaObject,
      type: "game",
      genres: ["Action RPG", "Souls-like", "action rpg", "", 5],
      countries: ["JP", "jp", "JPN", "US", "JP"],
      info: {
        releaseStatus: "completed",
        releaseYear: 2022,
        genre: "Action RPG",
        releaseDate: "2022-02-25",
        description: "Первая строка\nВторая строка",
        developers: ["FromSoftware"],
        platforms: ["pc", "ps5", "PS5", "<b>"],
        gameModes: ["single_player"],
        earlyAccess: true,
        unknownField: "dropped",
        links: [
          { kind: "steam", url: "https://store.steampowered.com/app/1245620/" },
          { kind: "steam", url: "https://store.steampowered.com/app/2/" },
          { kind: "official", url: "javascript:alert(1)" },
          { kind: "official", url: "http://example.com/" },
          { kind: "Bad Kind", url: "https://example.com/" },
          "https://example.com/",
        ],
      },
    }),
  );
  assert.deepEqual(media.genres, ["Action RPG", "Souls-like"]);
  assert.deepEqual(media.countries, ["JP", "US"]);
  assert.deepEqual(media.info, {
    releaseStatus: "completed",
    releaseYear: 2022,
    genre: "Action RPG",
    releaseDate: "2022-02-25",
    description: "Первая строка\nВторая строка",
    developers: ["FromSoftware"],
    platforms: ["pc", "ps5"],
    gameModes: ["single_player"],
    earlyAccess: true,
    links: [{ kind: "steam", url: "https://store.steampowered.com/app/1245620/" }],
  });
});

test("catalog details drop invalid values without failing the card", async () => {
  const { parseMediaObjectText } = await import("./parseRemote.ts");
  const media = parseMediaObjectText(
    JSON.stringify({
      ...mediaObject,
      genres: "not-an-array",
      countries: null,
      info: {
        releaseStatus: "ongoing",
        genre: "Сэйнэн",
        releaseDate: "2023-02-30",
        endDate: "soon",
        description: "x".repeat(5001),
        volumes: 1.5,
        chapters: -1,
        isbn13: "978-5-17",
        language: "RU",
        earlyAccess: false,
        authors: null,
        cast: Array.from({ length: 60 }, (_, i) => `Actor ${i}`),
      },
    }),
  );
  // Старый ответ без genres: первый жанр берётся из info.genre.
  assert.deepEqual(media.genres, ["Сэйнэн"]);
  assert.deepEqual(media.countries, []);
  assert.equal(media.info.cast?.length, 50);
  assert.deepEqual(Object.keys(media.info).sort(), ["cast", "genre", "releaseStatus"]);
});

test("top reviews preserves server order and viewer dislikes without blocks", async () => {
  const { parseTopReviewsText } = await import("./parseRemote.ts");
  const item = {
    ...detailBase,
    author: { id: authorId, username: "ann" },
    viewerIsLike: false,
  };
  const result = parseTopReviewsText(JSON.stringify({ items: [item] }));
  assert.equal(result.items[0]?.viewerIsLike, false);
  assert.equal("blocks" in result.items[0]!, false);
  assert.deepEqual(parseTopReviewsText('{"items":[]}').items, []);
  assert.throws(() =>
    parseTopReviewsText(JSON.stringify({ items: [{ ...item, status: "draft" }] })),
  );
  assert.throws(() =>
    parseTopReviewsText(JSON.stringify({ items: Array(6).fill(item) })),
  );
});

test("response bodies have no write-time length limit", () => {
  const body = "😀".repeat(1000);
  const review = parseRemoteReview({
    ...detailBase,
    author: { id: authorId, username: "ann" },
    body,
  });
  assert.equal(review.body, body);
});

test("author cosmetics use direct URLs independently of item codes", () => {
  const review = parseRemoteReview({
    ...detailBase,
    author: {
      id: authorId,
      username: "ann",
      avatarFrame: "/storage/gemification/custom-frame.webp",
      backdrop: "/storage/gemification/custom-list.webp",
    },
  });
  assert.equal(review.author.avatarFrame, "/storage/gemification/custom-frame.webp");
  assert.equal(review.author.backdrop, "/storage/gemification/custom-list.webp");
});

test("editor parser accepts the editor contract without author or public counters", async () => {
  const { parseReviewEditorText } = await import("./parseRemote.ts");
  const input = {
    id: reviewId,
    mediaObject,
    title: "",
    rating: null,
    body: "",
    status: "draft",
    revision: 3,
    hasUnpublishedChanges: false,
  };
  assert.deepEqual(parseReviewEditorText(JSON.stringify(input)), input);
  for (const revision of [-1, 1.2, "3"])
    assert.throws(() => parseReviewEditorText(JSON.stringify({ ...input, revision })));
});
test("own list retains empty title, null rating and unpublished changes", () => {
  const result = parseRemoteReviewListText(
    JSON.stringify({
      items: [
        {
          ...detailBase,
          title: "",
          rating: null,
          status: "draft",
          hasUnpublishedChanges: true,
        },
      ],
    }),
  );
  assert.equal(result.items[0].rating, null);
  assert.equal(result.items[0].hasUnpublishedChanges, true);
});

const listId = "44444444-4444-4444-8444-444444444444";

const feedAuthor = { id: authorId, username: "ann", isFollowing: true };

const feedList = {
  kind: "list",
  id: listId,
  authorId,
  author: feedAuthor,
  title: "Мой топ",
  likesCount: 2,
  dislikesCount: 1,
  viewsCount: 5,
  hasSpoilers: false,
  viewerIsLike: true,
  list: {
    typeCode: "manga",
    format: "tiers",
    coverUrl: "https://cdn.example/c.jpg",
    templateTitle: "Сэйнэн",
  },
};

test("parseFeedText mixes reviews and list results by kind", () => {
  const page = parseFeedText(
    JSON.stringify({
      items: [{ ...detailBase, kind: "review", author: feedAuthor }, feedList],
      nextCursor: "abc",
    }),
  );
  assert.equal(page.nextCursor, "abc");
  assert.equal(page.items.length, 2);
  assert.equal(page.items[0].kind, "review");
  const list = page.items[1];
  assert.equal(list.kind, "list");
  if (list.kind !== "list") return;
  assert.deepEqual(list.list, {
    id: listId,
    authorId,
    author: { id: authorId, username: "ann", isFollowing: true },
    title: "Мой топ",
    typeCode: "manga",
    format: "tiers",
    coverUrl: "https://cdn.example/c.jpg",
    templateTitle: "Сэйнэн",
    likesCount: 2,
    dislikesCount: 1,
    viewsCount: 5,
    viewerIsLike: true,
  });
});

test("parseFeedText treats items without kind as reviews", () => {
  const page = parseFeedText(JSON.stringify({ items: [detailBase], nextCursor: null }));
  assert.equal(page.items[0].kind, "review");
  assert.equal(page.nextCursor, null);
});

test("parseFeedText skips unknown kinds", () => {
  const page = parseFeedText(
    JSON.stringify({ items: [{ kind: "poll", id: listId }, feedList] }),
  );
  assert.deepEqual(
    page.items.map((item) => item.kind),
    ["list"],
  );
});

test("parseFeedText drops unsafe cover and rejects broken list items", () => {
  const page = parseFeedText(
    JSON.stringify({
      items: [
        { ...feedList, list: { ...feedList.list, coverUrl: "javascript:alert(1)" } },
      ],
    }),
  );
  const item = page.items[0];
  assert.ok(item.kind === "list" && item.list.coverUrl === undefined);

  assert.throws(() =>
    parseFeedText(
      JSON.stringify({ items: [{ ...feedList, list: { format: "tiers" } }] }),
    ),
  );
  assert.throws(() =>
    parseFeedText(JSON.stringify({ items: [{ ...feedList, author: undefined }] })),
  );
});

test("commentsCount is passed through and hidden when absent or invalid", () => {
  const author = { id: authorId, username: "ann" };
  assert.equal(
    parseRemoteReview({ ...detailBase, author, commentsCount: 4 }).commentsCount,
    4,
  );
  assert.equal(parseRemoteReview({ ...detailBase, author }).commentsCount, undefined);

  const list = parseRemoteReviewListText(
    JSON.stringify({
      items: [
        { ...detailBase, commentsCount: 0 },
        { ...detailBase, commentsCount: null },
        { ...detailBase, commentsCount: -1 },
      ],
    }),
  );
  assert.deepEqual(
    list.items.map((item) => item.commentsCount),
    [0, undefined, undefined],
  );

  const feed = parseFeedText(
    JSON.stringify({ items: [{ ...detailBase, author, commentsCount: 2 }] }),
  );
  const item = feed.items[0];
  assert.ok(item?.kind === "review" && item.review.commentsCount === 2);
});

test("media rating summary is rounded and sanitized", async () => {
  const { parseMediaObjectText, parseMediaObjectsText } =
    await import("./parseRemote.ts");
  const base = { ...mediaObject, info: { releaseStatus: "completed" } };
  const parse = (extra: object) =>
    parseMediaObjectText(JSON.stringify({ ...base, ...extra })).rating;

  assert.deepEqual(parse({ averageRating: 7.846, ratingsCount: 13 }), {
    average: 7.8,
    count: 13,
  });
  assert.deepEqual(parse({ averageRating: null, ratingsCount: 0 }), {
    average: null,
    count: 0,
  });
  assert.deepEqual(parse({ averageRating: 11, ratingsCount: 2 }), {
    average: null,
    count: 2,
  });
  assert.equal(parse({}), undefined);
  assert.equal(parse({ averageRating: 8, ratingsCount: -1 }), undefined);
  // Список каталога без сводки остаётся прежним.
  assert.equal(parseMediaObjectsText(JSON.stringify([base]))[0]?.rating, undefined);
});

test("feed list card passes commentsCount through", () => {
  const parse = (extra: object) => {
    const item = parseFeedText(JSON.stringify({ items: [{ ...feedList, ...extra }] }))
      .items[0];
    assert.ok(item?.kind === "list");
    return item.list.commentsCount;
  };
  assert.equal(parse({ commentsCount: 3 }), 3);
  assert.equal(parse({}), undefined);
  assert.equal(parse({ commentsCount: -2 }), undefined);
});

test("parseFeedText reads battles: question from title, results only when present", () => {
  const option = (n: number, extra: object = {}) => ({
    id: `44444444-4444-4444-8444-44444444444${n}`,
    title: `Вариант ${n}`,
    imageUrl: "/storage/images/a.webp",
    ...extra,
  });
  const feedBattle = {
    kind: "battle",
    id: listId,
    authorId,
    author: { ...feedAuthor, backdrop: "/storage/shop/b.webp" },
    title: "Что лучше?",
    likesCount: 0,
    dislikesCount: 0,
    viewsCount: 0,
    commentsCount: 0,
    battle: { votesCount: 3, options: [option(1), option(2)] },
  };
  const parse = (item: object) =>
    parseFeedText(JSON.stringify({ items: [item] })).items[0];

  const guest = parse(feedBattle);
  assert.ok(guest?.kind === "battle");
  assert.equal(guest.battle.question, "Что лучше?");
  assert.equal(guest.battle.author.backdrop, "/storage/shop/b.webp");
  assert.equal(guest.battle.votesCount, 3);
  assert.equal(guest.battle.options[0]?.votesCount, undefined);

  const voter = parse({
    ...feedBattle,
    battle: {
      votesCount: 3,
      viewerOptionId: option(1).id,
      options: [option(1, { votesCount: 3 }), option(2, { votesCount: 0 })],
    },
  });
  assert.ok(voter?.kind === "battle");
  assert.equal(voter.battle.viewerOptionId, option(1).id);
  assert.equal(voter.battle.options[1]?.votesCount, 0);

  const finished = parse({
    ...feedBattle,
    battle: {
      votesCount: 0,
      options: Array.from({ length: 8 }, (_, i) => option(i, { votesCount: 0 })),
      endsAt: "2026-12-31T10:00:00Z",
      ended: true,
    },
  });
  assert.ok(finished?.kind === "battle");
  assert.equal(finished.battle.options.length, 8);
  assert.equal(finished.battle.ended, true);
  assert.equal(finished.battle.endsAt, "2026-12-31T10:00:00Z");
  assert.equal(guest.battle.ended, false);

  assert.throws(() => parse({ ...feedBattle, battle: undefined }));
});

test("author nameplate and badge keep storage images and drop foreign ones", () => {
  const author = (extra: object) =>
    parseRemoteReview({
      ...detailBase,
      author: { id: authorId, username: "ann", ...extra },
    }).author;
  assert.deepEqual(pickCosmetics(author(cosmetics)), cosmetics);
  assert.deepEqual(pickCosmetics(author(unsafeCosmetics)), noCosmetics);
});

test("an uploaded avatar of a review's author is kept", () => {
  const photoUrl = "/storage/images/11111111-1111-4111-8111-111111111111.webp";
  const review = parseRemoteReview({
    ...detailBase,
    author: { id: authorId, username: "ann", photoUrl },
  });
  assert.equal(review.author.photoUrl, photoUrl);
});
