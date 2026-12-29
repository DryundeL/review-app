import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "../../../shared/api/errors.ts";
import { parseBattlePageText, parseBattleText } from "./parseBattles.ts";

const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;

const catalogOption = {
  id: id(1),
  title: "Берсерк",
  imageUrl: "https://cdn.example/berserk.jpg",
  mediaObjectType: "manga",
  mediaObjectId: id(10),
};
const ownOption = { id: id(2), title: "Своё", imageUrl: "/storage/images/a.webp" };
const battle = {
  id: id(3),
  question: "Что лучше?",
  author: { id: id(4), username: "ann", photoUrl: "https://cdn.example/a.jpg" },
  votesCount: 5,
  options: [catalogOption, ownOption],
  createdAt: "2026-12-25T10:00:00Z",
};
const parse = (value: unknown) => parseBattleText(JSON.stringify(value));

test("a guest view has no results and no zeros instead of them", () => {
  const parsed = parse(battle);
  assert.deepEqual(parsed.options, [
    {
      id: id(1),
      title: "Берсерк",
      imageUrl: "https://cdn.example/berserk.jpg",
      mediaObject: { type: "manga", id: id(10) },
    },
    { id: id(2), title: "Своё", imageUrl: "/storage/images/a.webp" },
  ]);
  assert.equal(parsed.votesCount, 5);
  assert.equal("viewerOptionId" in parsed, false);
  assert.equal("moderation" in parsed, false);
});

test("a voter view keeps counts, including zero", () => {
  const parsed = parse({
    ...battle,
    viewerOptionId: id(1),
    moderation: "hidden",
    options: [
      { ...catalogOption, votesCount: 5 },
      { ...ownOption, votesCount: 0 },
    ],
  });
  assert.equal(parsed.viewerOptionId, id(1));
  assert.equal(parsed.moderation, "hidden");
  assert.deepEqual(
    parsed.options.map((option) => option.votesCount),
    [5, 0],
  );
});

test("unsafe images and unknown media types are dropped, the option stays", () => {
  const [first, second] = parse({
    ...battle,
    options: [
      { ...catalogOption, imageUrl: "javascript:alert(1)", mediaObjectType: "podcast" },
      { ...ownOption, imageUrl: "/storage/../secret" },
    ],
  }).options;
  assert.deepEqual(first, { id: id(1), title: "Берсерк" });
  assert.deepEqual(second, { id: id(2), title: "Своё" });
});

test("broken payloads are rejected", () => {
  for (const value of [
    { ...battle, options: [ownOption] },
    { ...battle, votesCount: -1 },
    { ...battle, id: "x" },
  ])
    assert.throws(() => parse(value), ApiError);
  assert.throws(() => parseBattleText("<html>"), ApiError);
});

test("a page without nextCursor is the last one", () => {
  const page = (extra: object) =>
    parseBattlePageText(JSON.stringify({ items: [battle], ...extra })).nextCursor;
  assert.equal(page({}), null);
  assert.equal(page({ nextCursor: "abc" }), "abc");
});

const cosmetics = {
  avatarFrame: "/storage/gamification/ultimate_emerald_frame.webp",
  nameplate: "/storage/gamification/ultimate_emerald_nameplate.webp",
  badge: "/storage/gamification/badge_movie.webp",
};
const unsafeCosmetics = {
  avatarFrame: "//evil.test/a.webp",
  nameplate: "//evil.test/a.webp",
  badge: "//evil.test/a.webp",
};
const pickCosmetics = (author?: {
  avatarFrame?: string;
  nameplate?: string;
  badge?: string;
}) => ({
  avatarFrame: author?.avatarFrame,
  nameplate: author?.nameplate,
  badge: author?.badge,
});
const noCosmetics = { avatarFrame: undefined, nameplate: undefined, badge: undefined };

test("author cosmetics keep storage images and drop foreign ones", () => {
  const author = (extra: object) =>
    parse({ ...battle, author: { ...battle.author, ...extra } }).author;
  assert.deepEqual(pickCosmetics(author(cosmetics)), cosmetics);
  assert.deepEqual(pickCosmetics(author(unsafeCosmetics)), noCosmetics);
});
