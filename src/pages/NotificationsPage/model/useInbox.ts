import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import {
  fetchUnreadNotificationsCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type UnreadNotificationsCount,
} from "@/entities/settings";
import {
  INBOX_PAGE_SIZE,
  markPagesRead,
  nextInboxOffset,
  uniqueInboxItems,
  type InboxPages,
} from "./inboxPages";

const LIST_KEY = ["notifications"] as const;
const UNREAD_KEY = ["notifications-unread"] as const;
const READ_KEY = ["notifications-read"] as const;

export function useInbox() {
  const queryClient = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: LIST_KEY,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      listNotifications({ limit: INBOX_PAGE_SIZE, offset: pageParam }, signal),
    getNextPageParam: nextInboxOffset,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  const unreadQuery = useQuery({
    queryKey: UNREAD_KEY,
    queryFn: ({ signal }) => fetchUnreadNotificationsCount(signal),
  });
  const unreadCount = unreadQuery.data?.count;

  const seenUnread = useRef(unreadCount);
  useEffect(() => {
    const previous = seenUnread.current;
    seenUnread.current = unreadCount;
    if (previous === undefined || previous === unreadCount) return;
    // Счётчик изменили мы сами: список обновит onSettled мутации.
    if (queryClient.isMutating({ mutationKey: READ_KEY }) > 0) return;
    void queryClient.invalidateQueries({ queryKey: LIST_KEY });
    void queryClient.invalidateQueries({ queryKey: ["follow-requests"] });
  }, [queryClient, unreadCount]);

  return { query, items: uniqueInboxItems(query.data), unreadCount: unreadCount ?? 0 };
}

/** Отметить прочитанной карточку по id, без id — все. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: READ_KEY,
    mutationFn: (id: string | undefined) =>
      id === undefined ? markAllNotificationsRead() : markNotificationRead(id),
    onMutate: async (id) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: LIST_KEY }),
        queryClient.cancelQueries({ queryKey: UNREAD_KEY }),
      ]);
      const list = queryClient.getQueryData<InboxPages>(LIST_KEY);
      const unread = queryClient.getQueryData<UnreadNotificationsCount>(UNREAD_KEY);

      if (list) queryClient.setQueryData<InboxPages>(LIST_KEY, markPagesRead(list, id));
      if (id === undefined) {
        queryClient.setQueryData<UnreadNotificationsCount>(UNREAD_KEY, { count: 0 });
      } else if (
        unread &&
        uniqueInboxItems(list).some((item) => item.id === id && !item.isRead)
      ) {
        queryClient.setQueryData<UnreadNotificationsCount>(UNREAD_KEY, {
          count: Math.max(0, unread.count - 1),
        });
      }
      return { list, unread };
    },
    onError: (_error, _id, context) => {
      if (context?.list) queryClient.setQueryData(LIST_KEY, context.list);
      if (context?.unread) queryClient.setQueryData(UNREAD_KEY, context.unread);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: LIST_KEY }),
        queryClient.invalidateQueries({ queryKey: UNREAD_KEY }),
      ]),
  });
}
