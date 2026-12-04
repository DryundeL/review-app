import { tr } from "../../../shared/i18n/index.ts";
export const MAX_IMAGE_BYTES = 307_200;
const ALLOWED_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

/** Удобство для пользователя: сервер всё равно проверяет размер и формат сам. */
export function validateImageFile(file: { size: number; type: string }): string | null {
  if (!ALLOWED_TYPES.has(file.type))
    return tr("Поддерживаются JPEG, PNG и WebP", "Only JPEG, PNG and WebP are supported");
  if (file.size <= 0) return tr("Файл пустой", "The file is empty");
  if (file.size > MAX_IMAGE_BYTES)
    return tr("Файл больше 300 КБ", "The file is larger than 300 KB");
  return null;
}
