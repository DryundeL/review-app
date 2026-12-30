import type {
  BattleDuration,
  BattleInput,
  BattleOptionInput,
} from "../../../entities/battle/model/types.ts";
import type { SearchMediaHit } from "../../../entities/search/model/types.ts";
import { displayImageUrl } from "../../../shared/lib/imageUrl.ts";
import type { MediaType } from "../../../shared/types/media.ts";

export const LIMITS = { text: 150, minOptions: 2, maxOptions: 8 } as const;

/** Without the subscription the server takes 4 options. */
export function maxOptions(withoutUltimate: boolean): 4 | 8 {
  return withoutUltimate ? 4 : LIMITS.maxOptions;
}

export type DraftOption = {
  key: string;
  title: string;
  /** Произведение каталога; title здесь — исходное название. */
  catalog?: { type: MediaType; id: string; title: string };
  /** Загруженное фото; у варианта из каталога заменяет постер. */
  imageId?: string;
  /** Картинка для показа: своё фото или постер. */
  imageUrl?: string;
};

export type BattleDraft = {
  question: string;
  options: DraftOption[];
  /** null: the battle never ends. */
  durationDays: BattleDuration | null;
};

export function newOption(): DraftOption {
  return { key: crypto.randomUUID(), title: "" };
}

export function newDraft(): BattleDraft {
  return { question: "", options: [newOption(), newOption()], durationDays: null };
}

/** Одна строка без управляющих символов: их сервер отклоняет. */
function cleanText(text: string): string {
  return text.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim();
}

function isTextReady(text: string): boolean {
  const length = Array.from(cleanText(text)).length;
  return length > 0 && length <= LIMITS.text;
}

export function optionFromCatalog(key: string, hit: SearchMediaHit): DraftOption {
  const imageUrl = displayImageUrl(hit.posterUrl);
  return {
    key,
    // Названия каталога бывают длиннее лимита битвы.
    title: Array.from(hit.title).slice(0, LIMITS.text).join("").trim(),
    catalog: { type: hit.type, id: hit.id, title: hit.title },
    ...(imageUrl ? { imageUrl } : {}),
  };
}

export function isOptionEmpty(option: DraftOption): boolean {
  return option.title === "" && !option.catalog && !option.imageUrl;
}

export function isDraftDirty(draft: BattleDraft): boolean {
  return (
    draft.question !== "" ||
    draft.durationDays !== null ||
    draft.options.some((option) => !isOptionEmpty(option))
  );
}

export function isDraftReady(draft: BattleDraft): boolean {
  return (
    isTextReady(draft.question) &&
    draft.options.length >= LIMITS.minOptions &&
    draft.options.length <= LIMITS.maxOptions &&
    draft.options.every((option) => isTextReady(option.title) && option.imageUrl)
  );
}

function toOptionInput(option: DraftOption): BattleOptionInput {
  const title = cleanText(option.title);
  const { catalog, imageId } = option;
  if (!catalog) return { title, imageId: imageId ?? "" };
  return {
    mediaObjectType: catalog.type,
    mediaObjectId: catalog.id,
    // Название и постер сервер берёт сам; шлём только то, что автор заменил.
    ...(title !== catalog.title ? { title } : {}),
    ...(imageId ? { imageId } : {}),
  };
}

export function toBattleInput(draft: BattleDraft): BattleInput {
  return {
    question: cleanText(draft.question),
    options: draft.options.map(toOptionInput),
    ...(draft.durationDays ? { durationDays: draft.durationDays } : {}),
  };
}
