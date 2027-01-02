import type { ReactNode } from "react";
import type { MediaLink } from "../model/remote";
import { BRAND_ICON_PATHS } from "./brandIconPaths";

type Glyph = "globe" | "book" | "film" | "gamepad" | "clock" | "play" | "link";

/** Виды без логотипа в наборе — общий глиф по смыслу. */
const GLYPHS: Readonly<Record<string, Glyph>> = {
  official: "globe",
  shikimori: "book",
  mangaplus: "book",
  kakao: "book",
  novelupdates: "book",
  litres: "book",
  openlibrary: "book",
  mydramalist: "film",
  ivi: "film",
  okko: "film",
  kion: "film",
  wink: "film",
  premier: "film",
  start: "film",
  smotrim: "film",
  mosfilm: "film",
  xbox: "gamepad",
  nintendo: "gamepad",
  howlongtobeat: "clock",
  trailer: "play",
};

/** Обводочные глифы 24×24 в стиле интерфейса. */
const GLYPH_SHAPES: Record<Glyph, ReactNode> = {
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z" />
    </>
  ),
  book: (
    <path d="M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2Zm0 0v14" />
  ),
  film: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
    </>
  ),
  gamepad: (
    <>
      <path d="M7 7h10a5 5 0 0 1 4.9 6l-.6 3a2.5 2.5 0 0 1-4.3 1.2L15 15H9l-2 2.2A2.5 2.5 0 0 1 2.7 16l-.6-3A5 5 0 0 1 7 7Z" />
      <path d="M8 10v3M6.5 11.5h3M15.5 11h.01M17.5 12.5h.01" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  play: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8.5 5 3.5-5 3.5v-7Z" />
    </>
  ),
  link: (
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  ),
};

/** Трейлер бывает на YouTube или Vimeo — логотип по хосту ссылки. */
function trailerBrand(url: string): string | undefined {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "youtu.be" || host.endsWith("youtube.com")) return "youtube";
    if (host.endsWith("vimeo.com")) return "vimeo";
  } catch {
    // URL уже проверен парсером; на всякий случай — общий глиф.
  }
  return undefined;
}

function brandKey(link: MediaLink): string | undefined {
  const key = link.kind === "trailer" ? trailerBrand(link.url) : link.kind;
  return key && Object.hasOwn(BRAND_ICON_PATHS, key) ? key : undefined;
}

export function MediaLinkIcon({
  link,
  size = 16,
  className,
}: {
  link: MediaLink;
  size?: number;
  className?: string;
}) {
  const brand = brandKey(link);
  if (brand)
    return (
      <svg
        className={className}
        viewBox="0 0 24 24"
        width={size}
        height={size}
        aria-hidden
        focusable="false"
      >
        <path fill="currentColor" d={BRAND_ICON_PATHS[brand]} />
      </svg>
    );
  const glyph = Object.hasOwn(GLYPHS, link.kind) ? GLYPHS[link.kind]! : "link";
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {GLYPH_SHAPES[glyph]}
    </svg>
  );
}
