import { tr } from "../../../shared/i18n/index.ts";
/** Структурный вид ApiError: файл тестируется без алиасов `@/`. */
export type ErrorLike = {
  status: number;
  code: string;
  message: string;
  details?: { field?: string; reason?: string; index?: number };
};

/** Что не так с объектом при публикации (422 VALIDATION_ERROR). */
export function publishFieldMessage(field?: string, index?: number): string | null {
  const item = index === undefined ? "" : ` ${index + 1}`;
  switch (field) {
    case "title":
      return tr("Не хватает: названия", "Missing: title");
    case "items":
      return tr("Не хватает: элементов", "Missing: items");
    case "items.title":
      return tr(
        `Не хватает: названия у элемента${item}`,
        `Missing: title for item${item}`,
      );
    case "items.image":
      return tr(
        `Не хватает: картинки у элемента${item}`,
        `Missing: image for item${item}`,
      );
    case "tiers.name":
      return tr(`Не хватает: названия у тира${item}`, `Missing: name for tier${item}`);
    case "entries":
      return tr("Не хватает: расстановки элементов", "Missing: item arrangement");
    default:
      return null;
  }
}

export type OwnerAction = "publish" | "other";

export function ownerActionMessage(error: ErrorLike, action: OwnerAction): string {
  if (error.status === 403 && error.code === "HIDDEN_BY_MODERATOR") {
    return tr("Скрыто модератором", "Hidden by a moderator");
  }
  if (error.status === 409 && error.code === "REVISION_CONFLICT") {
    return tr(
      "Объект изменился, обновите страницу",
      "This item has changed, refresh the page",
    );
  }
  if (error.details?.reason === "ultimate_required") {
    return fieldReasonMessage(error.details.reason) ?? error.message;
  }
  if (action === "publish" && error.status === 422 && error.code === "VALIDATION_ERROR") {
    return (
      publishFieldMessage(error.details?.field, error.details?.index) ?? error.message
    );
  }
  return error.message;
}

/** Ошибки POST /list-templates/:id/results. */
export function createResultMessage(error: ErrorLike): string {
  if (error.status === 409)
    return tr("Сначала опубликуйте шаблон", "Publish the template first");
  if (error.status === 403 && error.code === "HIDDEN_BY_MODERATOR") {
    return tr("Шаблон скрыт модератором", "The template is hidden by a moderator");
  }
  if (error.status === 422 && error.code === "QUOTA_EXCEEDED") {
    return tr("Достигнут лимит: 200 топов", "Limit reached: 200 tops");
  }
  return error.message;
}

/** [ru, en]; строка выбирается при вызове, не при импорте. */
const REASON_MESSAGES: Readonly<Record<string, readonly [string, string]>> = {
  required: ["Обязательное поле", "Required field"],
  too_long: ["Слишком длинно", "Too long"],
  too_many: ["Слишком много", "Too many"],
  duplicate: ["Повторяется", "Duplicate"],
  immutable: ["Нельзя изменить после публикации", "Cannot be changed after publishing"],
  invalid: ["Неверное значение", "Invalid value"],
  ultimate_required: [
    "Больше 50 элементов и 10 тиров — с review-hub ultimate",
    "More than 50 items and 10 tiers come with review-hub ultimate",
  ],
  type_mismatch: ["Другой тип произведения", "Different media type"],
};

/** Текст для подсветки поля по `details.reason` (422 VALIDATION_ERROR). */
export function fieldReasonMessage(reason?: string): string | null {
  return reason !== undefined && Object.hasOwn(REASON_MESSAGES, reason)
    ? tr(...REASON_MESSAGES[reason]!)
    : null;
}
