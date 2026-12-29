/** Test-only: author cosmetics for the parsers' tests. */
export const cosmetics = {
  avatarFrame: "/storage/gamification/ultimate_emerald_frame.webp",
  nameplate: "/storage/gamification/ultimate_emerald_nameplate.webp",
  badge: "/storage/gamification/badge_movie.webp",
};

export const unsafeCosmetics = {
  avatarFrame: "//evil.test/a.webp",
  nameplate: "//evil.test/a.webp",
  badge: "//evil.test/a.webp",
};

export const pickCosmetics = (author?: {
  avatarFrame?: string;
  nameplate?: string;
  badge?: string;
}) => ({
  avatarFrame: author?.avatarFrame,
  nameplate: author?.nameplate,
  badge: author?.badge,
});

export const noCosmetics = {
  avatarFrame: undefined,
  nameplate: undefined,
  badge: undefined,
};
