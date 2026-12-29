import {
  bodyHasText,
  reviewBodyText,
  unicodeLength,
} from "../../../shared/lib/reviewBody.ts";
import type { CreateReviewInput, ReviewStatus } from "@/entities/review";
import { intlLocale, tr } from "../../../shared/i18n/index.ts";
import { isMediaType } from "../../../shared/types/media.ts";

export type ReviewDraft = CreateReviewInput;
export function toCreatePayload(
  draft: ReviewDraft,
  status: ReviewStatus,
  maxBody: number,
):
  | { ok: true; payload: CreateReviewInput }
  | { ok: false; message: string; field: string; reason?: "over_limit" } {
  const invalid = (field: string, message: string, reason?: "over_limit") => ({
    ok: false as const,
    field,
    message,
    reason,
  });
  // Сервер проверяет сначала тип, затем id — тот же порядок.
  if (!isMediaType(draft.mediaObjectType))
    return invalid(
      "mediaObjectType",
      tr("Выберите произведение из каталога.", "Choose a title from the catalog."),
    );
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      draft.mediaObjectId,
    )
  )
    return invalid(
      "mediaObjectId",
      tr("Выберите произведение из каталога.", "Choose a title from the catalog."),
    );
  if (unicodeLength(draft.title) > 256)
    return invalid(
      "title",
      tr(
        "Заголовок длиннее 256 символов.",
        "The headline is longer than 256 characters.",
      ),
    );
  if (/[<>]/.test(draft.title))
    return invalid(
      "title",
      tr(
        "Заголовок не должен содержать < или >.",
        "The headline must not contain < or >.",
      ),
    );
  if (
    draft.rating !== null &&
    (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 10)
  )
    return invalid(
      "rating",
      tr("Оценка должна быть от 1 до 10.", "The rating must be between 1 and 10."),
    );
  if (unicodeLength(reviewBodyText(draft.body)) > maxBody) {
    const max = maxBody.toLocaleString(intlLocale());
    return invalid(
      "body",
      tr(`Текст длиннее ${max} символов.`, `The text is longer than ${max} characters.`),
      // Not the server's "too_long": this message already names the limit and is shown as is.
      "over_limit",
    );
  }
  if (
    new TextEncoder().encode(
      JSON.stringify({ ...draft, revision: Number.MAX_SAFE_INTEGER }),
    ).length >
    640 * 1024
  )
    return invalid(
      "body",
      tr(
        "Размер запроса превышает 640 КБ. Упростите форматирование.",
        "The request exceeds 640 KB. Simplify the formatting.",
      ),
    );
  if (status === "published") {
    if (draft.rating === null)
      return invalid(
        "rating",
        tr("Для публикации укажите оценку.", "Add a rating to publish."),
      );
    if (!bodyHasText(draft.body))
      return invalid(
        "body",
        tr("Для публикации нужен текст.", "Add some text to publish."),
      );
  }
  return { ok: true, payload: { ...draft } };
}
