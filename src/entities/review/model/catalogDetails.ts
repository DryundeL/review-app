import { getLocale, plural, tr } from "../../../shared/i18n/index.ts";
import { isMediaType, mediaTypeLabel } from "../../../shared/types/media.ts";
import type { CatalogMediaObject, MediaPeopleField } from "./remote.ts";

/**
 * Подписи кодов каталога хранит клиент. Неизвестный код показываем как есть:
 * бэкенд может расширять списки. Intl.DisplayNames не используем — данные ICU
 * на сервере и в браузере расходятся, и SSR-разметка не совпала бы с гидрацией.
 */
type Names = Readonly<Record<string, readonly [ru: string, en: string]>>;

function named(names: Names, code: string): string {
  const pair = Object.hasOwn(names, code) ? names[code] : undefined;
  return pair ? tr(...pair) : code;
}

const PLATFORMS: Names = {
  pc: ["PC", "PC"],
  mac: ["macOS", "macOS"],
  linux: ["Linux", "Linux"],
  ps5: ["PlayStation 5", "PlayStation 5"],
  ps4: ["PlayStation 4", "PlayStation 4"],
  ps3: ["PlayStation 3", "PlayStation 3"],
  ps_vita: ["PS Vita", "PS Vita"],
  xbox_series: ["Xbox Series X|S", "Xbox Series X|S"],
  xbox_one: ["Xbox One", "Xbox One"],
  xbox_360: ["Xbox 360", "Xbox 360"],
  switch: ["Nintendo Switch", "Nintendo Switch"],
  switch_2: ["Nintendo Switch 2", "Nintendo Switch 2"],
  ios: ["iOS", "iOS"],
  android: ["Android", "Android"],
  web: ["Браузер", "Web"],
  vr: ["VR", "VR"],
};

const GAME_MODES: Names = {
  single_player: ["Одиночная игра", "Single-player"],
  multiplayer: ["Мультиплеер", "Multiplayer"],
  coop: ["Кооператив", "Co-op"],
};

const DEMOGRAPHICS: Names = {
  shonen: ["Сёнэн", "Shōnen"],
  shojo: ["Сёдзё", "Shōjo"],
  seinen: ["Сэйнэн", "Seinen"],
  josei: ["Дзёсэй", "Josei"],
  kodomo: ["Кодомо", "Kodomo"],
};

const FORMATS: Names = {
  pages: ["Постраничный", "Paged"],
  webtoon: ["Вебтун (вертикальная лента)", "Webtoon (vertical scroll)"],
};

const SOURCES: Names = {
  original: ["Оригинальный сюжет", "Original"],
  novel: ["Роман", "Novel"],
  other: ["Другое", "Other"],
};

const LINKS: Names = {
  official: ["Официальный сайт", "Official site"],
  wikipedia: ["Википедия", "Wikipedia"],
  mal: ["MyAnimeList", "MyAnimeList"],
  anilist: ["AniList", "AniList"],
  shikimori: ["Shikimori", "Shikimori"],
  mangaupdates: ["MangaUpdates", "MangaUpdates"],
  webtoon: ["WEBTOON", "WEBTOON"],
  mangaplus: ["MANGA Plus", "MANGA Plus"],
  kakao: ["KakaoPage", "KakaoPage"],
  goodreads: ["Goodreads", "Goodreads"],
  novelupdates: ["Novel Updates", "Novel Updates"],
  litres: ["Литрес", "Litres"],
  openlibrary: ["Open Library", "Open Library"],
  imdb: ["IMDb", "IMDb"],
  tmdb: ["TMDB", "TMDB"],
  kinopoisk: ["Кинопоиск", "Kinopoisk"],
  mydramalist: ["MyDramaList", "MyDramaList"],
  netflix: ["Netflix", "Netflix"],
  crunchyroll: ["Crunchyroll", "Crunchyroll"],
  ivi: ["Иви", "Ivi"],
  okko: ["Okko", "Okko"],
  kion: ["KION", "KION"],
  wink: ["Wink", "Wink"],
  premier: ["PREMIER", "PREMIER"],
  start: ["START", "START"],
  smotrim: ["Смотрим", "Smotrim"],
  mosfilm: ["Мосфильм", "Mosfilm"],
  trailer: ["Трейлер", "Trailer"],
  steam: ["Steam", "Steam"],
  wikidata: ["Wikidata", "Wikidata"],
  gog: ["GOG", "GOG"],
  epic: ["Epic Games Store", "Epic Games Store"],
  playstation: ["PlayStation Store", "PlayStation Store"],
  xbox: ["Xbox Store", "Xbox Store"],
  nintendo: ["Nintendo eShop", "Nintendo eShop"],
  app_store: ["App Store", "App Store"],
  google_play: ["Google Play", "Google Play"],
  itch: ["itch.io", "itch.io"],
  howlongtobeat: ["HowLongToBeat", "HowLongToBeat"],
};

