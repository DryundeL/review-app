import { tr } from "../../../shared/i18n/index.ts";

/** Structural view of ApiError: this file is tested without the `@/` aliases. */
type ErrorLike = {
  status?: number;
  code?: string;
  message: string;
  details?: { reason?: string };
};

/** [ru, en], keyed by the reason of a refusal or by the code of an error. */
const TEXTS: Readonly<Record<string, readonly [string, string]>> = {
  ultimate_required: [
    "Добавлять произведения можно с review-hub ultimate.",
    "Adding titles comes with review-hub ultimate.",
  ],
  unsupported_site: [
    "Этот сайт не подходит. Нужна ссылка с одного из сайтов под полем.",
    "This site is not supported. Use a link from one of the sites under the field.",
  ],
  not_a_title: [
    "Это не страница произведения. Откройте его страницу и скопируйте адрес.",
    "This is not a page of a title. Open its page and copy the address.",
  ],
  not_found: [
    "По этой ссылке ничего не нашлось. Попробуйте ссылку с другого сайта.",
    "Nothing was found by this link. Try a link from another site.",
  ],
  unsupported_kind: [
    "Такое в каталог не добавить. Подходят целые фильмы, сериалы, книги и комиксы, а для игры нужна ссылка из Steam.",
    "This cannot be added. Whole films, series, books and comics fit, and a game needs a link from Steam.",
  ],
  use_shikimori: [
    "Для аниме и манги нужна ссылка с Shikimori или MyAnimeList.",
    "For anime and manga use a link from Shikimori or MyAnimeList.",
  ],
  adult: [
    "Произведения только для взрослых в каталог не добавляются.",
    "Adults-only titles are not added to the catalog.",
  ],
  RATE_LIMITED: [
    "Слишком много ссылок подряд. Попробуйте позже.",
    "Too many links in a row. Try again later.",
  ],
  TITLES_LIMIT: [
    "Сегодня уже добавлено 10. Следующее можно добавить позже.",
    "10 titles are already added today. You can add the next one later.",
  ],
  SOURCE_UNAVAILABLE: [
    "Источник не отвечает. Попробуйте позже.",
    "The source does not answer. Try again later.",
  ],
};

export function needsUltimate(error: ErrorLike): boolean {
  return error.details?.reason === "ultimate_required";
}

export function addTitleErrorText(error: ErrorLike): string {
  for (const key of [error.details?.reason, error.code])
    if (key && Object.hasOwn(TEXTS, key)) return tr(...TEXTS[key]!);
  // The other 4xx answers are written for developers.
  if (error.status === 0 || (error.status ?? 0) >= 500) return error.message;
  return tr(
    "Не получилось. Проверьте ссылку и попробуйте ещё раз.",
    "It did not work. Check the link and try again.",
  );
}
