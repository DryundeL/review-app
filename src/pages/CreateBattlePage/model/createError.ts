import { tr } from "../../../shared/i18n/index.ts";

/** Структурный вид ApiError: файл тестируется без алиасов `@/`. */
type ErrorLike = {
  status: number;
  code: string;
  message: string;
  details?: { field?: string; reason?: string; index?: number };
};

export type CreateError = {
  /** Номер варианта, у которого показать ошибку. */
  option?: number;
  question?: boolean;
  text: string;
};

/** [ru, en]; строка выбирается при вызове, не при импорте. */
const TEXT_REASONS: Readonly<Record<string, readonly [string, string]>> = {
  required: ["Обязательное поле", "Required field"],
  too_long: ["Не больше 150 символов", "No more than 150 characters"],
};

const OPTION_REASONS: Readonly<Record<string, readonly [string, string]>> = {
  "options.image/required": ["Добавьте фото", "Add a photo"],
  "options.imageId/too_large": [
    "Фото больше 100 КБ, выберите другое",
    "The photo is larger than 100 KB, choose another one",
  ],
  "options.imageId/invalid": [
    "Фото недоступно, загрузите его ещё раз",
    "The photo is unavailable, upload it again",
  ],
  "options.mediaObjectId/duplicate": [
    "Это произведение уже добавлено",
    "This title is already added",
  ],
  "options.mediaObjectId/invalid": [
    "Произведение недоступно в каталоге",
    "The title is unavailable in the catalog",
  ],
};

const ULTIMATE_FIELDS: Readonly<Record<string, readonly [string, string]>> = {
  options: [
    "Больше 4 вариантов — с review-hub ultimate",
    "More than 4 options come with review-hub ultimate",
  ],
  durationDays: [
    "Срок битвы — с review-hub ultimate",
    "The end of a battle comes with review-hub ultimate",
  ],
};

function lookup(
  map: Readonly<Record<string, readonly [string, string]>>,
  key: string,
): string {
  return Object.hasOwn(map, key)
    ? tr(...map[key]!)
    : tr("Неверное значение", "Invalid value");
}

/** Где и какой текст показать, если сервер не принял битву. */
export function createError(error: ErrorLike): CreateError {
  if (error.code === "QUOTA_EXCEEDED")
    return { text: tr("Не больше 20 битв в сутки", "No more than 20 battles per day") };
  const { field = "", reason = "", index } = error.details ?? {};
  if (reason === "ultimate_required") return { text: lookup(ULTIMATE_FIELDS, field) };
  if (error.status === 422 && field === "question")
    return { question: true, text: lookup(TEXT_REASONS, reason) };
  if (error.status === 422 && index !== undefined)
    return {
      option: index,
      text:
        field === "options.title"
          ? lookup(TEXT_REASONS, reason)
          : lookup(OPTION_REASONS, `${field}/${reason}`),
    };
  // Остальные 4xx бэкенд описывает технически — показываем общий текст.
  return {
    text:
      error.status === 0 || error.status === 429 || error.status >= 500
        ? error.message
        : tr(
            "Не удалось опубликовать битву. Проверьте поля и попробуйте ещё раз.",
            "Could not publish the battle. Check the fields and try again.",
          ),
  };
}
