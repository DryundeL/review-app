import { safeHttpsUrl } from "../../../shared/lib/safeHttpsUrl.ts";
import type {
  CatalogMediaDetails,
  MediaCountField,
  MediaLink,
  MediaPeopleField,
} from "../model/remote.ts";

/**
 * Расширенные поля каталога разбираются поштучно: некорректное или незнакомое
 * значение отбрасывается и не роняет карточку целиком (поля появились позже
 * основного контракта и могут расширяться).
 */

const MAX_TEXT = 200;
const MAX_DESCRIPTION = 5000;
const CODE = /^[a-z0-9_]{1,40}$/;
const COUNTRY = /^[A-Z]{2}$/;
const LANGUAGE = /^[a-z]{2}$/;
const ISBN13 = /^\d{13}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const PEOPLE_FIELDS: readonly MediaPeopleField[] = [
  "authors",
  "artists",
  "illustrators",
  "translators",
  "publishers",
  "creators",
  "directors",
  "writers",
  "cast",
  "studios",
  "networks",
  "developers",
];

const COUNT_FIELDS: readonly MediaCountField[] = [
  "volumes",
  "chapters",
  "pages",
  "seasons",
  "episodes",
  "episodeDuration",
  "runtime",
  "seriesNumber",
];

function text(value: unknown, max = MAX_TEXT): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : undefined;
}

/** Строки без пустых и без повторов с точностью до регистра. */
function textList(value: unknown, limit: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const items: string[] = [];
  for (const raw of value) {
    const item = text(raw);
    if (!item) continue;
    const key = item.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
    if (items.length === limit) break;
  }
  return items.length ? items : undefined;
}

function codeList(value: unknown, pattern: RegExp, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const items: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string" || !pattern.test(raw) || items.includes(raw)) continue;
    items.push(raw);
    if (items.length === limit) break;
  }
  return items;
}

function code(value: unknown): string | undefined {
  return typeof value === "string" && CODE.test(value) ? value : undefined;
}

function count(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 1e6
    ? value
    : undefined;
}

/** Реальная календарная дата YYYY-MM-DD (без 2023-02-30). */
function isoDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const match = DATE.exec(value);
  if (!match) return undefined;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? value
    : undefined;
}

/** Ссылки: только https, по одной на вид. */
function links(value: unknown): MediaLink[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: MediaLink[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const { kind, url } = raw as { kind?: unknown; url?: unknown };
    const safeKind = code(kind);
    const safeUrl = safeHttpsUrl(url);
    if (!safeKind || !safeUrl || result.some((link) => link.kind === safeKind)) continue;
    result.push({ kind: safeKind, url: safeUrl });
    if (result.length === 40) break;
  }
  return result.length ? result : undefined;
}

export function parseCatalogDetails(info: Record<string, unknown>): CatalogMediaDetails {
  const details: CatalogMediaDetails = {};
  const assign = <K extends keyof CatalogMediaDetails>(
    key: K,
    value: CatalogMediaDetails[K] | undefined,
  ) => {
    if (value !== undefined) details[key] = value;
  };

  assign("releaseDate", isoDate(info.releaseDate));
  assign("endDate", isoDate(info.endDate));
  assign("description", text(info.description, MAX_DESCRIPTION));
  assign("alternativeTitles", textList(info.alternativeTitles, 20));
  assign("ageRating", text(info.ageRating, 40));
  assign("links", links(info.links));
  for (const field of PEOPLE_FIELDS)
    assign(field, textList(info[field], field === "cast" ? 50 : 20));
  for (const field of COUNT_FIELDS) assign(field, count(info[field]));
  assign("demographic", code(info.demographic));
  assign("format", code(info.format));
  assign("source", code(info.source));
  assign(
    "language",
    typeof info.language === "string" && LANGUAGE.test(info.language)
      ? info.language
      : undefined,
  );
  assign(
    "isbn13",
    typeof info.isbn13 === "string" && ISBN13.test(info.isbn13) ? info.isbn13 : undefined,
  );
  assign("seriesName", text(info.seriesName));
  const platforms = codeList(info.platforms, CODE, 30);
  if (platforms.length) details.platforms = platforms;
  const gameModes = codeList(info.gameModes, CODE, 10);
  if (gameModes.length) details.gameModes = gameModes;
  if (info.earlyAccess === true) details.earlyAccess = true;
  return details;
}

/** genres всегда массив; у старого ответа без genres берём info.genre. */
export function parseGenres(value: unknown, legacyGenre?: string): string[] {
  const genres = textList(value, 20) ?? [];
  if (genres.length || !legacyGenre?.trim()) return genres;
  return [legacyGenre.trim()];
}

export function parseCountries(value: unknown): string[] {
  return codeList(value, COUNTRY, 20);
}
