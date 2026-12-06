import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchNotificationSettings,
  fetchSettings,
  fetchUnreadNotificationsCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  patchNotificationSettings,
  type InboxNotification,
  type InboxNotificationList,
  type UnreadNotificationsCount,
} from "@/entities/settings";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { ApiError } from "@/shared/api";
import { Button, CommentsIcon, LikeIcon, Modal } from "@/shared/ui";
import "./NotificationsPage.css";
import { intlLocale, tr } from "@/shared/i18n";

export function NotificationsPage() {
  const [prefsOpen, setPrefsOpen] = useState(false);
  const queryClient = useQueryClient();

  const inboxQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: ({ signal }) => listNotifications({ limit: 20, offset: 0 }, signal),
  });

  const unreadQuery = useQuery({
    queryKey: ["notifications-unread"],
    queryFn: ({ signal }) => fetchUnreadNotificationsCount(signal),
  });

  const prefsQuery = useQuery({
    queryKey: ["notification-settings"],
    queryFn: ({ signal }) => fetchNotificationSettings(signal),
    enabled: prefsOpen,
  });

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: ({ signal }) => fetchSettings(signal),
    enabled: prefsOpen,
  });

  const prefsMutation = useMutation({
    mutationFn: (input: { name: string; enabled: boolean }) =>
      patchNotificationSettings({ items: [input] }),
    onSuccess: (data) => {
      queryClient.setQueryData(["notification-settings"], data);
    },
  });

  const readOneMutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["notifications"] });
      await queryClient.cancelQueries({ queryKey: ["notifications-unread"] });

      const previousList = queryClient.getQueryData<InboxNotificationList>([
        "notifications",
      ]);
      const previousUnread = queryClient.getQueryData<UnreadNotificationsCount>([
        "notifications-unread",
      ]);

      queryClient.setQueryData<InboxNotificationList>(["notifications"], (old) => {
        if (!old) return old;
        return {
          items: old.items.map((item) =>
            item.id === id ? { ...item, isRead: true } : item,
          ),
        };
      });

      const wasUnread = previousList?.items.some(
        (item) => item.id === id && !item.isRead,
      );
      if (wasUnread && previousUnread) {
        queryClient.setQueryData<UnreadNotificationsCount>(["notifications-unread"], {
          count: Math.max(0, previousUnread.count - 1),
        });
      }

      return { previousList, previousUnread };
    },
    onError: (_error, _id, context) => {
      if (context?.previousList) {
        queryClient.setQueryData(["notifications"], context.previousList);
      }
      if (context?.previousUnread) {
        queryClient.setQueryData(["notifications-unread"], context.previousUnread);
      }
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications-unread"] }),
      ]);
    },
  });

  const readAllMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["notifications"] });
      await queryClient.cancelQueries({ queryKey: ["notifications-unread"] });

      const previousList = queryClient.getQueryData<InboxNotificationList>([
        "notifications",
      ]);
      const previousUnread = queryClient.getQueryData<UnreadNotificationsCount>([
        "notifications-unread",
      ]);

      queryClient.setQueryData<InboxNotificationList>(["notifications"], (old) => {
        if (!old) return old;
        return { items: old.items.map((item) => ({ ...item, isRead: true })) };
      });
      queryClient.setQueryData<UnreadNotificationsCount>(["notifications-unread"], {
        count: 0,
      });

      return { previousList, previousUnread };
    },
    onError: (_error, _vars, context) => {
      if (context?.previousList) {
        queryClient.setQueryData(["notifications"], context.previousList);
      }
      if (context?.previousUnread) {
        queryClient.setQueryData(["notifications-unread"], context.previousUnread);
      }
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications-unread"] }),
      ]);
    },
  });

  const unreadCount = unreadQuery.data?.count ?? 0;
  const items = inboxQuery.data?.items ?? [];
  const contentRef = useRef<HTMLElement>(null);
  useContentReveal(contentRef, Boolean(inboxQuery.data));

  return (
    <section className="screen notifications-page" ref={contentRef}>
      <div className="notifications-page__header">
        <h1 className="notifications-page__title">
          {tr("Уведомления", "Notifications")}
        </h1>
        <div className="notifications-page__header-actions">
          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              className="notifications-page__read-all"
              aria-busy={readAllMutation.isPending}
              disabled={readAllMutation.isPending}
              onClick={() => readAllMutation.mutate()}
            >
              {tr("Прочитать все", "Mark all as read")}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            className="notifications-page__gear"
            aria-label={tr("Настройки уведомлений", "Notification settings")}
            onClick={() => setPrefsOpen(true)}
          >
            <SettingsGearIcon />
          </Button>
        </div>
      </div>

      {inboxQuery.isLoading ? (
        <p className="notifications-page__muted" aria-busy="true">
          {tr("Загрузка…", "Loading…")}
        </p>
      ) : null}

      {inboxQuery.isError ? (
        <div className="notifications-page__prefs-error" role="alert">
          <p>
            {messageFromError(
              inboxQuery.error,
              tr("Не удалось загрузить уведомления.", "Could not load notifications."),
            )}
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void inboxQuery.refetch()}
          >
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}

      {inboxQuery.data && items.length === 0 ? (
        <p className="notifications-page__muted" role="status">
          {tr("Пока нет уведомлений.", "No notifications yet.")}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="notes">
          {items.map((item) => {
            const href = notificationHref(item);
            const className = item.isRead
              ? "notes__link"
              : "notes__link notes__link--unread";

            if (href) {
              return (
                <li key={item.id} data-reveal-id={`notification:${item.id}`}>
                  <Link
                    className={className}
                    to={href}
                    onClick={() => {
                      if (!item.isRead) readOneMutation.mutate(item.id);
                    }}
                  >
                    <NotificationRow item={item} />
                  </Link>
                </li>
              );
            }

            return (
              <li key={item.id} data-reveal-id={`notification:${item.id}`}>
                <button
                  type="button"
                  className={`${className} notes__link--button`}
                  onClick={() => {
                    if (!item.isRead) readOneMutation.mutate(item.id);
                  }}
                >
                  <NotificationRow item={item} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {readAllMutation.isError ? (
        <p className="notifications-page__error" role="alert">
          {messageFromError(
            readAllMutation.error,
            tr(
              "Не удалось отметить уведомления.",
              "Could not mark notifications as read.",
            ),
          )}
        </p>
      ) : null}

      <Modal
        open={prefsOpen}
        onOpenChange={setPrefsOpen}
        title={tr("Настройки уведомлений", "Notification settings")}
        className="notifications-page__prefs-modal"
      >
        {settingsQuery.data && !settingsQuery.data.allowNotifications ? (
          <p className="notifications-page__mute-note" role="status">
            {tr("Уведомления в чат отключены в", "Chat notifications are turned off in")}{" "}
            <Link className="notifications-page__inline-link" to="/settings">
              {tr("Настройках", "Settings")}
            </Link>
            .
          </p>
        ) : null}

        {prefsQuery.isLoading ? (
          <p className="notifications-page__muted" aria-busy="true">
            {tr("Загрузка…", "Loading…")}
          </p>
        ) : null}

        {prefsQuery.isError ? (
          <div className="notifications-page__prefs-error" role="alert">
            <p>{messageFromError(prefsQuery.error)}</p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void prefsQuery.refetch()}
            >
              {tr("Повторить", "Retry")}
            </Button>
          </div>
        ) : null}

        {prefsQuery.data ? (
          prefsQuery.data.items.length === 0 ? (
            <p className="notifications-page__muted" role="status">
              {tr("Нет доступных типов уведомлений.", "No notification types available.")}
            </p>
          ) : (
            <ul className="notifications-page__prefs-list">
              {prefsQuery.data.items.map((item) => {
                const id = `notif-pref-${item.name}`;
                const pending =
                  prefsMutation.isPending && prefsMutation.variables?.name === item.name;
                return (
                  <li key={item.name} className="notifications-page__prefs-row">
                    <div className="notifications-page__prefs-copy">
                      <span
                        className="notifications-page__prefs-label"
                        id={`${id}-label`}
                      >
                        {item.title}
                      </span>
                      <span className="notifications-page__prefs-hint" id={`${id}-hint`}>
                        {item.text}
                      </span>
                    </div>
                    <button
                      id={id}
                      type="button"
                      className="ui-switch"
                      role="switch"
                      aria-checked={item.enabled}
                      aria-labelledby={`${id}-label`}
                      aria-describedby={`${id}-hint`}
                      aria-busy={pending}
                      disabled={pending || prefsMutation.isPending}
                      onClick={() => {
                        prefsMutation.mutate({ name: item.name, enabled: !item.enabled });
                      }}
                    >
                      <span className="ui-switch__thumb" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        ) : null}

        {prefsMutation.isError ? (
          <p className="notifications-page__error" role="alert">
            {messageFromError(prefsMutation.error)}
          </p>
        ) : null}
      </Modal>
    </section>
  );
}

function NotificationRow({ item }: { item: InboxNotification }) {
  return (
    <>
      <span className={`notes__icon notes__icon--${iconKind(item.type)}`} aria-hidden>
        <NotificationTypeIcon type={item.type} />
      </span>
      <span className="notes__main">
        {!item.isRead ? (
          <span className="sr-only">{tr("Непрочитано. ", "Unread. ")}</span>
        ) : null}
        <span className="notes__head">
          <span className="notes__title">{item.title}</span>
          <time className="notes__time" dateTime={item.createdAt}>
            {formatNotifTime(item.createdAt)}
          </time>
        </span>
        <span className="notes__body">{item.body}</span>
      </span>
    </>
  );
}

type IconKind = "like" | "comment" | "follow" | "default";

function iconKind(type: string): IconKind {
  switch (type) {
    case "like":
      return "like";
    case "comment":
    case "comment_reply":
      return "comment";
    case "follow":
    case "follow_request":
      return "follow";
    default:
      return "default";
  }
}

function NotificationTypeIcon({ type }: { type: string }) {
  if (type === "like") return <LikeIcon size={18} />;
  if (type === "comment") return <CommentsIcon size={18} />;
  if (type === "comment_reply") return <ReplyIcon />;
  if (type === "follow") return <PersonIcon />;
  if (type === "follow_request") return <PersonAddIcon />;
  return <BellIcon />;
}

function ReplyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M10 8.5V5a1 1 0 0 0-1.7-.7l-6 6a1 1 0 0 0 0 1.4l6 6A1 1 0 0 0 10 17v-3.4c4.6.2 7.7 1.6 10.2 5.1a.6.6 0 0 0 1.1-.4C20.5 12.6 16.6 9.2 10 8.5Z"
      />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.5-8 5.6 0 .8.6 1.4 1.4 1.4h13.2c.8 0 1.4-.6 1.4-1.4C20 16.5 16.4 14 12 14Z"
      />
    </svg>
  );
}

function PersonAddIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M10 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.5-8 5.6 0 .8.6 1.4 1.4 1.4h13.2c.8 0 1.4-.6 1.4-1.4 0-3.1-3.6-5.6-8-5.6Zm9-6a1 1 0 0 0-1 1v2h-2a1 1 0 1 0 0 2h2v2a1 1 0 1 0 2 0v-2h2a1 1 0 1 0 0-2h-2V9a1 1 0 0 0-1-1Z"
      />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M12 2a7 7 0 0 0-7 7c0 4.4-1.2 6.1-2 6.8A1.2 1.2 0 0 0 3.8 18h16.4a1.2 1.2 0 0 0 .8-2.2c-.8-.7-2-2.4-2-6.8a7 7 0 0 0-7-7Zm-2.6 17.5a2.7 2.7 0 0 0 5.2 0H9.4Z"
      />
    </svg>
  );
}

function notificationHref(item: InboxNotification): string | null {
  if (item.type === "follow_request") return "/profile?tab=requests";
  if (item.reviewId) {
    const query = new URLSearchParams();
    if (item.commentId) {
      query.set("commentId", item.commentId);
      if (item.parentCommentId) query.set("parentCommentId", item.parentCommentId);
    }
    return `/reviews/${item.reviewId}${query.size ? `?${query}` : ""}`;
  }
  if (item.actorId) return `/profiles/${item.actorId}`;
  return null;
}

function formatNotifTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(intlLocale(), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SettingsGearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.6.24-1.15.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.77 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.42.34.66.22l2.39-.96c.48.39 1.03.7 1.63.94l.36 2.54c.05.24.25.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.6-.24 1.15-.55 1.63-.94l2.39.96c.24.12.52.02.66-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
      />
    </svg>
  );
}

function messageFromError(
  error: unknown,
  fallback = tr("Не удалось загрузить настройки.", "Could not load settings."),
): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
