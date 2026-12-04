import { isMediaType, mediaTypeLabel } from "../../../shared/types/media.ts";
import { tr } from "../../../shared/i18n/index.ts";

/** Зарезервированный typeCode смешанного шаблона: произведения любых типов. */
export const MIXED_TYPE_CODE = "mixed";

export function mixedTypeLabel(): string {
  return tr("Смешанный", "Mixed");
}

export function isMixedType(typeCode: string): boolean {
  return typeCode === MIXED_TYPE_CODE;
}

/** Подпись типа топа или шаблона; null — неизвестный код (не показываем). */
export function listTypeLabel(typeCode: string): string | null {
  if (isMixedType(typeCode)) return mixedTypeLabel();
  return isMediaType(typeCode) ? mediaTypeLabel(typeCode) : null;
}

/** Подпись типа элемента (только у произведений из каталога). */
export function itemTypeLabel(mediaType: string | undefined): string | null {
  return mediaType && isMediaType(mediaType) ? mediaTypeLabel(mediaType) : null;
}
