import assert from "node:assert/strict";
import test from "node:test";
import {
  parseCommentText,
  parseCommentsText,
  normalizeCommentBody,
  mergeComments,
  replaceComment,
} from "./parseComments.ts";
const id = "11111111-1111-4111-8111-111111111111";
const comment = {
  id,
  reviewId: id,
  parentId: null,
  author: { id, username: "reader", photoUrl: "javascript:alert(1)" },
  body: "<b>Обычный текст</b>",
  createdAt: "2026-11-14T05:00:00Z",
  hasReplies: true,
};
test("comments preserve literal text and discard unsafe avatar URLs", () => {
  const parsed = parseCommentText(JSON.stringify(comment));
  assert.equal(parsed.body, comment.body);
  assert.equal(parsed.author.photoUrl, undefined);
  assert.equal(parsed.hasReplies, true);
});
test("comments validate page shape and opaque cursor", () => {
  assert.deepEqual(
    parseCommentsText(JSON.stringify({ items: [comment], nextCursor: "a+/=" }))
      .nextCursor,
    "a+/=",
  );
  assert.throws(() => parseCommentsText('{"items":[],"nextCursor":42}'));
  assert.throws(() => parseCommentText(JSON.stringify({ ...comment, parentId: "bad" })));
});
test("comment length counts Unicode code points after trimming", () => {
  assert.equal(normalizeCommentBody(`  ${"😀".repeat(2000)}  `), "😀".repeat(2000));
  assert.throws(() => normalizeCommentBody("😀".repeat(2001)));
  assert.throws(() => normalizeCommentBody(" \n "));
});
test("comment pages merge by id while preserving oldest-first order", () => {
  const first = parseCommentText(JSON.stringify(comment));
  const next = { ...first, id: "22222222-2222-4222-8222-222222222222" };
  assert.deepEqual(
    mergeComments([[first], [first, next]]).map((item) => item.id),
    [id, next.id],
  );
});

test("list result comments: resultId and omitted nextCursor on the last page", () => {
  const page = parseCommentsText(
    JSON.stringify({ items: [{ ...comment, reviewId: undefined, resultId: id }] }),
  );
  assert.equal(page.nextCursor, null);
  assert.equal(page.items[0].resultId, id);
});

test("editedAt is null when absent and parsed when present", () => {
  assert.equal(parseCommentText(JSON.stringify(comment)).editedAt, null);
  const edited = parseCommentText(
    JSON.stringify({ ...comment, editedAt: "2026-12-06T10:15:00.654321Z" }),
  );
  assert.equal(edited.editedAt, "2026-12-06T10:15:00.654321Z");
  assert.throws(() =>
    parseCommentText(JSON.stringify({ ...comment, editedAt: "вчера" })),
  );
});

test("replaceComment swaps an item by id and keeps order", () => {
  const first = parseCommentText(JSON.stringify(comment));
  const next = { ...first, id: "22222222-2222-4222-8222-222222222222" };
  const edited = { ...first, body: "Новый текст", editedAt: "2026-12-06T10:15:00Z" };
  assert.deepEqual(replaceComment([first, next], edited), [edited, next]);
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

test("comment author cosmetics keep storage images and drop foreign ones", () => {
  const author = (extra: object) =>
    parseCommentText(
      JSON.stringify({ ...comment, author: { ...comment.author, ...extra } }),
    ).author;
  assert.deepEqual(pickCosmetics(author(cosmetics)), cosmetics);
  assert.deepEqual(pickCosmetics(author(unsafeCosmetics)), noCosmetics);
});