const COUNTRIES: Names = {
  JP: ["Япония", "Japan"],
  KR: ["Южная Корея", "South Korea"],
  KP: ["Северная Корея", "North Korea"],
  CN: ["Китай", "China"],
  TW: ["Тайвань", "Taiwan"],
  HK: ["Гонконг", "Hong Kong"],
  TH: ["Таиланд", "Thailand"],
  PH: ["Филиппины", "Philippines"],
  VN: ["Вьетнам", "Vietnam"],
  ID: ["Индонезия", "Indonesia"],
  MY: ["Малайзия", "Malaysia"],
  SG: ["Сингапур", "Singapore"],
  IN: ["Индия", "India"],
  TR: ["Турция", "Turkey"],
  IL: ["Израиль", "Israel"],
  IR: ["Иран", "Iran"],
  AE: ["ОАЭ", "UAE"],
  RU: ["Россия", "Russia"],
  SU: ["СССР", "USSR"],
  BY: ["Беларусь", "Belarus"],
  UA: ["Украина", "Ukraine"],
  KZ: ["Казахстан", "Kazakhstan"],
  GE: ["Грузия", "Georgia"],
  AM: ["Армения", "Armenia"],
  US: ["США", "United States"],
  CA: ["Канада", "Canada"],
  MX: ["Мексика", "Mexico"],
  BR: ["Бразилия", "Brazil"],
  AR: ["Аргентина", "Argentina"],
  CL: ["Чили", "Chile"],
  CO: ["Колумбия", "Colombia"],
  GB: ["Великобритания", "United Kingdom"],
  IE: ["Ирландия", "Ireland"],
  FR: ["Франция", "France"],
  DE: ["Германия", "Germany"],
  AT: ["Австрия", "Austria"],
  CH: ["Швейцария", "Switzerland"],
  IT: ["Италия", "Italy"],
  ES: ["Испания", "Spain"],
  PT: ["Португалия", "Portugal"],
  NL: ["Нидерланды", "Netherlands"],
  BE: ["Бельгия", "Belgium"],
  LU: ["Люксембург", "Luxembourg"],
  DK: ["Дания", "Denmark"],
  SE: ["Швеция", "Sweden"],
  NO: ["Норвегия", "Norway"],
  FI: ["Финляндия", "Finland"],
  IS: ["Исландия", "Iceland"],
  PL: ["Польша", "Poland"],
  CZ: ["Чехия", "Czechia"],
  SK: ["Словакия", "Slovakia"],
  HU: ["Венгрия", "Hungary"],
  RO: ["Румыния", "Romania"],
  BG: ["Болгария", "Bulgaria"],
  RS: ["Сербия", "Serbia"],
  HR: ["Хорватия", "Croatia"],
  GR: ["Греция", "Greece"],
  EE: ["Эстония", "Estonia"],
  LV: ["Латвия", "Latvia"],
  LT: ["Литва", "Lithuania"],
  AU: ["Австралия", "Australia"],
  NZ: ["Новая Зеландия", "New Zealand"],
  ZA: ["ЮАР", "South Africa"],
  EG: ["Египет", "Egypt"],
  NG: ["Нигерия", "Nigeria"],
};

