import { tr } from "../../../shared/i18n/index.ts";
import type { Format } from "./types.ts";

/** Что значит формат — одной строкой, при выборе формата. */
export function formatHint(format: Format): string {
  switch (format) {
    case "tiers":
      return tr("Раскладываете по уровням S, A, B…", "Sort items into tiers S, A, B…");
    case "ranked":
      return tr("Выстраиваете по местам от 1-го", "Rank items from 1st place down");
    case "collection":
      return tr("Просто собираете любимое", "Simply collect your favorites");
  }
}

function emptyBoardHint(format: Format): string {
  switch (format) {
    case "tiers":
      return tr("Перетащите элементы в тиры", "Drag items into tiers");
    case "ranked":
      return tr("Перетащите элементы по местам", "Drag items into places");
    case "collection":
      return tr("Перетащите элементы в подборку", "Drag items into the collection");
  }
}

/** Подсказка над доской расстановки. */
export function arrangeHint(format: Format, placed: boolean): string {
  return placed
    ? tr(
        "Расстановку видите только вы, пока не опубликуете",
        "Only you can see this arrangement until you publish it",
      )
    : emptyBoardHint(format);
}
