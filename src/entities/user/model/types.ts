export type SessionProfile = {
  needsOnboarding: boolean;
  isProfilePrivate?: boolean;
  followStatus?: FollowState["followStatus"];
  id: string;
  telegramId: string;
  username: string;
  firstName: string;
  lastName: string;
  languageCode: string;
  isPremium: boolean;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  isMe: boolean;
  /** HTTPS-аватар; omitempty — поля может не быть. */
  photoUrl?: string;
  /** Относительные URL надетой косметики из API. */
  background?: string;
  avatarFrame?: string;
  backdrop?: string;
  badge?: string;
  /** Свой профиль. Нет поля — почта не привязана. */
  email?: string;
  hasCustomAvatar?: boolean;
};

/** Карточка профиля из GET /v1/profiles/:id (и свой /v1/profile). */
export type PublicProfile = {
  needsOnboarding?: boolean;
  isProfilePrivate: boolean;
  followStatus?: FollowState["followStatus"];
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  isMe: boolean;
  telegramId?: string;
  languageCode?: string;
  isPremium?: boolean;
  /** HTTPS-аватар; omitempty — поля может не быть. */
  photoUrl?: string;
  /** Относительные URL надетой косметики из API. */
  background?: string;
  avatarFrame?: string;
  backdrop?: string;
  badge?: string;
};

export type User = {
  id: string;
  username: string;
  displayName: string;
  photoUrl?: string;
  /** Относительные URL надетой косметики из API. */
  background?: string;
  avatarFrame?: string;
  backdrop?: string;
  badge?: string;
  popularityScore: number;
  followersCount: number;
  followingCount: number;
};

/** Элемент GET /v1/profiles/:id/followers|following. */
export type FollowConnection = {
  userId: string;
  username: string;
  isFollowing: boolean;
  createdAt: string;
  photoUrl?: string;
  /** Относительные URL надетой косметики из API. */
  background?: string;
  avatarFrame?: string;
  backdrop?: string;
  nameplate?: string;
  badge?: string;
};

export type FollowConnectionList = {
  items: FollowConnection[];
};

export type FollowState = {
  followStatus: "none" | "pending" | "following";
  isFollowing: boolean;
};
