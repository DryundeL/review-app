import { FollowButton } from "@/features/follow-user";
import { Link } from "react-router-dom";
import type { RemoteReviewAuthor } from "@/entities/review";
import { UserAvatar, UserName } from "@/shared/ui";
import { tr } from "@/shared/i18n";

type FeedAuthorProps = {
  authorId: string;
  author?: RemoteReviewAuthor;
  viewerId: string | null;
};

/** Шапка карточки ленты: автор и «Подписаться». Общая для всех видов карточек. */
export function FeedAuthor({ authorId, author, viewerId }: FeedAuthorProps) {
  const username = author?.username.trim() ?? "";
  const authorLabel = username ? `@${username}` : tr("Автор", "Author");
  const isMe = viewerId !== null && viewerId === authorId;

  return (
    <div className="feed-item__author">
      <Link className="feed-item__author-link" to={`/profiles/${authorId}`}>
        <UserAvatar
          className="feed-item__avatar"
          label={authorLabel}
          photoUrl={author?.photoUrl}
          frameUrl={author?.avatarFrame}
        />
        <UserName
          className="feed-item__author-name"
          nameplate={author?.nameplate}
          badge={author?.badge}
        >
          {authorLabel}
        </UserName>
      </Link>
      {!isMe ? <FollowButton userId={authorId} /> : null}
    </div>
  );
}
