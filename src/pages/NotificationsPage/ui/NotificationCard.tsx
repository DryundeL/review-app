import { useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import { Link } from "react-router-dom";
import type { InboxNotification } from "@/entities/settings";
import { cn } from "@/shared/lib/cn";
import { tr } from "@/shared/i18n";
import { UserAvatar } from "@/shared/ui";
import { formatFullDate, formatNotificationTime } from "../model/dates";
import { notificationHref, phraseParts } from "../model/notification";
import { FollowRequestActions } from "./FollowRequestActions";
import {
  BattleIcon,
  BellIcon,
  MedalIcon,
  NotificationTypeIcon,
} from "./NotificationIcons";

type NotificationCardProps = {
  item: InboxNotification;
  now: Date;
  /** Заявка этого человека ещё ждёт ответа. */
  requestPending: boolean;
  onRead: (id: string) => void;
};

export function NotificationCard({
  item,
  now,
  requestPending,
  onRead,
}: NotificationCardProps) {
  const queryClient = useQueryClient();
  const phraseId = useId();
  const href = notificationHref(item);
  const createdAt = new Date(item.createdAt);

  function markRead() {
    if (!item.isRead) onRead(item.id);
  }

  function open() {
    markRead();
    // Список мог закэшироваться до получения достижения.
    if (item.type === "achievement")
      void queryClient.invalidateQueries({ queryKey: ["profile-achievements"] });
  }

  const content = (
    <>
      <NotificationFace item={item} />
      <span className="notes__main">
        {!item.isRead ? (
          <span className="sr-only">{tr("Непрочитано. ", "Unread. ")}</span>
        ) : null}
        <span className="notes__phrase" id={phraseId}>
          {phraseParts(item).map((part, index) =>
            part.strong ? <strong key={index}>{part.text}</strong> : part.text,
          )}
        </span>
        {item.excerpt ? (
          <span className="notes__excerpt">
            <span className="notes__excerpt-text">{item.excerpt}</span>
          </span>
        ) : null}
        <time
          className="notes__time"
          dateTime={item.createdAt}
          title={formatFullDate(createdAt)}
        >
          {formatNotificationTime(createdAt, now)}
        </time>
      </span>
      <span className="notes__dot" aria-hidden />
    </>
  );

  return (
    <li
      className={cn("notes__item", !item.isRead && "notes__item--unread")}
      data-reveal-id={`notification:${item.id}`}
    >
      {href ? (
        <Link className="notes__link" to={href} onClick={open}>
          {content}
        </Link>
      ) : (
        <button type="button" className="notes__link" onClick={markRead}>
          {content}
        </button>
      )}
      {item.type === "follow_request" && item.actorId ? (
        <FollowRequestActions
          userId={item.actorId}
          pending={requestPending}
          describedBy={phraseId}
          onResolved={markRead}
        />
      ) : null}
    </li>
  );
}

function NotificationFace({ item }: { item: InboxNotification }) {
  const badge = NotificationTypeIcon({ type: item.type, size: 12 });
  const actors = item.actors.slice(0, item.count > 1 ? 2 : 1);

  // Нет людей или тип незнаком: вместо лиц — круг с иконкой.
  if (actors.length === 0 || !badge) {
    return (
      <span className="notes__face" aria-hidden>
        {item.type === "battle_vote" ? (
          <span className="notes__icon notes__icon--battle">
            <BattleIcon />
          </span>
        ) : item.type === "achievement" ? (
          <span className="notes__icon notes__icon--achievement">
            <MedalIcon />
          </span>
        ) : (
          <span className="notes__icon">
            <BellIcon />
          </span>
        )}
      </span>
    );
  }

  const gold = item.type === "like" || item.type === "list_like";
  return (
    <span className="notes__face" aria-hidden>
      <span className={cn("notes__people", actors.length > 1 && "notes__people--pair")}>
        {actors.map((actor) => (
          <span className="notes__avatar" key={actor.id}>
            <UserAvatar label={actor.name.replace(/^@/, "")} photoUrl={actor.photoUrl} />
          </span>
        ))}
        <span className={cn("notes__badge", gold && "notes__badge--gold")}>{badge}</span>
      </span>
    </span>
  );
}
