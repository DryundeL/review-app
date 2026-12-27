import type {
  InboxNotification,
  InboxNotificationList,
} from "../../../entities/settings/model/types.ts";

export const INBOX_PAGE_SIZE = 20;

export type InboxPages = { pages: InboxNotificationList[]; pageParams: unknown[] };

export function nextInboxOffset(
  last: InboxNotificationList,
  pages: readonly InboxNotificationList[],
): number | undefined {
  if (last.items.length < INBOX_PAGE_SIZE) return undefined;
  return pages.reduce((sum, page) => sum + page.items.length, 0);
}

/** Карточки поднимаются наверх, и страницы пересекаются: остаётся первая из повторов. */
export function uniqueInboxItems(data: InboxPages | undefined): InboxNotification[] {
  const byId = new Map<string, InboxNotification>();
  for (const page of data?.pages ?? [])
    for (const item of page.items) if (!byId.has(item.id)) byId.set(item.id, item);
  return [...byId.values()];
}

/** Отмечает прочитанной одну карточку, без id — все. */
export function markPagesRead(data: InboxPages, id?: string): InboxPages {
  return {
    ...data,
    pages: data.pages.map((page) => ({
      items: page.items.map((item) =>
        !item.isRead && (id === undefined || item.id === id)
          ? { ...item, isRead: true }
          : item,
      ),
    })),
  };
}
