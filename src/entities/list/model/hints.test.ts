import assert from "node:assert/strict";
import { test } from "node:test";
import { FORMAT_HINTS, arrangeHint } from "./hints.ts";

test("FORMAT_HINTS объясняют формат одной строкой", () => {
  assert.deepEqual(FORMAT_HINTS, {
    tiers: "Раскладываете по уровням S, A, B…",
    ranked: "Выстраиваете по местам от 1-го",
    collection: "Просто собираете любимое",
  });
});

test("arrangeHint на пустой доске говорит, куда тащить", () => {
  assert.equal(arrangeHint("tiers", false), "Перетащите элементы в тиры");
  assert.equal(arrangeHint("ranked", false), "Перетащите элементы по местам");
  assert.equal(arrangeHint("collection", false), "Перетащите элементы в подборку");
});

test("arrangeHint после расстановки напоминает о публикации", () => {
  for (const format of ["tiers", "ranked", "collection"] as const) {
    assert.equal(arrangeHint(format, true), "Расстановку видите только вы, пока не опубликуете");
  }
});
