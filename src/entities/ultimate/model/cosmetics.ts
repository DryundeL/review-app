import type { MediaType } from "../../../shared/types/media.ts";

export type UltimateSet = "emerald" | "sapphire" | "amethyst";

export const ULTIMATE_BADGE_TYPES = [
  "manga",
  "manhwa",
  "manhua",
  "light_novel",
  "comic",
  "book",
  "series",
  "movie",
  "anime_series",
  "anime_movie",
  "cartoon_series",
  "cartoon_movie",
  "dorama",
  "game",
] as const satisfies readonly MediaType[];

/** The codes of these items are fixed by the shop migrations. */
export function ultimateSetImages(set: UltimateSet) {
  const image = (kind: string) => `/storage/gamification/ultimate_${set}_${kind}.webp`;
  return {
    avatarFrame: image("frame"),
    background: image("background"),
    backdrop: image("backdrop"),
    nameplate: image("nameplate"),
  };
}

export function ultimateBadgeImage(type: (typeof ULTIMATE_BADGE_TYPES)[number]): string {
  return `/storage/gamification/badge_${type}.webp`;
}
