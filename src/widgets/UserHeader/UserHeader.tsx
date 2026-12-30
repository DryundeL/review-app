import type { ReactNode } from "react";
import type { User } from "@/entities/user";
import { UserAvatar, UserName } from "@/shared/ui";
import "./UserHeader.css";
import { plural, tr } from "@/shared/i18n";

type UserHeaderProps = {
  user: User;
  note?: ReactNode;
  /** Кольцо аватара поверх тёмного hero-фона. */
  onDarkSurface?: boolean;
  /** A control in the corner of the avatar. */
  avatarAction?: ReactNode;
  onFollowersClick?: () => void;
  onFollowingClick?: () => void;
};

export function UserHeader({
  user,
  note,
  onDarkSurface = false,
  avatarAction,
  onFollowersClick,
  onFollowingClick,
}: UserHeaderProps) {
  return (
    <div className={onDarkSurface ? "user-header user-header--on-dark" : "user-header"}>
      <div className="user-header__row">
        <div className="user-header__avatar-box">
          <UserAvatar
            className="user-header__avatar"
            label={user.displayName}
            photoUrl={user.photoUrl}
            frameUrl={user.avatarFrame}
          />
          {avatarAction ? (
            <div className="user-header__avatar-action">{avatarAction}</div>
          ) : null}
        </div>
        <div className="user-header__info">
          <div className="user-header__title-row">
            <h1 className="user-header__name">
              <UserName badge={user.badge}>
                {user.username ? `@${user.username}` : user.displayName}
              </UserName>
            </h1>
            {note ? <span className="user-header__note">{note}</span> : null}
          </div>
          {user.username ? <p className="user-header__meta">{user.displayName}</p> : null}
          <div className="user-header__stats">
            <StatControl
              count={user.followersCount}
              label={plural(
                user.followersCount,
                ["подписчик", "подписчика", "подписчиков"],
                ["follower", "followers"],
              )}
              onClick={onFollowersClick}
            />
            <StatControl
              count={user.followingCount}
              label={plural(
                user.followingCount,
                ["подписка", "подписки", "подписок"],
                ["following", "following"],
              )}
              onClick={onFollowingClick}
            />
            {user.popularityScore > 0 ? (
              <span className="user-header__stat-chip user-header__stat-chip--rank">
                {tr("Поп.", "Pop.")} {user.popularityScore}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatControl({
  count,
  label,
  onClick,
}: {
  count: number;
  label: string;
  onClick?: () => void;
}) {
  const text = (
    <>
      <span className="user-header__stat-count">{count}</span> {label}
    </>
  );

  if (!onClick) {
    return <span className="user-header__stat-chip">{text}</span>;
  }

  return (
    <button type="button" className="user-header__stat-btn" onClick={onClick}>
      {text}
    </button>
  );
}
