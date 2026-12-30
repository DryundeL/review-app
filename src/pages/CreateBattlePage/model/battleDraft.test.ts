import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isDraftDirty,
  isDraftReady,
  maxOptions,
  newDraft,
  optionFromCatalog,
  toBattleInput,
  type BattleDraft,
} from "./battleDraft.ts";

const hit = {
  id: "m1",
  type: "manga",
  title: "Берсерк",
  posterUrl: "https://cdn.example/b.jpg",
} as const;
const own = { key: "b", title: " Своё ", imageId: "i1", imageUrl: "/storage/i.webp" };
const ready: BattleDraft = {
  question: " Что лучше? ",
  options: [optionFromCatalog("a", hit), own],
  durationDays: null,
};

test("a new draft is neither dirty nor ready", () => {
  assert.equal(isDraftDirty(newDraft()), false);
  assert.equal(isDraftReady(newDraft()), false);
  assert.equal(isDraftDirty({ ...newDraft(), question: "?" }), true);
});

test("a battle is ready only with a question, titles and images", () => {
  assert.equal(isDraftReady(ready), true);
  const [first] = ready.options;
  for (const draft of [
    { ...ready, question: "  " },
    { ...ready, question: "я".repeat(151) },
    { ...ready, options: [first!] },
    { ...ready, options: [first!, { ...own, title: " " }] },
    { ...ready, options: [first!, { ...own, imageUrl: undefined }] },
    {
      ...ready,
      options: [optionFromCatalog("a", { ...hit, posterUrl: undefined }), own],
    },
  ])
    assert.equal(isDraftReady(draft), false);
});

test("an emoji counts as one character, like on the server", () => {
  assert.equal(isDraftReady({ ...ready, question: "🔥".repeat(150) }), true);
});

test("a catalog option sends only what the author replaced", () => {
  assert.deepEqual(toBattleInput(ready), {
    question: "Что лучше?",
    options: [
      { mediaObjectType: "manga", mediaObjectId: "m1" },
      { title: "Своё", imageId: "i1" },
    ],
  });
  const changed = { ...ready.options[0]!, title: "Берсерк\tKentaro", imageId: "i2" };
  assert.deepEqual(toBattleInput({ ...ready, options: [changed, own] }).options[0], {
    mediaObjectType: "manga",
    mediaObjectId: "m1",
    title: "Берсерк Kentaro",
    imageId: "i2",
  });
});

test("a long catalog title is cut to the limit and sent explicitly", () => {
  const long = optionFromCatalog("a", { ...hit, title: "а".repeat(200) });
  const [input] = toBattleInput({ ...ready, options: [long, own] }).options;
  assert.equal(input?.title?.length, 150);
});

test("8 options at most, 4 for a person known to have no subscription", () => {
  const draft = (n: number) => ({
    ...ready,
    options: Array.from({ length: n }, (_, i) => ({ ...own, key: String(i) })),
  });
  assert.equal(isDraftReady(draft(8)), true);
  assert.equal(isDraftReady(draft(9)), false);
  assert.equal(maxOptions(false), 8);
  assert.equal(maxOptions(true), 4);
});

test("the end is sent only when it is chosen", () => {
  assert.equal("durationDays" in toBattleInput(ready), false);
  assert.equal(toBattleInput({ ...ready, durationDays: 3 }).durationDays, 3);
  assert.equal(isDraftDirty({ ...newDraft(), durationDays: 1 }), true);
});
