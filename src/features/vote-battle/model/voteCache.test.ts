import assert from "node:assert/strict";
import { test } from "node:test";
import type { Battle } from "../../../entities/battle/model/types.ts";
import type { FeedItem } from "../../../entities/review/model/remote.ts";
import { replaceInBattlePages, replaceInFeed } from "./voteCache.ts";

const battle = (id: string, votesCount: number): Battle => ({
  id,
  question: "Что лучше?",
  author: { id: "author", username: "ann" },
  votesCount,
  options: [
    { id: "a", title: "А" },
    { id: "b", title: "Б" },
  ],
  ended: false,
  createdAt: "2026-12-25T10:00:00Z",
});
const voted: Battle = {
  ...battle("1", 6),
  viewerOptionId: "a",
  options: [
    { id: "a", title: "А", votesCount: 4 },
    { id: "b", title: "Б", votesCount: 2 },
  ],
};

test("the voted battle is replaced on its page, others stay the same", () => {
  const other = battle("2", 1);
  const data = {
    pages: [
      { items: [other], nextCursor: "c" },
      { items: [battle("1", 5)], nextCursor: null },
    ],
    pageParams: [undefined, "c"],
  };
  const next = replaceInBattlePages(data, voted);
  assert.equal(next?.pages[0]?.items[0], other);
  assert.equal(next?.pages[1]?.items[0], voted);
  assert.deepEqual(next?.pageParams, data.pageParams);
});

test("the feed keeps its richer author after a vote", () => {
  const author = {
    id: "author",
    username: "ann",
    isFollowing: true,
    backdrop: "/storage/b.webp",
  };
  const { id, question, votesCount, options, ended } = battle("1", 5);
  const item: FeedItem = {
    kind: "battle",
    battle: { id, question, votesCount, options, ended, authorId: author.id, author },
  };
  const data = { pages: [{ items: [item], nextCursor: null }], pageParams: [undefined] };
  const result = replaceInFeed(data, voted)?.pages[0]?.items[0];
  assert.ok(result?.kind === "battle");
  assert.equal(result.battle.author, author);
  assert.equal(result.battle.viewerOptionId, "a");
  assert.equal(result.battle.votesCount, 6);
  assert.equal(result.battle.options, voted.options);

  const endsAt = "2026-12-31T10:00:00Z";
  const done = replaceInFeed(data, { ...voted, endsAt, ended: true })?.pages[0]?.items[0];
  assert.ok(done?.kind === "battle");
  assert.equal(done.battle.ended, true);
  assert.equal(done.battle.endsAt, endsAt);
});

test("caches without the battle are left untouched", () => {
  const pages = [{ items: [battle("2", 1)], nextCursor: null }];
  assert.equal(
    replaceInBattlePages({ pages, pageParams: [undefined] }, voted),
    undefined,
  );
  assert.equal(replaceInBattlePages(undefined, voted), undefined);
  assert.equal(replaceInFeed({ pages: [], pageParams: [] }, voted), undefined);
});
