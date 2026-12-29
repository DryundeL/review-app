import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
Object.assign(globalThis, { window: new JSDOM("").window });
const { toCreatePayload } = await import("./validate.ts");
const draft = (body: string, rating: number | null = null) => ({
  mediaObjectType: "movie" as const,
  mediaObjectId: "33333333-3333-4333-8333-333333333333",
  title: "",
  rating,
  body,
});
test("empty draft permits absent title, rating and body", () => {
  assert.equal(toCreatePayload(draft(""), "draft", 20_000).ok, true);
});
test("publication requires rating and meaningful text, but no title", () => {
  for (const score of [1, 10])
    assert.equal(
      toCreatePayload(draft("<p>Текст</p>", score), "published", 20_000).ok,
      true,
    );
  for (const body of ["", "<p><br></p>", "<p>&nbsp; </p>"])
    assert.equal(toCreatePayload(draft(body, 8), "published", 20_000).ok, false);
  assert.equal(toCreatePayload(draft("Текст"), "published", 20_000).ok, false);
});
test("20000 Unicode code points and decoded entities, no truncation", () => {
  for (const character of ["😀", "&amp;", "я"]) {
    const input = draft(`<h3>${character.repeat(20_000)}</h3>`);
    const result = toCreatePayload(input, "draft", 20_000);
    assert.ok(result.ok);
    assert.equal(result.payload.body, input.body);
    assert.equal(
      toCreatePayload(draft(`<p>${character.repeat(20_001)}</p>`), "draft", 20_000).ok,
      false,
    );
  }
});
test("the text limit comes from the caller and the message names it", () => {
  const input = draft(`<p>${"я".repeat(20_001)}</p>`);
  const ordinary = toCreatePayload(input, "draft", 20_000);
  assert.ok(!ordinary.ok);
  assert.equal(ordinary.field, "body");
  assert.equal(ordinary.reason, "over_limit");
  assert.match(ordinary.message, /20\s000/);
  assert.equal(toCreatePayload(input, "draft", 50_000).ok, true);
  const tooLong = toCreatePayload(draft("я".repeat(50_001)), "draft", 50_000);
  assert.match(tooLong.ok ? "" : tooLong.message, /50\s000/);
});
test("validates title without stripping or truncating it", () => {
  for (const title of ["<title>", "😀".repeat(257)])
    assert.equal(toCreatePayload({ ...draft(""), title }, "draft", 20_000).ok, false);
  assert.equal(
    toCreatePayload({ ...draft(""), title: "😀".repeat(256) }, "draft", 20_000).ok,
    true,
  );
});
test("JSON size is constrained separately from visible text", () => {
  assert.equal(
    toCreatePayload(draft("<strong>я</strong>".repeat(20_000)), "draft", 20_000).ok,
    true,
  );
  const result = toCreatePayload(
    draft("<strong>я</strong>".repeat(50_000)),
    "draft",
    50_000,
  );
  assert.match(result.ok ? "" : result.message, /640/);
});

test("media object type is checked before its id", () => {
  const result = toCreatePayload(
    { ...draft(""), mediaObjectType: "unknown" as never, mediaObjectId: "x" },
    "draft",
    20_000,
  );
  assert.equal(result.ok, false);
  assert.equal(!result.ok && result.field, "mediaObjectType");
});
