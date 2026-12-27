import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useFollowRequests } from "@/features/follow-user";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { tr } from "@/shared/i18n";
import { getScrollRoot } from "@/shared/lib/pageScroll";
import { Button } from "@/shared/ui";
import { groupByDay, type DayGroup } from "../model/dates";
import { errorMessage } from "../model/errorMessage";
import { useInbox, useMarkRead } from "../model/useInbox";
import { NotificationCard } from "./NotificationCard";
import { BellIcon, SettingsGearIcon } from "./NotificationIcons";
import { NotificationPreferences } from "./NotificationPreferences";
import "./NotificationsPage.css";

export function NotificationsPage() {
  const [prefsOpen, setPrefsOpen] = useState(false);
  const now = useNow();
  const { query, items, unreadCount } = useInbox();
  const readOne = useMarkRead();
  const readAll = useMarkRead();
  const requests = useFollowRequests({
    enabled: items.some((item) => item.type === "follow_request"),
  });
  // Список с ошибкой мог устареть: кнопок нет, карточка ведёт к заявкам.
  const requesters = new Set(
    requests.isError
      ? []
      : requests.data?.pages.flatMap((page) => page.items.map((item) => item.userId)),
  );

  const contentRef = useRef<HTMLElement>(null);
  useContentReveal(contentRef, Boolean(query.data));

  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = query;
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinelRef.current;
    // Во время любого запроса ждём: подгрузка отменила бы обновление списка.
    if (!node || !hasNextPage || isFetching || isFetchNextPageError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void fetchNextPage();
      },
      { root: getScrollRoot(), rootMargin: "200px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);

  return (
    <section className="screen notifications-page" ref={contentRef}>
      <div className="notifications-page__header">
        <h1 className="notifications-page__title">
          {tr("Уведомления", "Notifications")}
        </h1>
        <div className="notifications-page__header-actions">
          {unreadCount > 0 ? (
            <Button
              variant="ghost"
              className="notifications-page__read-all"
              aria-busy={readAll.isPending}
              disabled={readAll.isPending}
              onClick={() => readAll.mutate(undefined)}
            >
              {tr("Прочитать все", "Mark all as read")}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            className="notifications-page__gear"
            aria-label={tr("Настройки уведомлений", "Notification settings")}
            onClick={() => setPrefsOpen(true)}
          >
            <SettingsGearIcon />
          </Button>
        </div>
      </div>

      {readAll.isError ? (
        <p className="notifications-page__error" role="alert">
          {errorMessage(
            readAll.error,
            tr(
              "Не удалось отметить уведомления.",
              "Could not mark notifications as read.",
            ),
          )}
        </p>
      ) : null}

      {query.isLoading ? <NotificationsSkeleton rows={5} /> : null}

      {query.isError && !isFetchNextPageError ? (
        <div className="notifications-page__prefs-error" role="alert">
          <p>
            {errorMessage(
              query.error,
              tr("Не удалось загрузить уведомления.", "Could not load notifications."),
            )}
          </p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}

      {query.data && items.length === 0 ? (
        <div className="notifications-page__empty">
          <BellIcon size={48} />
          <h2>{tr("Пока тихо", "All quiet for now")}</h2>
          <p>
            {tr(
              "Здесь появятся лайки, ответы и новые подписчики",
              "Likes, replies and new followers will show up here",
            )}
          </p>
          <Button asChild>
            <Link to="/create">{tr("Написать обзор", "Write a review")}</Link>
          </Button>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="notes">
          {groupByDay(items, now).map((group) => (
            <section key={group.day} aria-labelledby={`notes-${group.day}`}>
              <h2 className="notes__day" id={`notes-${group.day}`}>
                {dayTitle(group.day)}
              </h2>
              <ul className="notes__list">
                {group.items.map((item) => (
                  <NotificationCard
                    key={item.id}
                    item={item}
                    now={now}
                    requestPending={item.actorId !== null && requesters.has(item.actorId)}
                    onRead={readOne.mutate}
                  />
                ))}
              </ul>
            </section>
          ))}
          {query.isFetchingNextPage ? <NotificationsSkeleton rows={2} /> : null}
          {isFetchNextPageError && !query.isFetchingNextPage ? (
            <div className="notes__more" role="alert">
              <p>{tr("Не удалось загрузить", "Could not load")}</p>
              <Button variant="secondary" onClick={() => void fetchNextPage()}>
                {tr("Ещё", "More")}
              </Button>
            </div>
          ) : null}
          <div ref={sentinelRef} aria-hidden />
        </div>
      ) : null}

      <NotificationPreferences open={prefsOpen} onOpenChange={setPrefsOpen} />
    </section>
  );
}

/** Текущее время, обновляется раз в минуту: иначе «5 мин» застывает на открытом экране. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function dayTitle(day: DayGroup): string {
  if (day === "today") return tr("Сегодня", "Today");
  if (day === "yesterday") return tr("Вчера", "Yesterday");
  return tr("Раньше", "Earlier");
}

function NotificationsSkeleton({ rows }: { rows: number }) {
  return (
    <ul
      className="notes__skeleton"
      aria-busy="true"
      aria-label={tr("Уведомления", "Notifications")}
    >
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} aria-hidden>
          <span className="notes__skeleton-face" />
          <span className="notes__skeleton-lines">
            <span />
            <span />
          </span>
        </li>
      ))}
    </ul>
  );
}
