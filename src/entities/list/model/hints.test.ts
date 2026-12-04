import assert from "node:assert/strict";
import { test } from "node:test";
import { formatHint, arrangeHint } from "./hints.ts";

test("formatHint объясняют формат одной строкой", () => {
  assert.equal(formatHint("tiers"), "Раскладываете по уровням S, A, B…");
  assert.equal(formatHint("ranked"), "Выстраиваете по местам от 1-го");
  assert.equal(formatHint("collection"), "Просто собираете любимое");
});

test("arrangeHint на пустой доске говорит, куда тащить", () => {
  assert.equal(arrangeHint("tiers", false), "Перетащите элементы в тиры");
  assert.equal(arrangeHint("ranked", false), "Перетащите элементы по местам");
  assert.equal(arrangeHint("collection", false), "Перетащите элементы в подборку");
});

test("arrangeHint после расстановки напоминает о публикации", () => {
  for (const format of ["tiers", "ranked", "collection"] as const) {
    assert.equal(
      arrangeHint(format, true),
      "Расстановку видите только вы, пока не опубликуете",
    );
  }
});
