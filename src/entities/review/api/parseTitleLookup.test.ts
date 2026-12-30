import assert from "node:assert/strict";
import test from "node:test";
import { parseTitleLookupText } from "./parseTitleLookup.ts";

const candidate = {
  title: "Брат",
  originalTitle: "Brother",
  type: "movie",
  posterUrl: "https://upload.example/brat.jpg",
  releaseYear: 1997,
  countries: ["RU"],
  source: { kind: "wikipedia", url: "https://ru.wikipedia.org/wiki/Брат" },
};
const media = {
  id: "33333333-3333-4333-8333-333333333333",
  title: "Брат",
  type: "movie",
  info: { releaseStatus: "completed", releaseYear: 1997 },
};
const parse = (value: object) =>
  parseTitleLookupText(
    JSON.stringify({ existing: null, candidate: null, similar: [], ...value }),
  );

test("a found title comes with its source and similar titles", () => {
  const found = parse({ candidate, similar: [media] });
  assert.deepEqual(found.candidate, {
    ...candidate,
    source: {
      kind: "wikipedia",
      url: "https://ru.wikipedia.org/wiki/%D0%91%D1%80%D0%B0%D1%82",
    },
  });
  assert.equal(found.existing, null);
  assert.equal(found.similar[0]?.id, media.id);
});

test("a title without a year, a cover and an original title is accepted", () => {
  const { title, type, source } = candidate;
  const found = parse({
    candidate: { title, type, releaseYear: null, countries: [], source },
  });
  assert.deepEqual(Object.keys(found.candidate ?? {}).sort(), [
    "countries",
    "source",
    "title",
    "type",
  ]);
});

test("a title of the catalog is returned as it is", () => {
  const found = parse({ existing: media });
  assert.equal(found.existing?.id, media.id);
  assert.equal(found.candidate, null);
});

test("an unsafe source, an unknown type and an empty answer are refused", () => {
  const bad = [
    { candidate: { ...candidate, source: { kind: "imdb", url: "javascript:alert(1)" } } },
    { candidate: { ...candidate, type: "podcast" } },
    { existing: { ...media, id: "1" } },
    {},
  ];
  for (const value of bad) assert.throws(() => parse(value), JSON.stringify(value));
  assert.throws(() => parseTitleLookupText("<html>"));
});

test("an unsafe cover is dropped", () => {
  const found = parse({ candidate: { ...candidate, posterUrl: "http://a.example/1" } });
  assert.equal(found.candidate?.posterUrl, undefined);
});
