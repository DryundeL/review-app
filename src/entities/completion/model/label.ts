import { tr } from "../../../shared/i18n/index.ts";
import type { MediaType } from "../../../shared/types/media.ts";

type CompletionVerb = "read" | "played" | "watched";

const READ_TYPES: ReadonlySet<MediaType> = new Set<MediaType>([
  "book",
  "light_novel",
  "manga",
  "manhwa",
  "manhua",
  "comic",
]);

/** Сервер хранит одну отметку; глагол выбирает клиент по типу произведения. */
export function completionVerb(type: MediaType): CompletionVerb {
  if (READ_TYPES.has(type)) return "read";
  if (type === "game") return "played";
  return "watched";
}

/** Подпись отметки: «Прочитал», «Сыграл» или «Посмотрел». */
export function completionLabel(type: MediaType): string {
  switch (completionVerb(type)) {
    case "read":
      return tr("Прочитал", "Read");
    case "played":
      return tr("Сыграл", "Played");
    case "watched":
      return tr("Посмотрел", "Watched");
  }
}