const LANGUAGES: Names = {
  ru: ["русский", "Russian"],
  en: ["английский", "English"],
  ja: ["японский", "Japanese"],
  ko: ["корейский", "Korean"],
  zh: ["китайский", "Chinese"],
  uk: ["украинский", "Ukrainian"],
  be: ["белорусский", "Belarusian"],
  kk: ["казахский", "Kazakh"],
  fr: ["французский", "French"],
  de: ["немецкий", "German"],
  es: ["испанский", "Spanish"],
  pt: ["португальский", "Portuguese"],
  it: ["итальянский", "Italian"],
  pl: ["польский", "Polish"],
  cs: ["чешский", "Czech"],
  tr: ["турецкий", "Turkish"],
  th: ["тайский", "Thai"],
  vi: ["вьетнамский", "Vietnamese"],
  ar: ["арабский", "Arabic"],
  he: ["иврит", "Hebrew"],
  hi: ["хинди", "Hindi"],
  sv: ["шведский", "Swedish"],
  no: ["норвежский", "Norwegian"],
  da: ["датский", "Danish"],
  fi: ["финский", "Finnish"],
  nl: ["нидерландский", "Dutch"],
};

const RU_MONTHS = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];
const EN_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function platformLabel(code: string): string {
  return named(PLATFORMS, code);
}

export function gameModeLabel(code: string): string {
  return named(GAME_MODES, code);
}

export function linkLabel(kind: string): string {
  return named(LINKS, kind);
}

export function countryLabel(code: string): string {
  return named(COUNTRIES, code);
}

export function languageLabel(code: string): string {
  return named(LANGUAGES, code);
}

/** Первоисточник: коды совпадают с типами каталога, кроме original/novel/other. */
export function adaptationSourceLabel(code: string): string {
  return isMediaType(code) ? mediaTypeLabel(code) : named(SOURCES, code);
}

/** YYYY-MM-DD → «25 февраля 2022» / «February 25, 2022»; без Intl — одинаково на SSR и в браузере. */
export function formatCatalogDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number) as [number, number, number];
  if (getLocale() === "en") return `${EN_MONTHS[month - 1]} ${day}, ${year}`;
  return `${day} ${RU_MONTHS[month - 1]} ${year}`;
}

/** Минуты → «2 ч 35 мин» / «2 h 35 min». */
export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const h = tr("ч", "h");
  const m = tr("мин", "min");
  if (!hours) return `${minutes} ${m}`;
  return minutes ? `${hours} ${h} ${minutes} ${m}` : `${hours} ${h}`;
}

export type CatalogDetailRow = { key: string; label: string; value: string };

type PeopleLabel = readonly [
  ru: readonly [one: string, many: string],
  en: readonly [one: string, many: string],
];

const PEOPLE_LABELS: Record<MediaPeopleField, PeopleLabel> = {
  creators: [
    ["Создатель", "Создатели"],
    ["Creator", "Creators"],
  ],
  authors: [
    ["Автор", "Авторы"],
    ["Author", "Authors"],
  ],
  artists: [
    ["Художник", "Художники"],
    ["Artist", "Artists"],
  ],
  illustrators: [
    ["Иллюстратор", "Иллюстраторы"],
    ["Illustrator", "Illustrators"],
  ],
  directors: [
    ["Режиссёр", "Режиссёры"],
    ["Director", "Directors"],
  ],
  writers: [
    ["Сценарист", "Сценаристы"],
    ["Writer", "Writers"],
  ],
  cast: [
    ["В ролях", "В ролях"],
    ["Cast", "Cast"],
  ],
  developers: [
    ["Разработчик", "Разработчики"],
    ["Developer", "Developers"],
  ],
  studios: [
    ["Студия", "Студии"],
    ["Studio", "Studios"],
  ],
  networks: [
    ["Канал", "Каналы"],
    ["Network", "Networks"],
  ],
  publishers: [
    ["Издатель", "Издатели"],
    ["Publisher", "Publishers"],
  ],
  translators: [
    ["Переводчик", "Переводчики"],
    ["Translator", "Translators"],
  ],
};

