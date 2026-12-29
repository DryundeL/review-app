import { storageImageUrl } from "./storageImageUrl.ts";

export function cosmeticImageUrls(raw: {
  background?: unknown;
  avatarFrame?: unknown;
  backdrop?: unknown;
  nameplate?: unknown;
  badge?: unknown;
}) {
  const background = storageImageUrl(raw.background);
  const avatarFrame = storageImageUrl(raw.avatarFrame);
  const backdrop = storageImageUrl(raw.backdrop);
  const nameplate = storageImageUrl(raw.nameplate);
  const badge = storageImageUrl(raw.badge);
  return {
    ...(background ? { background } : {}),
    ...(avatarFrame ? { avatarFrame } : {}),
    ...(backdrop ? { backdrop } : {}),
    ...(nameplate ? { nameplate } : {}),
    ...(badge ? { badge } : {}),
  };
}
