import assert from "node:assert/strict";
import test from "node:test";
import { isClientOnlyPath, isPublicPath, requiresLogin } from "./publicRoutes.ts";

test("only guest-readable pages are public", () => {
  for (const path of [
    "/",
    "/search",
    "/reviews/id",
    "/media-objects/movie/id",
    "/profiles/id",
    "/catalog",
    "/catalog/movie",
    "/catalog/movie/slice-of-life",
    "/lists",
    "/list-templates/2f1c8f0e-6a5c-4a52-9a52-0d2f6f2f7a11",
    "/list-results/2f1c8f0e-6a5c-4a52-9a52-0d2f6f2f7a11",
    "/battles",
    "/battles/2f1c8f0e-6a5c-4a52-9a52-0d2f6f2f7a11",
    "/battles/newest",
  ]) {
    assert.equal(isPublicPath(path), true, path);
  }
  for (const path of [
    "/profile",
    "/settings",
    "/ultimate",
    "/notifications",
    "/reviews/id/edit",
    "/profiles/id/followers",
    "/unknown",
    "/my-lists",
    "/list-templates/x/edit",
    "/list-results/x/edit",
    "/lists/extra",
    "/battles/new",
    "/battles/",
    "/battles/id/extra",
    "/catalog/",
    "/catalog/movie/drama/extra",
    "/media-objects/id",
    "/media-objects/movie/id/extra",
  ]) {
    assert.equal(isPublicPath(path), false, path);
  }
});

test("client-only authentication does not swallow unknown-page 404", () => {
  for (const path of [
    "/profile",
    "/settings",
    "/notifications",
    "/create",
    "/achievements",
    "/shop",
    "/ultimate",
    "/reviews/id/edit",
    "/my-lists",
    "/list-templates/x/edit",
    "/list-results/x/edit",
    "/battles/new",
  ])
    assert.equal(isClientOnlyPath(path), true);
  for (const path of [
    "/",
    "/unknown",
    "/ultimate/extra",
    "/reviews/id",
    "/profiles/id",
    "/lists",
    "/list-templates/id",
    "/battles",
    "/battles/id",
  ])
    assert.equal(isClientOnlyPath(path), false);
});

test("a guest reads about the subscription without signing in", () => {
  assert.equal(requiresLogin("/ultimate"), false);
  for (const path of ["/profile", "/shop", "/create", "/battles/new", "/my-lists"])
    assert.equal(requiresLogin(path), true, path);
  for (const path of ["/", "/search", "/unknown"])
    assert.equal(requiresLogin(path), false, path);
});
