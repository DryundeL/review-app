import { tr } from "../../../shared/i18n/index.ts";
/** Название тира для показа: в черновике оно может быть пустым. */
export function tierLabel(name: string): string {
  return name.trim() === "" ? tr("Без названия", "Untitled") : name;
}
