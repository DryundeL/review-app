import assert from "node:assert/strict";
import test from "node:test";
import {
  parseEntryText,
  parseLibraryPageText,
  parseSavedEntryText,
} from "./parseLibrary.ts";

const entry = {
  status: "in_progress",
  progress: 7,
  progressTotal: 12,
  progressUnit: "episodes",
  rating: 8,
  reviewRating: null,
  reviewId: null,
  startedAt: "2026-12-22T10:00:00Z",
  completedAt: null,
  updatedAt: "2026-12-22T18:30:00Z",
};

test("запись: полная и отсутствующая", () => {
  assert.deepEqual(parseEntryText(JSON.stringify({ entry })), entry);
  assert.equal(parseEntryText('{"entry":null}'), null);
});

test("битая запись отклоняется", () => {
  for (const patch of [
    { status: "watching" },
    { progress: -1 },
    { rating: 11 },
    { updatedAt: "not a date" },
    { reviewId: "../settings" },
  ])
    assert.throws(() =>
      parseEntryText(JSON.stringify({ entry: { ...entry, ...patch } })),
    );
  assert.throws(() => parseEntryText("{}"));
  assert.throws(() => parseEntryText("<html>"));
  assert.throws(() => parseSavedEntryText('{"entry":null}'));
});

test("страница: счётчики, небезопасный постер и неизвестный тип", () => {
  const media = {
    id: "22222222-2222-4222-8222-222222222222",
    type: "anime_series",
    title: "Фрирен",
    originalTitle: "Sousou no Frieren",
    posterUrl: "https://example.com/poster.webp",
  };
  const page = parseLibraryPageText(
    JSON.stringify({
      items: [
        { mediaObject: media, entry },
        {
          mediaObject: {
            ...media,
            originalTitle: undefined,
            posterUrl: "javascript:alert(1)",
          },
          entry,
        },
        { mediaObject: { ...media, type: "podcast" }, entry },
      ],
      total: 3,
      statusCounts: { planned: 1, inProgress: 3, completed: 5, dropped: 0 },
    }),
  );
  assert.equal(page.items.length, 2);
  assert.deepEqual(page.items[0], { mediaObject: media, entry });
  assert.equal("posterUrl" in page.items[1]!.mediaObject, false);
  assert.equal("originalTitle" in page.items[1]!.mediaObject, false);
  assert.equal(page.total, 3);
  assert.deepEqual(page.statusCounts, {
    planned: 1,
    in_progress: 3,
    completed: 5,
    dropped: 0,
  });
  assert.throws(() => parseLibraryPageText('{"items":[],"total":0}'));
});
