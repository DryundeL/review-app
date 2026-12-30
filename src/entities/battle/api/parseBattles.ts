import { z } from "zod";
import { unexpectedResponseError } from "../../../shared/api/errors.ts";
import { cosmeticImageUrls } from "../../../shared/lib/cosmeticImageUrls.ts";
import { displayImageUrl } from "../../../shared/lib/imageUrl.ts";
import { isMediaType } from "../../../shared/types/media.ts";
import type { Battle, BattleOption, BattlePage, BattlePoll } from "../model/types.ts";

const uuid = z.string().uuid();
const count = z.number().int().nonnegative();

const optionSchema = z.object({
  id: uuid,
  title: z.string().min(1),
  imageUrl: z.unknown(),
  mediaObjectType: z.string().nullish(),
  mediaObjectId: z.string().nullish(),
  votesCount: count.nullish(),
});

/** Блок `battle` элемента ленты; у самой битвы эти поля лежат на верхнем уровне. */
export const battlePollSchema = z.object({
  votesCount: count,
  viewerOptionId: uuid.nullish(),
  options: z.array(optionSchema).min(2).max(8),
  // Missing in the answer of a server that knows no end: the battle goes on.
  endsAt: z.string().datetime({ offset: true }).nullish(),
  ended: z.boolean().nullish(),
});

const battleSchema = battlePollSchema.extend({
  id: uuid,
  question: z.string().min(1),
  author: z.object({
    id: uuid,
    username: z.string().nullish(),
    photoUrl: z.unknown().optional(),
    avatarFrame: z.unknown().optional(),
    nameplate: z.unknown().optional(),
    badge: z.unknown().optional(),
  }),
  moderation: z.string().nullish(),
  createdAt: z.string(),
});

const pageSchema = z.object({
  items: z.array(battleSchema),
  nextCursor: z.string().nullish(),
});

function toOption(raw: z.infer<typeof optionSchema>): BattleOption {
  const imageUrl = displayImageUrl(raw.imageUrl);
  const { mediaObjectType: type, mediaObjectId } = raw;
  const id = uuid.safeParse(mediaObjectId);
  return {
    id: raw.id,
    title: raw.title,
    ...(imageUrl ? { imageUrl } : {}),
    // Неизвестный тип или неполная пара — вариант остаётся, просто без ссылки.
    ...(isMediaType(type) && id.success ? { mediaObject: { type, id: id.data } } : {}),
    ...(raw.votesCount != null ? { votesCount: raw.votesCount } : {}),
  };
}

export function toBattlePoll(raw: z.infer<typeof battlePollSchema>): BattlePoll {
  return {
    votesCount: raw.votesCount,
    ...(raw.viewerOptionId ? { viewerOptionId: raw.viewerOptionId } : {}),
    options: raw.options.map(toOption),
    ...(raw.endsAt ? { endsAt: raw.endsAt } : {}),
    ended: raw.ended ?? false,
  };
}

function toBattle(raw: z.infer<typeof battleSchema>): Battle {
  const photoUrl = displayImageUrl(raw.author.photoUrl);
  return {
    id: raw.id,
    question: raw.question,
    author: {
      id: raw.author.id,
      username: raw.author.username ?? "",
      ...(photoUrl ? { photoUrl } : {}),
      ...cosmeticImageUrls(raw.author),
    },
    ...toBattlePoll(raw),
    ...(raw.moderation === "hidden" ? { moderation: "hidden" as const } : {}),
    createdAt: raw.createdAt,
  };
}

function parseWith<T>(schema: z.ZodType<T>, text: string): T {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  return parsed.data;
}

export function parseBattleText(text: string): Battle {
  return toBattle(parseWith(battleSchema, text));
}

export function parseBattlePageText(text: string): BattlePage {
  const page = parseWith(pageSchema, text);
  return { items: page.items.map(toBattle), nextCursor: page.nextCursor || null };
}
