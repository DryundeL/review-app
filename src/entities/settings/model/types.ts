import type { ThemePreference } from "../../../shared/theme/theme.ts";

export type AppSettings = {
  isProfilePrivate: boolean;
  language: string;
  allowNotifications: boolean;
  /** Нет, пока бэкенд не отдаёт поле или прислал незнакомое значение. */
  theme?: ThemePreference;
};

export type PatchSettingsInput = {
  isProfilePrivate?: boolean;
  language?: string;
  allowNotifications?: boolean;
  theme?: ThemePreference;
};

export type NotificationSettingItem = {
  name: string;
  title: string;
  text: string;
  enabled: boolean;
};

export type NotificationSettings = {
  items: NotificationSettingItem[];
};

export type PatchNotificationSettingsInput = {
  items: Array<{ name: string; enabled: boolean }>;
};

/** Человек в карточке; name — ровно так, как он назван в body. */
export type NotificationActor = {
  id: string;
  name: string;
  photoUrl?: string;
};

export type InboxNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  /** Сколько людей в карточке, у battle_vote — сколько голосов в битве. */
  count: number;
  /** До трёх последних людей, новые первыми; у battle_vote пусто. */
  actors: NotificationActor[];
  subject: string | null;
  excerpt: string | null;
  actorId: string | null;
  reviewId: string | null;
  commentId: string | null;
  parentCommentId: string | null;
  resultId: string | null;
  battleId: string | null;
  isRead: boolean;
  createdAt: string;
};

export type InboxNotificationList = {
  items: InboxNotification[];
};

export type UnreadNotificationsCount = {
  count: number;
};
