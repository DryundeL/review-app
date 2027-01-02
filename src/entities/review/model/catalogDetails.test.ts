import assert from "node:assert/strict";
import test from "node:test";
import { setLocaleProvider } from "../../../shared/i18n/index.ts";
import {
  adaptationSourceLabel,
  catalogDetailRows,
  catalogSummary,
  countryLabel,
  formatCatalogDate,
  genreLabel,
  formatMinutes,
  linkLabel,
  platformLabel,
} from "./catalogDetails.ts";
import type { CatalogMediaObject } from "./remote.ts";

const base: CatalogMediaObject = {
  id: "m1",
  title: "Title",
  type: "anime_series",
  genres: [],
  countries: [],
  info: { releaseStatus: "completed" },
};

function rows(media: CatalogMediaObject) {
  return Object.fromEntries(catalogDetailRows(media).map((row) => [row.key, row]));
}

test("пустые поля не выводятся, в сводке всегда статус", () => {
  setLocaleProvider(() => "ru");
  assert.deepEqual(catalogDetailRows(base), []);
  assert.deepEqual(catalogSummary(base), ["Завершено"]);
});

test("сериал: компактная сводка и таблица по-русски", () => {
  setLocaleProvider(() => "ru");
  const media: CatalogMediaObject = {
    ...base,
    genres: ["drama"],
    countries: ["SE", "XK"],
    info: {
      releaseStatus: "completed",
      releaseYear: 2021,
      releaseDate: "2021-07-01",
      endDate: "2024-03-18",
      ageRating: "16+",
      directors: ["Rojda Sekersöz"],
      cast: Array.from({ length: 9 }, (_, i) => `A${i}`),
      seasons: 3,
      episodes: 18,
      episodeDuration: 45,
      source: "manga",
      alternativeTitles: ["Young Royals"],
    },
  };
  // Неизвестный код страны показываем как есть.
  assert.deepEqual(catalogSummary(media), [
    "2021–2024",
    "Швеция, XK",
    "Завершено",
    "16+",
  ]);
  assert.equal(genreLabel("drama"), "Драма");
  assert.equal(genreLabel("slice of life"), "Повседневность");
  assert.equal(genreLabel("cyberpunk"), "Cyberpunk");
  const result = rows(media);
  assert.equal(result.dates?.value, "1 июля 2021 — 18 марта 2024");
  assert.deepEqual(result.length, {
    key: "length",
    label: "Объём",
    value: "3 сезона, 18 серий по 45 мин",
  });
  assert.equal(result.directors?.label, "Режиссёр");
  assert.equal(result.cast?.value, "A0, A1, A2, A3, A4, A5 и ещё 3");
  assert.equal(result.source?.value, "Манга");
  assert.equal(result.genres, undefined);
  assert.equal(result.countries, undefined);
});

test("игра и фильм по-английски, неизвестные коды как есть", () => {
  setLocaleProvider(() => "en");
  const game: CatalogMediaObject = {
    ...base,
    type: "game",
    info: {
      releaseStatus: "completed",
      releaseDate: "2022-02-25",
      platforms: ["pc", "ps5", "steam_deck"],
      gameModes: ["coop"],
      earlyAccess: true,
    },
  };
  assert.deepEqual(catalogSummary(game), ["2022", "Completed", "Early access"]);
  const result = rows(game);
  assert.equal(result.dates?.value, "February 25, 2022");
  assert.equal(result.platforms?.value, "PC, PlayStation 5, steam_deck");
  assert.equal(result.gameModes?.value, "Co-op");
  const movie = rows({
    ...base,
    type: "movie",
    info: { releaseStatus: "completed", runtime: 136 },
  });
  assert.deepEqual(movie.length, {
    key: "length",
    label: "Runtime",
    value: "2 h 16 min",
  });
  setLocaleProvider(() => "ru");
});

test("форматирование и подписи", () => {
  setLocaleProvider(() => "ru");
  assert.equal(formatMinutes(155), "2 ч 35 мин");
  assert.equal(formatMinutes(120), "2 ч");
  assert.equal(formatCatalogDate("2022-01-01"), "1 января 2022");
  assert.equal(linkLabel("kinopoisk"), "Кинопоиск");
  assert.equal(linkLabel("smotrim"), "Смотрим");
  assert.equal(countryLabel("SU"), "СССР");
  assert.equal(linkLabel("new_store"), "new_store");
  assert.equal(platformLabel("web"), "Браузер");
  assert.equal(adaptationSourceLabel("original"), "Оригинальный сюжет");
  // Не наследуем подписи из прототипа объекта.
  assert.equal(linkLabel("constructor"), "constructor");
});
