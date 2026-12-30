import { FollowRequests, FollowButton } from "@/features/follow-user";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  deleteReview,
  listMyReviews,
  listUserReviews,
  type RemoteReviewSummary,
} from "@/entities/review";
import {
  listProfileFollowers,
  listProfileFollowing,
  fetchPublicProfile,
  type FollowConnection,
  type PublicProfile,
  type SessionProfile,
  type User,
} from "@/entities/user";
import { useAuthSession } from "@/features/auth";
import { AvatarButton } from "@/features/change-avatar";
import { safeReturnPath } from "@/shared/lib/returnPath";
import { ApiError } from "@/shared/api";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { usePageMeta } from "@/shared/hooks";
import { truncateMeta, type PageMeta } from "@/shared/lib/pageMeta";
import { safeHttpsUrl } from "@/shared/lib/safeHttpsUrl";
import { Button, Modal, UserAvatar, UserName, useImagePhase } from "@/shared/ui";
import { AchievementsStrip } from "@/widgets/AchievementsStrip";
import { RemoteReviewCard } from "@/widgets/RemoteReviewCard";
import { UserHeader } from "@/widgets/UserHeader";
import {
  parseProfileTab,
  writeProfileTab,
  type ProfileTabAccess,
  type ProfileTabState,
  type ReviewsSub,
} from "../model/profileTabs";
import { ProfileBattles } from "./ProfileBattles";
import { ProfileLibrary } from "./ProfileLibrary";
import { ProfileLists } from "./ProfileLists";
import "./ProfilePage.css";
import { tr } from "@/shared/i18n";

type ReviewTab = ReviewsSub;
type FollowListKind = "followers" | "following";

const FOLLOW_PAGE_SIZE = 20;

export function ProfilePage() {
  const { userId: routeUserId } = useParams<{ userId?: string }>();
  const { profile: sessionProfile } = useAuthSession();
  const isOwnRoute = !routeUserId || routeUserId === sessionProfile?.id;
  const [searchParams] = useSearchParams();
  // Пришли на вход из другого места (?next=): после входа возвращаем туда.
  const returnTo = routeUserId ? null : safeReturnPath(searchParams.get("next"));

  if (isOwnRoute) {
    if (!sessionProfile) return null;
    if (returnTo) return <Navigate to={returnTo} replace />;
    return <OwnProfileView profile={sessionProfile} />;
  }

  return <PublicProfileView userId={routeUserId} sessionProfile={sessionProfile} />;
}

