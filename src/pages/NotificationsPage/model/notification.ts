import type { InboxNotification } from "../../../entities/settings/model/types.ts";

/** Куда ведёт карточка. null — неизвестный тип или нет нужного id: карточка без перехода. */
export function notificationHref(item: InboxNotification): string | null {
  switch (item.type) {
    case "like":
      return item.reviewId ? `/reviews/${item.reviewId}` : null;
    case "comment":
    case "comment_reply": {
      if (!item.reviewId) return null;
      const query = new URLSearchParams();
      if (item.commentId) {
        query.set("commentId", item.commentId);
        if (item.parentCommentId) query.set("parentCommentId", item.parentCommentId);
      }
      return `/reviews/${item.reviewId}${query.size ? `?${query}` : ""}`;
    }
    case "list_like":
      return item.resultId ? `/list-results/${item.resultId}` : null;
    case "battle_vote":
      return item.battleId ? `/battles/${item.battleId}` : null;
    case "follow":
      if (item.count > 1) return "/profile";
      return item.actorId ? `/profiles/${item.actorId}` : null;
    case "follow_approved":
      return item.actorId ? `/profiles/${item.actorId}` : null;
    case "follow_request":
      return "/profile?tab=requests";
    case "achievement":
      return "/achievements";
    default:
      return null;
  }
}

export type PhrasePart = { text: string; strong: boolean };

/** Делит готовую фразу API на части: имя в начале и название в кавычках — жирные. */
export function phraseParts({
  body,
  actors,
  subject,
}: Pick<InboxNotification, "body" | "actors" | "subject">): PhrasePart[] {
  const name = actors[0]?.name ?? "";
  const nameEnd = body.startsWith(name) ? name.length : 0;
  // Последнее вхождение: имя человека может совпасть с названием.
  const quoteStart = subject
    ? Math.max(body.lastIndexOf(`«${subject}»`), body.lastIndexOf(`“${subject}”`))
    : -1;
  const hasSubject = subject !== null && quoteStart >= nameEnd;
  const subjectStart = hasSubject ? quoteStart + 1 : body.length;
  const subjectEnd = hasSubject ? subjectStart + subject.length : body.length;

  return [
    { text: body.slice(0, nameEnd), strong: true },
    { text: body.slice(nameEnd, subjectStart), strong: false },
    { text: body.slice(subjectStart, subjectEnd), strong: true },
    { text: body.slice(subjectEnd), strong: false },
  ].filter((part) => part.text !== "");
}
