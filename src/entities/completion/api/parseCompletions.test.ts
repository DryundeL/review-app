import assert from "node:assert/strict";
import test from "node:test";
import { completionLabel, completionVerb } from "../model/label.ts";
import { parseCompletionListText, parseCompletionStateText } from "./parseCompletions.ts";

test("состояние отметки: с датой и без", () => {
  assert.deepEqual(
    parseCompletionStateText('{"completed":true,"completedAt":"2026-12-17T10:00:00Z"}'),
    { completed: true, completedAt: "2026-12-17T10:00:00Z" },
  );
  assert.deepEqual(parseCompletionStateText('{"completed":false}'), {
    completed: false,
  });
});

test("битое состояние отклоняется", () => {
  assert.throws(() => parseCompletionStateText('{"completed":true}'));
  assert.throws(() => parseCompletionStateText('{"completed":"yes"}'));
  assert.throws(() =>
    parseCompletionStateText('{"completed":true,"completedAt":"not a date"}'),
  );
  assert.throws(() => parseCompletionStateText("<html>"));
});

test("список: необязательные поля, небезопасный постер и неизвестный тип", () => {
  const list = parseCompletionListText(
    JSON.stringify({
      items: [
        {
          mediaObject: {
            id: "22222222-2222-4222-8222-222222222222",
            type: "game",
            title: "Disco Elysium",
            originalTitle: "Disco Elysium",
            posterUrl: "https://example.com/poster.webp",
          },
          completedAt: "2026-12-17T10:00:00Z",
        },
        {
          mediaObject: {
            id: "33333333-3333-4333-8333-333333333333",
            type: "manga",
            title: "Берсерк",
            posterUrl: "javascript:alert(1)",
          },
          completedAt: "2026-12-16T10:00:00Z",
        },
        {
          mediaObject: {
            id: "44444444-4444-4444-8444-444444444444",
            type: "podcast",
            title: "Unknown",
          },
          completedAt: "2026-12-15T10:00:00Z",
        },
      ],
      total: 3,
    }),
  );
  assert.equal(list.total, 3);
  assert.equal(list.items.length, 2);
  assert.equal(list.items[0]?.mediaObject.posterUrl, "https://example.com/poster.webp");
  assert.equal(list.items[1]?.mediaObject.posterUrl, undefined);
  assert.equal("originalTitle" in (list.items[1]?.mediaObject ?? {}), false);
});

test("список без items или total отклоняется", () => {
  assert.throws(() => parseCompletionListText('{"items":[]}'));
  assert.throws(() => parseCompletionListText('{"total":1}'));
});

test("глагол отметки по типу произведения", () => {
  for (const type of [
    "book",
    "light_novel",
    "manga",
    "manhwa",
    "manhua",
    "comic",
  ] as const)
    assert.equal(completionVerb(type), "read");
  assert.equal(completionVerb("game"), "played");
  for (const type of [
    "movie",
    "series",
    "anime_series",
    "dorama",
    "cartoon_movie",
  ] as const)
    assert.equal(completionVerb(type), "watched");
  assert.equal(completionLabel("game"), "Сыграл");
  assert.equal(completionLabel("book"), "Прочитал");
  assert.equal(completionLabel("movie"), "Посмотрел");
});