/** В «В ролях» до 50 имён — показываем первые, остальное числом. */
const CAST_SHOWN = 6;

function peopleValue(field: MediaPeopleField, names: string[]): string {
  if (field !== "cast" || names.length <= CAST_SHOWN) return names.join(", ");
  const rest = names.length - CAST_SHOWN;
  return `${names.slice(0, CAST_SHOWN).join(", ")} ${tr("и ещё", "and")} ${rest}`;
}

function releaseStatusLabel(status: CatalogMediaObject["info"]["releaseStatus"]): string {
  switch (status) {
    case "announced":
      return tr("Анонсировано", "Announced");
    case "ongoing":
      return tr("Выходит", "Ongoing");
    case "completed":
      return tr("Завершено", "Completed");
    case "hiatus":
      return tr("На паузе", "On hiatus");
  }
}

function yearOf(iso: string | undefined): number | undefined {
  return iso ? Number(iso.slice(0, 4)) : undefined;
}

/** Жанры каталога. Остальные (их вводят вручную) показываем как есть с заглавной буквы. */
const GENRES: Names = {
  action: ["Экшен", "Action"],
  adventure: ["Приключения", "Adventure"],
  biography: ["Биография", "Biography"],
  casual: ["Казуальное", "Casual"],
  comedy: ["Комедия", "Comedy"],
  crime: ["Криминал", "Crime"],
  drama: ["Драма", "Drama"],
  erotic: ["Эротика", "Erotic"],
  family: ["Семейное", "Family"],
  fantasy: ["Фэнтези", "Fantasy"],
  fighting: ["Файтинг", "Fighting"],
  historical: ["Историческое", "Historical"],
  horror: ["Ужасы", "Horror"],
  indie: ["Инди", "Indie"],
  isekai: ["Исекай", "Isekai"],
  lgbtq: ["LGBTQ", "LGBTQ"],
  "martial arts": ["Боевые искусства", "Martial arts"],
  mecha: ["Меха", "Mecha"],
  mmo: ["MMO", "MMO"],
  music: ["Музыка", "Music"],
  mystery: ["Детектив", "Mystery"],
  "non-fiction": ["Нон-фикшн", "Non-fiction"],
  platformer: ["Платформер", "Platformer"],
  psychological: ["Психологическое", "Psychological"],
  puzzle: ["Головоломка", "Puzzle"],
  racing: ["Гонки", "Racing"],
  romance: ["Романтика", "Romance"],
  rpg: ["RPG", "RPG"],
  school: ["Школа", "School"],
  "sci-fi": ["Фантастика", "Sci-fi"],
  shooter: ["Шутер", "Shooter"],
  simulation: ["Симулятор", "Simulation"],
  "slice of life": ["Повседневность", "Slice of life"],
  sports: ["Спорт", "Sports"],
  strategy: ["Стратегия", "Strategy"],
  superhero: ["Супергерои", "Superhero"],
  supernatural: ["Сверхъестественное", "Supernatural"],
  survival: ["Выживание", "Survival"],
  thriller: ["Триллер", "Thriller"],
  "visual novel": ["Визуальная новелла", "Visual novel"],
  war: ["Война", "War"],
  western: ["Вестерн", "Western"],
};

export function genreLabel(genre: string): string {
  if (Object.hasOwn(GENRES, genre)) return named(GENRES, genre);
  return genre.charAt(0).toLocaleUpperCase() + genre.slice(1);
}

/**
 * Короткая сводка под названием: годы · страны · статус · возраст.
 * Точные даты и люди — в catalogDetailRows.
 */
export function catalogSummary(media: CatalogMediaObject): string[] {
  const { info } = media;
  const parts: string[] = [];
  const start = yearOf(info.releaseDate) ?? info.releaseYear;
  const end = yearOf(info.endDate);
  if (start) parts.push(end && end !== start ? `${start}–${end}` : String(start));
  if (media.countries.length) parts.push(media.countries.map(countryLabel).join(", "));
  parts.push(releaseStatusLabel(info.releaseStatus));
  if (info.earlyAccess) parts.push(tr("Ранний доступ", "Early access"));
  if (info.ageRating) parts.push(info.ageRating);
  return parts;
}

