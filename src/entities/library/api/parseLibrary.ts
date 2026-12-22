import { z } from "zod";
import { unexpectedResponseError } from "../../../shared/api/errors.ts";
import { safeHttpsUrl } from "../../../shared/lib/safeHttpsUrl.ts";
import { isMediaType, type MediaType } from "../../../shared/types/media.ts";
import {
  LIBRARY_STATUSES,
  type LibraryEntry,
  type LibraryItem,
  type LibraryPage,
} from "../model/types.ts";

const timestamp = z
  .string()
  .refine((value) => value.length <= 64 && Number.isFinite(Date.parse(value)));
const count = z.number().int().nonnegative();
const rating = z.number().int().min(1).max(10);

const entrySchema = z.object({
  status: z.enum(LIBRARY_STATUSES),
  progress: count.nullable(),
  progressTotal: count.nullable(),
  progressUnit: z.enum(["episodes", "chapters", "pages"]).nullable(),
  rating: rating.nullable(),
  reviewRating: rating.nullable(),
  reviewId: z.string().uuid().nullable(),
  startedAt: timestamp.nullable(),
  completedAt: timestamp.nullable(),
  updatedAt: timestamp,
});

const entryBodySchema = z.object({ entry: entrySchema.nullable() });

const itemSchema = z.object({
  mediaObject: z.object({
    id: z.string().uuid(),
    type: z.custom<MediaType>((value) => isMediaType(value)),
    title: z.string().min(1).max(256),
    originalTitle: z.string().max(256).nullish(),
    posterUrl: z.string().nullish(),
  }),
  entry: entrySchema,
});

const pageSchema = z.object({
  items: z.array(z.unknown()),
  total: count,
  statusCounts: z.object({
    planned: count,
    inProgress: count,
    completed: count,
    dropped: count,
  }),
});

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
}

/** `null` — произведения нет в библиотеке. */
export function parseEntryText(text: string): LibraryEntry | null {
  const result = entryBodySchema.safeParse(parseJson(text));
  if (!result.success) throw unexpectedResponseError();
  return result.data.entry;
}

/** Ответ PATCH: запись обязана быть. */
export function parseSavedEntryText(text: string): LibraryEntry {
  const entry = parseEntryText(text);
  if (!entry) throw unexpectedResponseError();
  return entry;
}

function toItem({ mediaObject, entry }: z.infer<typeof itemSchema>): LibraryItem {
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
    entry,
  };
}

/** Элементы с неизвестным типом или битыми полями пропускаются, а не роняют вкладку. */
export function parseLibraryPageText(text: string): LibraryPage {
  const result = pageSchema.safeParse(parseJson(text));
  if (!result.success) throw unexpectedResponseError();
  const items: LibraryItem[] = [];
  for (const raw of result.data.items) {
    const item = itemSchema.safeParse(raw);
    if (item.success) items.push(toItem(item.data));
  }
  const { inProgress, ...counts } = result.data.statusCounts;
  return {
    items,
    total: result.data.total,
    statusCounts: { ...counts, in_progress: inProgress },
  };
}
