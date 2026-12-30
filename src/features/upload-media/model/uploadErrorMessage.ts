import { ApiError } from "../../../shared/api/errors.ts";
import { tr } from "../../../shared/i18n/index.ts";

/** Why a photo was not uploaded, for the person who chose it. */
export function uploadErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429)
    return tr(
      "Слишком много загрузок. Попробуйте через час.",
      "Too many uploads. Try again in an hour.",
    );
  return error instanceof Error
    ? error.message
    : tr("Не удалось загрузить фото.", "Could not upload the photo.");
}
