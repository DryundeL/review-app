import { z } from "zod";
import { unexpectedResponseError } from "../../../shared/api/errors.ts";
import { displayImageUrl } from "../../../shared/lib/imageUrl.ts";
import { THEME_PREFERENCES } from "../../../shared/theme/theme.ts";
import type {
  AppSettings,
  InboxNotificationList,
  NotificationSettings,
  UnreadNotificationsCount,
} from "../model/types.ts";

const settingsSchema = z.object({
  isProfilePrivate: z.boolean(),
  language: z.string().min(2).max(16),
  allowNotifications: z.boolean(),
  // Незнакомая тема с бэкенда не ломает экран настроек: остаётся локальная.
  theme: z.enum(THEME_PREFERENCES).optional().catch(undefined),
});

const notificationItemSchema = z.object({
  name: z.string().min(1).max(64),
  title: z.string().min(1).max(128),
  text: z.string().min(1).max(512),
  enabled: z.boolean(),
});

const notificationSettingsSchema = z.object({
  items: z.array(notificationItemSchema),
});

const uuid = z.string().uuid();

const actorSchema = z
  .object({ id: uuid, name: z.string().min(1), photoUrl: z.unknown().optional() })
  .transform(({ id, name, photoUrl: rawPhotoUrl }) => {
    const photoUrl = displayImageUrl(rawPhotoUrl);
    return { id, name, ...(photoUrl ? { photoUrl } : {}) };
  });

// count, actors, subject, excerpt, resultId и battleId старый API не присылает.
const inboxItemSchema = z.object({
  id: uuid,
  type: z.string().min(1).max(64),
  title: z.string().min(1).max(128),
  body: z.string().min(1).max(1024),
  count: z.number().int().nonnegative().default(1),
  actors: z.array(actorSchema).default([]),
  subject: z
    .string()
    .nullish()
    .transform((value) => value || null),
  excerpt: z
    .string()
    .nullish()
    .transform((value) => value || null),
  actorId: uuid.nullish().transform((value) => value ?? null),
  reviewId: uuid.nullish().transform((value) => value ?? null),
  commentId: uuid.nullish().transform((value) => value ?? null),
  parentCommentId: uuid.nullish().transform((value) => value ?? null),
  resultId: uuid.nullish().transform((value) => value ?? null),
  battleId: uuid.nullish().transform((value) => value ?? null),
  isRead: z.boolean(),
  createdAt: z.string().min(1),
});

const inboxListSchema = z.object({
  items: z.array(inboxItemSchema),
});

const unreadCountSchema = z.object({
  count: z.number().int().nonnegative(),
});

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
}

export function parseSettingsText(text: string): AppSettings {
  const parsed = settingsSchema.safeParse(parseJson(text));
  if (!parsed.success) throw unexpectedResponseError();
  const { theme, ...settings } = parsed.data;
  return theme === undefined ? settings : { ...settings, theme };
}

export function parseNotificationSettingsText(text: string): NotificationSettings {
  const parsed = notificationSettingsSchema.safeParse(parseJson(text));
  if (!parsed.success) throw unexpectedResponseError();
  return parsed.data;
}

export function parseInboxNotificationsText(text: string): InboxNotificationList {
  const parsed = inboxListSchema.safeParse(parseJson(text));
  if (!parsed.success) throw unexpectedResponseError();
  return parsed.data;
}

export function parseUnreadCountText(text: string): UnreadNotificationsCount {
  const parsed = unreadCountSchema.safeParse(parseJson(text));
  if (!parsed.success) throw unexpectedResponseError();
  return parsed.data;
}
