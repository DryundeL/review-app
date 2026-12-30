import assert from "node:assert/strict";
import test from "node:test";
import { isBilingualPath, localizedPath, splitLocalePath } from "./localePath.ts";

test("splitLocalePath: префикс /en задаёт английский и снимается с пути", () => {
  assert.deepEqual(splitLocalePath("/en"), { locale: "en", path: "/" });
  assert.deepEqual(splitLocalePath("/en/"), { locale: "en", path: "/" });
  assert.deepEqual(splitLocalePath("/en/reviews/x"), {
    locale: "en",
    path: "/reviews/x",
  });
  assert.deepEqual(splitLocalePath("/"), { locale: null, path: "/" });
  assert.deepEqual(splitLocalePath("/reviews/x"), { locale: null, path: "/reviews/x" });
  // Только целый сегмент: /english — обычный путь.
  assert.deepEqual(splitLocalePath("/english"), { locale: null, path: "/english" });
  assert.deepEqual(splitLocalePath("/EN/x"), { locale: null, path: "/EN/x" });
});

test("localizedPath: русский без префикса, английский под /en", () => {
  assert.equal(localizedPath("/", "ru"), "/");
  assert.equal(localizedPath("/lists", "ru"), "/lists");
  assert.equal(localizedPath("/", "en"), "/en");
  assert.equal(
    localizedPath("/media-objects/movie/x", "en"),
    "/en/media-objects/movie/x",
  );
});

test("isBilingualPath: на английском индексируются только страницы с английским контентом", () => {
  for (const path of ["/", "/lists", "/ultimate", "/media-objects/movie/x"])
    assert.equal(isBilingualPath(path), true, path);
  for (const path of [
    "/reviews/x",
    "/profiles/x",
    "/list-results/x",
    "/list-templates/x",
    "/search",
    "/settings",
    "/media-objects/x",
  ])
    assert.equal(isBilingualPath(path), false, path);
});
