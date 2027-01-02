import { getLocale, tr } from "../../../shared/i18n/index.ts";
import type { MediaType } from "../../../shared/types/media.ts";
import { linkLabel } from "./catalogDetails.ts";
import type { CatalogMediaObject, MediaLink } from "./remote.ts";

/** open — прямая ссылка из каталога, find — поиск кинотеатра по названию. */
export type WatchButton = MediaLink & { action: "open" | "find" };

const WATCHABLE: ReadonlySet<MediaType> = new Set<MediaType>([
  "movie",
  "anime_movie",
  "cartoon_movie",
  "series",
  "dorama",
  "anime_series",
  "cartoon_series",
]);

type Cinema = {
  kind: string;
  /**
   * Адрес поиска; имена параметров у всех разные и проверены вручную.
   * Нет поля — поиск по ссылке не работает, возможна только прямая ссылка.
   */
  search?: (query: string) => string;
  /** Поиск сразу на виду, а не под «Ещё». */
  primary?: true;
};

/** Порядок показа. Контракт: review-api/docs/frontend-where-to-watch.md. */
const CINEMAS: readonly Cinema[] = [
  {
    kind: "kinopoisk",
    search: (q) => `https://www.kinopoisk.ru/index.php?kp_query=${q}`,
    primary: true,
  },
  {
    kind: "ivi",
    search: (q) => `https://www.ivi.tv/search?ivi_search=${q}`,
    primary: true,
  },
  { kind: "okko", search: (q) => `https://okko.tv/search/${q}`, primary: true },
  { kind: "start", search: (q) => `https://start.ru/search?q=${q}` },
  { kind: "premier", search: (q) => `https://premier.one/search?query=${q}` },
  { kind: "smotrim", search: (q) => `https://smotrim.ru/search?query=${q}` },
  { kind: "mosfilm", search: (q) => `https://www.mosfilm.ru/search/?search=${q}` },
  { kind: "kion" },
  { kind: "wink" },
  { kind: "netflix" },
  { kind: "crunchyroll" },
];

/**
 * Кнопки «Где посмотреть», не больше одной на кинотеатр. Прямые ссылки всегда
 * на виду, под «Ещё» уходит только поиск. Оба списка пусты — блока нет.
 */
export function whereToWatch(media: CatalogMediaObject): {
  visible: WatchButton[];
  more: WatchButton[];
} {
  const visible: WatchButton[] = [];
  const more: WatchButton[] = [];
  if (!WATCHABLE.has(media.type) || media.info.releaseStatus === "announced")
    return { visible, more };

  // В английском ответе нет русского названия, а по английскому ищут плохо.
  const searchable = getLocale() === "ru";
  const query = encodeURIComponent(media.title);
  for (const { kind, search, primary } of CINEMAS) {
    const link = media.info.links?.find((item) => item.kind === kind);
    if (link) {
      visible.push({ ...link, action: "open" });
      continue;
    }
    if (!search || !searchable) continue;
    if (kind === "mosfilm" && !(media.type === "movie" && media.countries.includes("SU")))
      continue;
    (primary ? visible : more).push({ kind, url: search(query), action: "find" });
  }
  return { visible, more };
}

/** Названия, которые склоняются после «на». */
const RU_LOCATIVE: Readonly<Record<string, string>> = {
  kinopoisk: "Кинопоиске",
  mosfilm: "Мосфильме",
};

/** Наличие сервер не проверяет, поэтому «Открыть» и «Найти», а не «Смотреть». */
export function watchButtonLabel({ action, kind }: WatchButton): string {
  const name = linkLabel(kind);
  const ruName = RU_LOCATIVE[kind] ?? name;
  return action === "open"
    ? tr(`Открыть на ${ruName}`, `Open on ${name}`)
    : tr(`Найти на ${ruName}`, `Find on ${name}`);
}
