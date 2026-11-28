import type { Format } from "./types.ts";

/** Что значит формат — одной строкой, при выборе формата. */
export const FORMAT_HINTS: Record<Format, string> = {
  tiers: "Раскладываете по уровням S, A, B…",
  ranked: "Выстраиваете по местам от 1-го",
  collection: "Просто собираете любимое",
};

const EMPTY_BOARD_HINTS: Record<Format, string> = {
  tiers: "Перетащите элементы в тиры",
  ranked: "Перетащите элементы по местам",
  collection: "Перетащите элементы в подборку",
};

/** Подсказка над доской расстановки. */
export function arrangeHint(format: Format, placed: boolean): string {
  return placed ? "Расстановку видите только вы, пока не опубликуете" : EMPTY_BOARD_HINTS[format];
}
