import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogPath, paginationItems, parseCatalogPage } from "./catalogPath.ts";

test("catalogPath: первая страница без параметра", () => {
  assert.equal(catalogPath(), "/catalog");
  assert.equal(catalogPath("movie"), "/catalog/movie");
  assert.equal(catalogPath("movie", undefined, 1), "/catalog/movie");
  assert.equal(
    catalogPath("anime_series", "slice-of-life", 3),
    "/catalog/anime_series/slice-of-life?page=3",
  );
});

test("parseCatalogPage принимает только одну запись номера", () => {
  assert.equal(parseCatalogPage(null), 1);
  assert.equal(parseCatalogPage("1"), 1);
  assert.equal(parseCatalogPage("27"), 27);
  for (const raw of ["", "0", "-1", "01", "+2", "2.0", "1e3", "abc", " 2", "99999"])
    assert.equal(parseCatalogPage(raw), null, raw);
});

test("paginationItems: края, соседи и пропуски", () => {
  assert.deepEqual(paginationItems(1, 1), [1]);
  assert.deepEqual(paginationItems(1, 7), [1, 2, "gap-end", 7]);
  assert.deepEqual(paginationItems(2, 3), [1, 2, 3]);
  assert.deepEqual(paginationItems(10, 21), [1, "gap-start", 9, 10, 11, "gap-end", 21]);
});
