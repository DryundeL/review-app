import assert from "node:assert/strict";
import { test } from "node:test";
import { ownerActionLayout, toggleVisibilityLabel } from "./ownerActionLayout.ts";

test("черновик: на виду редактирование и публикация", () => {
  assert.deepEqual(ownerActionLayout("draft"), {
    primary: ["edit", "publish"],
    more: ["copy", "delete"],
  });
});

test("опубликован: на виду редактирование и «Поделиться», остальное в меню", () => {
  assert.deepEqual(ownerActionLayout("published"), {
    primary: ["edit", "share"],
    more: ["toggleVisibility", "unpublish", "copy", "delete"],
  });
});

test("toggleVisibilityLabel", () => {
  assert.equal(toggleVisibilityLabel("public"), "Только по ссылке");
  assert.equal(toggleVisibilityLabel("unlisted"), "Показать всем");
});
