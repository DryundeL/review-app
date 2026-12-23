import { tr } from "../i18n/index.ts";

export type MediaType =
  | "manga"
  | "manhwa"
  | "manhua"
  | "light_novel"
  | "comic"
  | "book"
  | "series"
  | "movie"
  | "dorama"
  | "anime_series"
  | "anime_movie"
  | "cartoon_series"
  | "cartoon_movie"
  | "game";

export type ReleaseStatus = "released" | "ongoing" | "announced";

export type StatusSource = "admin" | "api" | "user";

export function statusLabel(status: ReleaseStatus): string {
  switch (status) {
    case "released":
      return tr("Вышло", "Released");
    case "ongoing":
      return tr("Выходит", "Ongoing");
    case "announced":
      return tr("Анонс", "Announced");
  }
}

export function sourceLabel(source: StatusSource): string {
  switch (source) {
    case "admin":
      return tr("подтверждено", "verified");
    case "api":
      return tr("каталог", "catalog");
    case "user":
      return tr("не подтверждено", "unverified");
  }
}

export function feedGroups(): { id: string; label: string; types: MediaType[] }[] {
  return [
    { id: "manga", label: tr("Манга", "Manga"), types: ["manga", "manhwa", "manhua"] },
    { id: "anime", label: tr("Аниме", "Anime"), types: ["anime_series", "anime_movie"] },
    { id: "series", label: tr("Сериалы", "TV series"), types: ["series", "dorama"] },
    { id: "movies", label: tr("Фильмы", "Movies"), types: ["movie", "cartoon_movie"] },
  ];
}

/** Подписи [ru, en]; строка выбирается в момент рендера, не при импорте. */
const MEDIA_TYPE_NAMES: Record<MediaType, readonly [string, string]> = {
  manga: ["Манга", "Manga"],
  manhwa: ["Манхва", "Manhwa"],
  manhua: ["Маньхуа", "Manhua"],
  light_novel: ["Ранобэ", "Light novel"],
  comic: ["Комикс", "Comic"],
  book: ["Книга", "Book"],
  series: ["Сериал", "TV series"],
  movie: ["Фильм", "Movie"],
  dorama: ["Дорама", "Drama"],
  anime_series: ["Аниме-сериал", "Anime series"],
  anime_movie: ["Аниме-фильм", "Anime movie"],
  cartoon_series: ["Мультсериал", "Animated series"],
  cartoon_movie: ["Мультфильм", "Animated movie"],
  game: ["Игра", "Game"],
};

/** Все типы каталога в порядке объявления. */
export const MEDIA_TYPES = Object.freeze(Object.keys(MEDIA_TYPE_NAMES) as MediaType[]);

export function isMediaType(value: unknown): value is MediaType {
  return typeof value === "string" && Object.hasOwn(MEDIA_TYPE_NAMES, value);
}

export function mediaTypeLabel(type: MediaType): string {
  return tr(...MEDIA_TYPE_NAMES[type]);
}

const MEDIA_TYPE_PLURALS: Record<MediaType, readonly [string, string]> = {
  manga: ["Манга", "Manga"],
  manhwa: ["Манхва", "Manhwa"],
  manhua: ["Маньхуа", "Manhua"],
  light_novel: ["Ранобэ", "Light novels"],
  comic: ["Комиксы", "Comics"],
  book: ["Книги", "Books"],
  series: ["Сериалы", "TV series"],
  movie: ["Фильмы", "Movies"],
  dorama: ["Дорамы", "Asian dramas"],
  anime_series: ["Аниме-сериалы", "Anime series"],
  anime_movie: ["Аниме-фильмы", "Anime movies"],
  cartoon_series: ["Мультсериалы", "Animated series"],
  cartoon_movie: ["Мультфильмы", "Animated movies"],
  game: ["Игры", "Games"],
};

/** Название раздела каталога. */
export function mediaTypePluralLabel(type: MediaType): string {
  return tr(...MEDIA_TYPE_PLURALS[type]);
}
