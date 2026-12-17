import { z } from "zod";
import { unexpectedResponseError } from "../../../shared/api/errors.ts";
import { safeHttpsUrl } from "../../../shared/lib/safeHttpsUrl.ts";
import { isMediaType, type MediaType } from "../../../shared/types/media.ts";
import type { CompletionItem, CompletionList, CompletionState } from "../model/types.ts";

const timestamp = z
  .string()
  .refine((value) => value.length <= 64 && Number.isFinite(Date.parse(value)));

const stateSchema = z.union([
  z.object({ completed: z.literal(true), completedAt: timestamp }),
  z.object({ completed: z.literal(false) }),
]);

const itemSchema = z.object({
  mediaObject: z.object({
    id: z.string().uuid(),
    type: z.custom<MediaType>((value) => isMediaType(value)),
    title: z.string().min(1).max(256),
    originalTitle: z.string().max(256).nullish(),
    posterUrl: z.string().nullish(),
  }),
  completedAt: timestamp,
});

const listSchema = z.object({
  items: z.array(z.unknown()),
  total: z.number().int().nonnegative(),
});

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
}

export function parseCompletionStateText(text: string): CompletionState {
  const result = stateSchema.safeParse(parseJson(text));
  if (!result.success) throw unexpectedResponseError();
  return result.data.completed
    ? { completed: true, completedAt: result.data.completedAt }
    : { completed: false };
}

function toItem(raw: z.infer<typeof itemSchema>): CompletionItem {
  const { mediaObject } = raw;
  const posterUrl = safeHttpsUrl(mediaObject.posterUrl ?? undefined);
  const originalTitle = mediaObject.originalTitle?.trim();
  return {
    mediaObject: {
      id: mediaObject.id,
      type: mediaObject.type,
      title: mediaObject.title,
      ...(originalTitle ? { originalTitle } : {}),
      ...(posterUrl ? { posterUrl } : {}),
    },
    completedAt: raw.completedAt,
  };
}

/** Элементы с неизвестным типом или битыми полями пропускаются, а не роняют вкладку. */
export function parseCompletionListText(text: string): CompletionList {
  const result = listSchema.safeParse(parseJson(text));
  if (!result.success) throw unexpectedResponseError();
  const items: CompletionItem[] = [];
  for (const raw of result.data.items) {
    const item = itemSchema.safeParse(raw);
    if (item.success) items.push(toItem(item.data));
  }
  return { items, total: result.data.total };
}
