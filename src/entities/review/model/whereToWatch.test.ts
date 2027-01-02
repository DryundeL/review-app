import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { setLocaleProvider } from "../../../shared/i18n/index.ts";
import type { CatalogMediaObject } from "./remote.ts";
import { watchButtonLabel, whereToWatch } from "./whereToWatch.ts";

const movie: CatalogMediaObject = {
  id: "m1",
  title: "Матрица",
  type: "movie",
  genres: [],
  countries: ["US"],
  info: { releaseStatus: "completed" },
};

function withLinks(...kinds: string[]): CatalogMediaObject {
  const links = kinds.map((kind) => ({ kind, url: `https://example.com/${kind}` }));
  return { ...movie, info: { ...movie.info, links } };
}

function kinds(media: CatalogMediaObject) {
  const { visible, more } = whereToWatch(media);
  const short = (items: typeof visible) =>
    items.map(({ action, kind }) => `${action}:${kind}`);
  return { visible: short(visible), more: short(more) };
}

afterEach(() => setLocaleProvider(() => "ru"));

test("без ссылок: три поиска сразу, остальные под «Ещё»", () => {
  assert.deepEqual(kinds(movie), {
    visible: ["find:kinopoisk", "find:ivi", "find:okko"],
    more: ["find:start", "find:premier", "find:smotrim"],
  });
});

test("прямая ссылка заменяет поиск и всегда видна сразу", () => {
  const media = withLinks("imdb", "start", "kinopoisk", "kion", "netflix", "new_cinema");
  assert.deepEqual(kinds(media), {
    visible: [
      "open:kinopoisk",
      "find:ivi",
      "find:okko",
      "open:start",
      "open:kion",
      "open:netflix",
    ],
    more: ["find:premier", "find:smotrim"],
  });
  assert.equal(whereToWatch(media).visible[0]?.url, "https://example.com/kinopoisk");
});

test("адреса поиска: у каждого кинотеатра свой, название экранировано", () => {
  const { visible, more } = whereToWatch({
    ...movie,
    title: "A/B+C & #1?",
    countries: ["SU"],
  });
  const q = "A%2FB%2BC%20%26%20%231%3F";
  assert.deepEqual(
    [...visible, ...more].map(({ url }) => url),
    [
      `https://www.kinopoisk.ru/index.php?kp_query=${q}`,
      `https://www.ivi.tv/search?ivi_search=${q}`,
      `https://okko.tv/search/${q}`,
      `https://start.ru/search?q=${q}`,
      `https://premier.one/search?query=${q}`,
      `https://smotrim.ru/search?query=${q}`,
      `https://www.mosfilm.ru/search/?search=${q}`,
    ],
  );
});

test("поиск по Мосфильму — только для советских фильмов", () => {
  const more = (media: CatalogMediaObject) => kinds(media).more;
  assert.ok(more({ ...movie, countries: ["SU"] }).includes("find:mosfilm"));
  assert.ok(!more({ ...movie, countries: ["RU"] }).includes("find:mosfilm"));
  assert.ok(
    !more({ ...movie, type: "series", countries: ["SU"] }).includes("find:mosfilm"),
  );
});

test("блока нет у анонсов, книг, комиксов и игр", () => {
  const empty = { visible: [], more: [] };
  const announced = withLinks("kinopoisk");
  announced.info.releaseStatus = "announced";
  assert.deepEqual(kinds(announced), empty);
  for (const type of ["book", "manga", "comic", "game"] as const)
    assert.deepEqual(kinds({ ...movie, type }), empty, type);
  for (const type of [
    "anime_movie",
    "cartoon_movie",
    "series",
    "dorama",
    "anime_series",
    "cartoon_series",
  ] as const)
    assert.equal(kinds({ ...movie, type }).visible.length, 3, type);
});

test("в английском интерфейсе только прямые ссылки", () => {
  setLocaleProvider(() => "en");
  assert.deepEqual(kinds(movie), { visible: [], more: [] });
  assert.deepEqual(kinds(withLinks("netflix")), { visible: ["open:netflix"], more: [] });
});

test("подписи не обещают просмотр и склоняются", () => {
  const label = (action: "open" | "find", kind: string) =>
    watchButtonLabel({ action, kind, url: "https://example.com/" });
  assert.equal(label("find", "ivi"), "Найти на Иви");
  assert.equal(label("open", "ivi"), "Открыть на Иви");
  assert.equal(label("open", "kinopoisk"), "Открыть на Кинопоиске");
  assert.equal(label("find", "mosfilm"), "Найти на Мосфильме");
  setLocaleProvider(() => "en");
  assert.equal(label("open", "kinopoisk"), "Open on Kinopoisk");
});