function OwnProfileView({ profile }: { profile: SessionProfile }) {
  const queryClient = useQueryClient();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const showRequests = profile.isProfilePrivate === true;
  const [tab, setTab] = useProfileTab({ own: true, showRequests });
  const [followList, setFollowList] = useState<FollowListKind | null>(null);

  const reviewsQuery = useQuery({
    queryKey: ["my-reviews"],
    queryFn: ({ signal }) => listMyReviews(50, signal),
  });

  const deleteMutation = useMutation({
    mutationFn: (reviewId: string) => deleteReview(reviewId),
    onSuccess: async () => {
      setDeleteError(null);
      // Вместе с обзором из библиотеки уходит его оценка.
      void queryClient.invalidateQueries({ queryKey: ["library-entry"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-library"] });
      await queryClient.invalidateQueries({ queryKey: ["my-reviews"] });
    },
    onError: (error) => {
      setDeleteError(messageFromError(error));
    },
  });

  const reviews = reviewsQuery.data?.items ?? [];
  const { published, drafts, visible } = splitReviews(
    reviews,
    tab.section === "reviews" ? tab.sub : "published",
  );

  const background = profile.background;

  return (
    <section
      className={
        background
          ? "profile-page screen profile-page--flush-hero profile-page--hero-bg"
          : "profile-page screen profile-page--flush-hero"
      }
    >
      <ProfileHero background={background}>
        <div className="profile-page__topbar">
          <Button asChild variant="ghost" className="profile-page__shop-btn">
            <Link to="/shop">
              <ShopBagIcon />
              {tr("Магазин очков", "Points shop")}
            </Link>
          </Button>
          <Button asChild variant="ghost" className="profile-page__shop-btn">
            <Link to="/ultimate">Ultimate</Link>
          </Button>
          <Button asChild variant="ghost" className="profile-page__settings-btn">
            <Link to="/settings" aria-label={tr("Настройки", "Settings")}>
              <SettingsGearIcon />
            </Link>
          </Button>
        </div>

        <UserHeader
          user={toUser(profile)}
          note={profile.isPremium ? "Premium" : null}
          onDarkSurface={Boolean(background)}
          avatarAction={<AvatarButton hasCustomAvatar={profile.hasCustomAvatar} />}
          onFollowersClick={() => setFollowList("followers")}
          onFollowingClick={() => setFollowList("following")}
        />
      </ProfileHero>

      <AchievementsStrip profileId={profile.id} />

      <ProfileTabs
        tab={tab}
        onChange={setTab}
        publishedCount={published.length}
        draftsCount={drafts.length}
        showRequests={showRequests}
        own
      />

      {tab.section === "requests" ? (
        <FollowRequests />
      ) : tab.section === "lists" ? (
        <ProfileLists userId={profile.id} isOwn sub={tab.sub} />
      ) : tab.section === "battles" ? (
        <ProfileBattles userId={profile.id} isOwn />
      ) : tab.section === "library" ? (
        <ProfileLibrary
          owner="me"
          status={tab.status}
          type={tab.type}
          onFilterChange={(filter) => setTab({ section: "library", ...filter })}
        />
      ) : (
        <ReviewsBlock
          reviewsQuery={reviewsQuery}
          reviews={visible}
          canEdit
          deleteError={deleteError}
          deletingId={
            deleteMutation.isPending && deleteMutation.variables
              ? deleteMutation.variables
              : null
          }
          onDelete={(id) => deleteMutation.mutateAsync(id)}
          emptyOwn
          emptyTab={tab.sub}
          backdrop={profile.backdrop}
        />
      )}

      <FollowConnectionsModal
        profileId={profile.id}
        viewerId={profile.id}
        kind={followList}
        onClose={() => setFollowList(null)}
      />
    </section>
  );
}

function PublicProfileView({
  userId,
  sessionProfile,
}: {
  userId: string;
  sessionProfile: SessionProfile | null;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [followList, setFollowList] = useState<FollowListKind | null>(null);
  const profileKey = ["profile", userId] as const;

  const profileQuery = useQuery({
    queryKey: profileKey,
    queryFn: ({ signal }) => fetchPublicProfile(userId, signal),
  });

  const profile = profileQuery.data;
  const isMe =
    profile?.isMe === true || (sessionProfile !== null && sessionProfile.id === userId);
  const [tab, setTab] = useProfileTab({ own: isMe, showRequests: false });

  const reviewsQuery = useQuery({
    queryKey: isMe ? ["my-reviews"] : ["user-reviews", userId],
    queryFn: ({ signal }) =>
      isMe ? listMyReviews(50, signal) : listUserReviews(userId, 50, signal),
    enabled: Boolean(profile) || isMe,
  });
  // Профиль без опубликованных обзоров — пустая страница для поиска: не индексируем.
  // Только по успешному ответу: сбой загрузки обзоров не должен закрывать профиль.
  const hasNoPublishedReviews =
    reviewsQuery.isSuccess &&
    !reviewsQuery.data.items.some((item) => item.status === "published");

  const pageMeta = useMemo((): PageMeta => {
    const path = `/profiles/${userId}`;
    if (!profileQuery.data) {
      return { path, title: tr("Профиль", "Profile"), noindex: profileQuery.isError };
    }
    const name = displayName(profileQuery.data);
    return {
      path,
      title: name,
      description: truncateMeta(
        tr(
          `Обзоры и профиль ${name} в Review Hub.`,
          `Reviews and profile of ${name} on Review Hub.`,
        ),
      ),
      image: safeHttpsUrl(profileQuery.data.photoUrl),
      ...(hasNoPublishedReviews ? { noindex: true } : {}),
    };
  }, [userId, profileQuery.data, profileQuery.isError, hasNoPublishedReviews]);

  usePageMeta(pageMeta);

  const deleteMutation = useMutation({
    mutationFn: (reviewId: string) => deleteReview(reviewId),
    onSuccess: async () => {
      setDeleteError(null);
      // Вместе с обзором из библиотеки уходит его оценка.
      void queryClient.invalidateQueries({ queryKey: ["library-entry"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-library"] });
      await queryClient.invalidateQueries({ queryKey: ["my-reviews"] });
      await queryClient.invalidateQueries({ queryKey: ["user-reviews", userId] });
    },
    onError: (error) => {
      setDeleteError(messageFromError(error));
    },
  });

  if (profileQuery.isLoading) {
    return (
      <section className="profile-page screen">
        <div
          className="profile-page__skeleton"
          aria-busy="true"
          aria-label={tr("Загрузка профиля", "Loading profile")}
        >
          <div />
          <div />
        </div>
      </section>
    );
  }

  if (profileQuery.isError || !profile) {
    return (
      <section className="profile-page screen">
        <p className="profile-page__error" role="alert">
          {profileQuery.error instanceof ApiError && profileQuery.error.status === 404
            ? tr(
                "Профиль недоступен или не существует.",
                "This profile is unavailable or does not exist.",
              )
            : tr("Не удалось загрузить профиль.", "Could not load the profile.")}
        </p>
        <FollowButton userId={userId} />
        <Button
          type="button"
          variant="secondary"
          onClick={() => void profileQuery.refetch()}
        >
          {tr("Повторить", "Retry")}
        </Button>
      </section>
    );
  }

  const reviews = reviewsQuery.data?.items ?? [];
  const reviewsSub = tab.section === "reviews" ? tab.sub : "published";
  const { published, drafts, visible } = splitReviews(reviews, reviewsSub);
  const list = isMe ? visible : published;

  const background = profile.background;

  function handleBack() {
    void queryClient.invalidateQueries({ refetchType: "active" });
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === "number" ? idx > 0 : window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate("/", { replace: true });
  }

  return (
    <section
      className={
        background
          ? "profile-page screen profile-page--flush-hero profile-page--hero-bg"
          : "profile-page screen profile-page--flush-hero"
      }
    >
      <ProfileHero background={background}>
        <div className="profile-page__topbar">
          <button
            type="button"
            className="profile-page__back-btn"
            aria-label={tr("Назад", "Back")}
            onClick={handleBack}
          >
            <BackArrowIcon />
          </button>
          {!isMe ? <FollowButton userId={profile.id} /> : null}
        </div>

        <UserHeader
          user={toUser(profile)}
          note={profile.isPremium ? "Premium" : null}
          onDarkSurface={Boolean(background)}
          onFollowersClick={() => setFollowList("followers")}
          onFollowingClick={() => setFollowList("following")}
        />
      </ProfileHero>

      <AchievementsStrip profileId={profile.id} />

      <ProfileTabs
        tab={tab}
        onChange={setTab}
        publishedCount={published.length}
        draftsCount={drafts.length}
        own={isMe}
      />

      {tab.section === "lists" ? (
        <ProfileLists userId={profile.id} isOwn={isMe} sub={tab.sub} />
      ) : tab.section === "battles" ? (
        <ProfileBattles userId={profile.id} isOwn={isMe} />
      ) : tab.section === "library" ? (
        <ProfileLibrary
          owner={isMe ? "me" : { userId: profile.id }}
          status={tab.status}
          type={tab.type}
          onFilterChange={(filter) => setTab({ section: "library", ...filter })}
        />
      ) : (
        <ReviewsBlock
          reviewsQuery={reviewsQuery}
          reviews={list}
          canEdit={isMe}
          deleteError={deleteError}
          deletingId={
            deleteMutation.isPending && deleteMutation.variables
              ? deleteMutation.variables
              : null
          }
          onDelete={(id) => deleteMutation.mutateAsync(id)}
          emptyOwn={isMe}
          emptyTab={isMe ? reviewsSub : "published"}
          backdrop={profile.backdrop}
        />
      )}

      <FollowConnectionsModal
        profileId={profile.id}
        viewerId={sessionProfile?.id ?? null}
        kind={followList}
        onClose={() => setFollowList(null)}
      />
    </section>
  );
}

function FollowConnectionsModal({
  profileId,
  viewerId,
  kind,
  onClose,
}: {
  profileId: string;
  viewerId: string | null;
  kind: FollowListKind | null;
  onClose: () => void;
}) {
  const open = kind !== null;
  const title =
    kind === "following" ? tr("Подписки", "Following") : tr("Подписчики", "Followers");

  const listQuery = useInfiniteQuery({
    queryKey: ["profile-connections", profileId, kind],
    enabled: open && kind !== null,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = { limit: FOLLOW_PAGE_SIZE, offset: pageParam };
      return kind === "following"
        ? listProfileFollowing(profileId, params, signal)
        : listProfileFollowers(profileId, params, signal);
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.items.length < FOLLOW_PAGE_SIZE) return undefined;
      return allPages.reduce((sum, page) => sum + page.items.length, 0);
    },
  });

  const items = listQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
    >
      {listQuery.isLoading ? (
        <div
          className="profile-page__skeleton profile-page__follow-skeleton"
          aria-busy="true"
          aria-label={`${tr("Загрузка", "Loading")}: ${title.toLowerCase()}`}
        >
          <div />
          <div />
        </div>
      ) : null}

      {listQuery.isError ? (
        <div className="profile-page__follow-error" role="alert">
          <p>{tr("Не удалось загрузить список.", "Could not load the list.")}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void listQuery.refetch()}
          >
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}

      {!listQuery.isLoading && !listQuery.isError && items.length === 0 ? (
        <p className="profile-page__follow-empty" role="status">
          {kind === "following"
            ? tr("Подписок пока нет.", "Not following anyone yet.")
            : tr("Подписчиков пока нет.", "No followers yet.")}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="profile-page__follow-list">
          {items.map((item) => (
            <li key={item.userId}>
              <FollowConnectionRow
                item={item}
                viewerId={viewerId}
                onOpenProfile={onClose}
              />
            </li>
          ))}
        </ul>
      ) : null}

      {listQuery.hasNextPage ? (
        <Button
          type="button"
          variant="secondary"
          className="profile-page__follow-more"
          disabled={listQuery.isFetchingNextPage}
          onClick={() => void listQuery.fetchNextPage()}
        >
          {listQuery.isFetchingNextPage ? tr("Загрузка…", "Loading…") : tr("Ещё", "More")}
        </Button>
      ) : null}
    </Modal>
  );
}

function FollowConnectionRow({
  item,
  viewerId,
  onOpenProfile,
}: {
  item: FollowConnection;
  viewerId: string | null;
  onOpenProfile: () => void;
}) {
  const isMe = viewerId !== null && viewerId === item.userId;
  const label = item.username ? `@${item.username}` : tr("Пользователь", "User");

  return (
    <div className="profile-page__follow-row">
      <Link
        className="profile-page__follow-link"
        to={`/profiles/${item.userId}`}
        onClick={onOpenProfile}
      >
        <UserAvatar
          className="profile-page__follow-avatar"
          label={label}
          photoUrl={item.photoUrl}
          frameUrl={item.avatarFrame}
        />
        <UserName
          className="profile-page__follow-name"
          nameplate={item.nameplate}
          badge={item.badge}
        >
          {label}
        </UserName>
      </Link>
      {!isMe ? <FollowButton userId={item.userId} /> : null}
    </div>
  );
}

function useProfileTab(
  access: ProfileTabAccess,
): [ProfileTabState, (next: ProfileTabState) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseProfileTab(searchParams, access);
  function setTab(next: ProfileTabState) {
    setSearchParams((previous) => writeProfileTab(previous, next), { replace: true });
  }
  return [tab, setTab];
}

const REVIEWS_DEFAULT: ProfileTabState = { section: "reviews", sub: "published" };
const LISTS_DEFAULT: ProfileTabState = { section: "lists", sub: "results" };
const LIBRARY_DEFAULT: ProfileTabState = {
  section: "library",
  status: null,
  type: null,
};

function ProfileTabs({
  tab,
  onChange,
  publishedCount,
  draftsCount,
  showRequests = false,
  own,
}: {
  tab: ProfileTabState;
  onChange: (tab: ProfileTabState) => void;
  publishedCount: number;
  draftsCount: number;
  showRequests?: boolean;
  own: boolean;
}) {
  return (
    <>
      <div
        className="profile-page__tabs"
        role="tablist"
        aria-label={tr("Разделы профиля", "Profile sections")}
      >
        <TabButton
          active={tab.section === "reviews"}
          onClick={() => onChange(REVIEWS_DEFAULT)}
        >
          {tr("Обзоры", "Reviews")}
        </TabButton>
        <TabButton
          active={tab.section === "lists"}
          onClick={() => onChange(LISTS_DEFAULT)}
        >
          {tr("Топы", "Tops")}
        </TabButton>
        <TabButton
          active={tab.section === "battles"}
          onClick={() => onChange({ section: "battles" })}
        >
          {tr("Битвы", "Battles")}
        </TabButton>
        <TabButton
          active={tab.section === "library"}
          onClick={() => onChange(LIBRARY_DEFAULT)}
        >
          {tr("Библиотека", "Library")}
        </TabButton>
        {showRequests ? (
          <TabButton
            active={tab.section === "requests"}
            onClick={() => onChange({ section: "requests" })}
          >
            {tr("Запросы", "Requests")}
          </TabButton>
        ) : null}
      </div>

      {tab.section === "reviews" && own ? (
        <SubTabs label={tr("Обзоры", "Reviews")}>
          <SubTabButton
            active={tab.sub === "published"}
            onClick={() => onChange(REVIEWS_DEFAULT)}
          >
            {tr("Опубликовано", "Published")}
            <span className="profile-page__tab-count">{publishedCount}</span>
          </SubTabButton>
          <SubTabButton
            active={tab.sub === "drafts"}
            onClick={() => onChange({ section: "reviews", sub: "drafts" })}
          >
            {tr("Черновики", "Drafts")}
            <span className="profile-page__tab-count">{draftsCount}</span>
          </SubTabButton>
        </SubTabs>
      ) : null}

      {tab.section === "lists" ? (
        <SubTabs label={tr("Топы", "Tops")}>
          <SubTabButton
            active={tab.sub === "results"}
            onClick={() => onChange(LISTS_DEFAULT)}
          >
            {tr("Топы", "Tops")}
          </SubTabButton>
          <SubTabButton
            active={tab.sub === "templates"}
            onClick={() => onChange({ section: "lists", sub: "templates" })}
          >
            {tr("Шаблоны", "Templates")}
          </SubTabButton>
          {own ? (
            <SubTabButton
              active={tab.sub === "drafts"}
              onClick={() => onChange({ section: "lists", sub: "drafts" })}
            >
              {tr("Черновики", "Drafts")}
            </SubTabButton>
          ) : null}
        </SubTabs>
      ) : null}
    </>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={
        active ? "profile-page__tab profile-page__tab--active" : "profile-page__tab"
      }
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function SubTabs({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="profile-page__subtabs" role="tablist" aria-label={label}>
      {children}
    </div>
  );
}

function SubTabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={
        active
          ? "profile-page__subtab profile-page__subtab--active"
          : "profile-page__subtab"
      }
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function ReviewsBlock({
  reviewsQuery,
  reviews,
  canEdit,
  deleteError,
  deletingId,
  onDelete,
  emptyOwn,
  emptyTab,
  backdrop,
}: {
  reviewsQuery: { isLoading: boolean; isError: boolean };
  reviews: RemoteReviewSummary[];
  canEdit: boolean;
  deleteError: string | null;
  deletingId: string | null;
  onDelete: (id: string) => Promise<void>;
  emptyOwn: boolean;
  emptyTab: ReviewTab;
  backdrop?: string;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  useContentReveal(contentRef, reviews.length > 0);
  const backdropStyle: CSSProperties | undefined = backdrop
    ? { ["--shop-list-backdrop" as string]: `url("${backdrop}")` }
    : undefined;

  return (
    <div className="profile-page__reviews" ref={contentRef}>
      {reviewsQuery.isLoading ? (
        <div
          className="profile-page__skeleton"
          aria-busy="true"
          aria-label={tr("Загрузка обзоров", "Loading reviews")}
        >
          <div />
          <div />
        </div>
      ) : null}

      {reviewsQuery.isError ? (
        <p className="profile-page__error" role="alert">
          {tr(
            "Не удалось загрузить обзоры. Обновите страницу.",
            "Could not load reviews. Refresh the page.",
          )}
        </p>
      ) : null}

      {deleteError ? (
        <p className="profile-page__error" role="alert">
          {deleteError}
        </p>
      ) : null}

      {!reviewsQuery.isLoading && !reviewsQuery.isError && reviews.length === 0 ? (
        <div className="profile-page__empty" role="status">
          {emptyOwn ? (
            emptyTab === "drafts" ? (
              <p>{tr("Черновиков пока нет.", "No drafts yet.")}</p>
            ) : (
              <>
                <p>
                  {tr("Пока нет опубликованных обзоров.", "No published reviews yet.")}
                </p>
                <Link to="/create">{tr("Создать первый", "Write the first one")}</Link>
              </>
            )
          ) : (
            <p>
              {tr(
                "У пользователя пока нет опубликованных обзоров.",
                "This user has no published reviews yet.",
              )}
            </p>
          )}
        </div>
      ) : null}

      {reviews.length > 0 ? (
        <ul className="profile-page__list">
          {reviews.map((review) => (
            <li key={review.id} data-reveal-id={`review:${review.id}`}>
              <div
                className={backdrop ? "shop-list-backdrop" : undefined}
                // Подложки — тёмные картинки: поверх них всегда тёмная палитра.
                data-theme={backdrop ? "dark" : undefined}
                style={backdropStyle}
              >
                <RemoteReviewCard
                  review={review}
                  canEdit={canEdit}
                  hideStatus={!canEdit}
                  hideBackdrop={Boolean(backdrop)}
                  deleting={deletingId === review.id}
                  onDelete={canEdit ? onDelete : undefined}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function splitReviews(reviews: RemoteReviewSummary[], tab: ReviewTab) {
  const published = reviews.filter((item) => item.status === "published");
  const drafts = reviews.filter((item) => item.status === "draft");
  return {
    published,
    drafts,
    visible: tab === "published" ? published : drafts,
  };
}

function ProfileHero({
  background,
  children,
}: {
  background?: string;
  children: ReactNode;
}) {
  const phase = useImagePhase(background);
  const style: CSSProperties | undefined = background
    ? { ["--profile-hero-bg" as string]: `url("${background}")` }
    : undefined;

  return (
    <div
      className={
        background
          ? phase === "ready"
            ? "profile-page__hero profile-page__hero--has-bg profile-page__hero--bg-ready"
            : "profile-page__hero profile-page__hero--has-bg"
          : "profile-page__hero"
      }
      style={style}
    >
      {background ? (
        <span
          className={
            phase === "loading"
              ? "profile-page__hero-loader"
              : "profile-page__hero-loader profile-page__hero-loader--done"
          }
          aria-hidden
        />
      ) : null}
      {children}
    </div>
  );
}

function toUser(profile: SessionProfile | PublicProfile): User {
  return {
    id: profile.id,
    username: profile.username.trim(),
    displayName: displayName(profile),
    ...(profile.photoUrl ? { photoUrl: profile.photoUrl } : {}),
    ...(profile.avatarFrame ? { avatarFrame: profile.avatarFrame } : {}),
    ...(profile.badge ? { badge: profile.badge } : {}),
    popularityScore: 0,
    followersCount: profile.followersCount,
    followingCount: profile.followingCount,
  };
}

function displayName(
  profile: Pick<PublicProfile, "firstName" | "lastName" | "username">,
): string {
  const fullName = [profile.firstName, profile.lastName]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(" ");
  if (fullName) return fullName;
  const username = profile.username.trim();
  if (username) return username;
  return tr("Пользователь", "User");
}

function messageFromError(
  error: unknown,
  fallback = tr("Не удалось удалить обзор.", "Could not delete the review."),
): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false">
      <path fill="currentColor" d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
    </svg>
  );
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

function ShopBagIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M12 2.5 14.6 8l5.9.5-4.5 3.9 1.4 5.8L12 15.6 6.6 18.2l1.4-5.8L3.5 8.5 9.4 8 12 2.5Z"
      />
    </svg>
  );
}
