import assert from "node:assert/strict";
import { test } from "node:test";
import { activeSection, activeTab } from "./navSection.ts";

test("a section stays active on its nested pages", () => {
  for (const [path, section] of [
    ["/", "/"],
    ["/search", "/search"],
    ["/catalog", "/catalog"],
    ["/catalog/movie/drama", "/catalog"],
    ["/media-objects/movie/42", "/catalog"],
    ["/lists", "/lists"],
    ["/my-lists", "/lists"],
    ["/list-templates/a", "/lists"],
    ["/list-results/a/edit", "/lists"],
    ["/battles/new", "/battles"],
    ["/battles/a", "/battles"],
    ["/notifications", "/notifications"],
    ["/profile", "/profile"],
  ] as const)
    assert.equal(activeSection(path), section, path);
});

test("pages outside the menu and look-alike paths activate nothing", () => {
  for (const path of [
    "/reviews/a",
    "/profiles/a",
    "/settings",
    "/catalogue",
    "/battles-x",
  ])
    assert.equal(activeSection(path), null, path);
});

test("on the phone catalog, tops and battles live under search", () => {
  for (const path of ["/search", "/catalog/movie", "/my-lists", "/battles/a"])
    assert.equal(activeTab(path), "/search", path);
  assert.equal(activeTab("/"), "/");
  assert.equal(activeTab("/profile"), "/profile");
  assert.equal(activeTab("/reviews/a"), null);
});
