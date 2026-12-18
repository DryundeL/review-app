import assert from "node:assert/strict";
import test from "node:test";
import { setLocaleProvider } from "../../../shared/i18n/index.ts";
import {
  adaptationSourceLabel,
  catalogDetailRows,
  formatCatalogDate,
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

test("пустые поля не выводятся, статус есть всегда", () => {
  setLocaleProvider(() => "ru");
  assert.deepEqual(
    catalogDetailRows(base).map((row) => row.key),
    ["releaseStatus"],
  );
});

test("строки деталей сериала по-русски", () => {
  setLocaleProvider(() => "ru");
  const result = rows({
    ...base,
    genres: ["Драма", "Фэнтези"],
    countries: ["JP", "XK"],
    info: {
      releaseStatus: "completed",
      releaseYear: 2006,
      releaseDate: "2006-10-04",
      endDate: "2007-03-28",
      directors: ["Тэцуро Араки"],
      cast: Array.from({ length: 12 }, (_, i) => `A${i}`),
      episodes: 25,
      episodeDuration: 24,
      source: "manga",
      alternativeTitles: ["Death Note"],
    },
  });
  assert.deepEqual(result.genres, {
    key: "genres",
    label: "Жанры",
    value: "Драма, Фэнтези",
  });
  // Неизвестный код страны показываем как есть.
  assert.equal(result.countries?.value, "Япония, XK");
  assert.equal(result.releaseDate?.label, "Начало выпуска");
  assert.equal(result.releaseDate?.value, "4 октября 2006");
  assert.equal(result.endDate?.value, "28 марта 2007");
  assert.equal(result.releaseYear, undefined);
  assert.equal(result.directors?.label, "Режиссёр");
  assert.equal(result.cast?.value, "A0, A1, A2, A3, A4, A5, A6, A7, A8, A9 и ещё 2");
  assert.equal(result.episodeDuration?.value, "24 мин");
  assert.equal(result.source?.value, "Манга");
  assert.equal(result.alternativeTitles?.label, "Другое название");
});

test("игра по-английски и неизвестные коды как есть", () => {
  setLocaleProvider(() => "en");
  const result = rows({
    ...base,
    type: "game",
    genres: ["Action RPG"],
    info: {
      releaseStatus: "completed",
      releaseDate: "2022-02-25",
      platforms: ["pc", "ps5", "steam_deck"],
      gameModes: ["coop"],
      earlyAccess: true,
    },
  });
  assert.equal(result.genres?.label, "Genre");
  assert.equal(result.releaseDate?.label, "Released");
  assert.equal(result.releaseDate?.value, "February 25, 2022");
  assert.equal(result.platforms?.value, "PC, PlayStation 5, steam_deck");
  assert.equal(result.gameModes?.value, "Co-op");
  assert.equal(result.earlyAccess?.value, "Yes");
  setLocaleProvider(() => "ru");
});

test("форматирование и подписи", () => {
  setLocaleProvider(() => "ru");
  assert.equal(formatMinutes(155), "2 ч 35 мин");
  assert.equal(formatMinutes(120), "2 ч");
  assert.equal(formatCatalogDate("2022-01-01"), "1 января 2022");
  assert.equal(linkLabel("kinopoisk"), "Кинопоиск");
  assert.equal(linkLabel("new_store"), "new_store");
  assert.equal(platformLabel("web"), "Браузер");
  assert.equal(adaptationSourceLabel("original"), "Оригинальный сюжет");
  // Не наследуем подписи из прототипа объекта.
  assert.equal(linkLabel("constructor"), "constructor");
});