/** Сезоны, серии, тома, страницы, длительность — одной строкой. */
function lengthValue(info: CatalogMediaObject["info"]): string | undefined {
  const parts: string[] = [];
  const counted = (
    value: number | undefined,
    ru: readonly [string, string, string],
    en: readonly [string, string],
  ) => {
    if (value) parts.push(`${value} ${plural(value, ru, en)}`);
  };
  counted(info.seasons, ["сезон", "сезона", "сезонов"], ["season", "seasons"]);
  counted(info.episodes, ["серия", "серии", "серий"], ["episode", "episodes"]);
  if (info.episodeDuration) {
    const duration = formatMinutes(info.episodeDuration);
    if (info.episodes)
      parts[parts.length - 1] += tr(` по ${duration}`, `, ${duration} each`);
    else parts.push(`${tr("серия", "episode")} ${duration}`);
  }
  counted(info.volumes, ["том", "тома", "томов"], ["volume", "volumes"]);
  counted(info.chapters, ["глава", "главы", "глав"], ["chapter", "chapters"]);
  counted(info.pages, ["страница", "страницы", "страниц"], ["page", "pages"]);
  if (info.runtime) parts.push(formatMinutes(info.runtime));
  return parts.length ? parts.join(", ") : undefined;
}

/**
 * Строки таблицы «о произведении» в порядке показа. Пустые поля пропускаются:
 * сервер не присылает пустых значений, и заглушек вроде «не указан» не выводим.
 */
export function catalogDetailRows(media: CatalogMediaObject): CatalogDetailRow[] {
  const { info } = media;
  const rows: CatalogDetailRow[] = [];
  const push = (key: string, label: string, value: string | undefined) => {
    if (value) rows.push({ key, label, value });
  };
  const list = (values: string[] | undefined, label: (code: string) => string) =>
    values?.map(label).join(", ");
  const people = (field: MediaPeopleField) => {
    const names = info[field];
    if (!names?.length) return;
    const [ru, en] = PEOPLE_LABELS[field];
    const many = names.length > 1;
    push(field, tr(ru[many ? 1 : 0], en[many ? 1 : 0]), peopleValue(field, names));
  };

  if (info.releaseDate)
    push(
      "dates",
      tr("Выход", "Released"),
      info.endDate
        ? `${formatCatalogDate(info.releaseDate)} — ${formatCatalogDate(info.endDate)}`
        : formatCatalogDate(info.releaseDate),
    );
  push(
    "length",
    info.runtime && !info.episodes
      ? tr("Длительность", "Runtime")
      : tr("Объём", "Length"),
    lengthValue(info),
  );

  for (const field of [
    "creators",
    "authors",
    "artists",
    "illustrators",
    "directors",
    "writers",
    "cast",
    "developers",
    "studios",
    "networks",
    "publishers",
    "translators",
  ] as const)
    people(field);

  push("platforms", tr("Платформы", "Platforms"), list(info.platforms, platformLabel));
  push("gameModes", tr("Режимы", "Modes"), list(info.gameModes, gameModeLabel));
  if (info.seriesName)
    push(
      "series",
      tr("Цикл", "Series"),
      info.seriesNumber ? `${info.seriesName}, #${info.seriesNumber}` : info.seriesName,
    );
  push(
    "source",
    tr("Первоисточник", "Source"),
    info.source ? adaptationSourceLabel(info.source) : undefined,
  );
  push(
    "demographic",
    tr("Аудитория", "Demographic"),
    info.demographic ? named(DEMOGRAPHICS, info.demographic) : undefined,
  );
  push(
    "format",
    tr("Формат", "Format"),
    info.format ? named(FORMATS, info.format) : undefined,
  );
  push(
    "language",
    tr("Язык", "Language"),
    info.language ? languageLabel(info.language) : undefined,
  );
  push("isbn13", "ISBN", info.isbn13);
  push(
    "alternativeTitles",
    tr("Также известно как", "Also known as"),
    info.alternativeTitles?.join(" · "),
  );
  return rows;
}
