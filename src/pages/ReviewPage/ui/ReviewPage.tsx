import { FollowButton } from "@/features/follow-user";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  getReview,
  reviewJsonLd,
  viewReview,
  voteReview,
  type RemoteReview,
} from "@/entities/review";
import { useAuthSession } from "@/features/auth";
import { ReportReviewControl } from "@/features/report-review";
import { ApiError } from "@/shared/api";
import { appConfig } from "@/shared/config";
import { usePageMeta } from "@/shared/hooks";
import { truncateMeta, type PageMeta } from "@/shared/lib/pageMeta";
import { reviewPhotos, reviewVisibleText } from "@/shared/lib/reviewHtml";
import { safeHttpsUrl } from "@/shared/lib/safeHttpsUrl";
import { getVisitorId } from "@/shared/lib/visitorId";
import { mediaTypeLabel } from "@/shared/types";
import {
  Button,
  DislikeIcon,
  LikeIcon,
  MediaPoster,
  PhotoViewer,
  SpoilerText,
  UserAvatar,
  UserName,
  VoteCounts,
} from "@/shared/ui";
import { ReviewComments } from "@/widgets/ReviewComments/ReviewComments";
import "./ReviewPage.css";
import { tr } from "@/shared/i18n";
import { editReviewPath, mediaObjectPath } from "@/shared/lib/mediaObject";

export function ReviewPage() {
  const { reviewId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, phase } = useAuthSession();
  const queryClient = useQueryClient();
  /** Optimistic override; источник правды — review.viewerIsLike с бэка. */
  const [myVoteOverride, setMyVoteOverride] = useState<boolean | null>(null);

  const reviewQuery = useQuery({
    queryKey: ["review", reviewId],
    queryFn: ({ signal }) => getReview(reviewId!, signal),
    enabled: Boolean(reviewId),
    retry: false,
  });

  useEffect(() => {
    setMyVoteOverride(null);
  }, [reviewId]);

  const pageMeta = useMemo((): PageMeta => {
    const path = reviewId ? `/reviews/${reviewId}` : "/reviews";
    if (!reviewQuery.data) {
      return { path, title: tr("Обзор", "Review"), noindex: reviewQuery.isError };
    }
    const review = reviewQuery.data;
    const mediaTitle = review.mediaObject.title.trim() || tr("Произведение", "Title");
    const reviewTitle = review.title.trim();
    // В выдаче ищут по названию произведения, поэтому оно идёт первым.
    const heading = `«${mediaTitle}» — ${tr("обзор", "review")}`;
    const ratingText =
      review.rating !== null ? `${tr("Оценка", "Rating")} ${review.rating}/10.` : "";
    return {
      path,
      title:
        reviewTitle && reviewTitle !== mediaTitle
          ? `${heading}: ${reviewTitle}`
          : heading,
      description: truncateMeta(
        `${ratingText} ${reviewVisibleText(review.body) || reviewTitle}`.trim(),
      ),
      image: safeHttpsUrl(review.mediaObject.posterUrl),
      noindex: review.status !== "published",
      type: "article",
      jsonLd: reviewJsonLd(review, appConfig.siteUrl),
    };
  }, [reviewId, reviewQuery.data, reviewQuery.isError]);

  usePageMeta(pageMeta);
  const backdrop = reviewQuery.data?.author.backdrop;

  const viewerId = profile?.id ?? null;
  const isGuest = phase === "anonymous";
  const reviewAuthorId = reviewQuery.data?.authorId ?? null;

  useEffect(() => {
    if (!reviewId || !reviewAuthorId) return;
    // Пока сессия не определилась, не шлём ничего, чтобы не засчитать гостя и пользователя.
    let visitorId: string | undefined;
    if (viewerId) {
      if (reviewAuthorId === viewerId) return;
    } else if (isGuest) {
      visitorId = getVisitorId() ?? undefined;
      if (!visitorId) return;
    } else {
      return;
    }
    void viewReview(reviewId, { visitorId }).catch(() => {
      // просмотр не критичен для чтения: ошибку не показываем и не повторяем
    });
  }, [viewerId, isGuest, reviewId, reviewAuthorId]);

  const voteMutation = useMutation({
    mutationFn: (isLike: boolean) => voteReview(reviewId!, isLike),
    onMutate: (isLike) => {
      const previous = myVoteOverride;
      setMyVoteOverride(isLike);
      return { previous };
    },
    onError: (_error, _isLike, context) => {
      setMyVoteOverride(context?.previous ?? null);
    },
    onSuccess: async () => {
      setMyVoteOverride(null);
      await queryClient.invalidateQueries({ queryKey: ["review", reviewId] });
    },
  });

  // An open photo is a history entry of its own, so the back gesture closes it.
  const photoIndex = (location.state as { photo?: number } | null)?.photo;
  const openPhoto = (photo: number) =>
    navigate({ search: location.search, hash: location.hash }, { state: { photo } });

  // Счётчик растёт локально: перезапрос обзора ради +1 лишний.
  // Если бэкенд не отдал commentsCount, кэш не трогаем — счётчик остаётся скрытым.
  const onCommentCreated = () => {
    queryClient.setQueryData<RemoteReview>(["review", reviewId], (previous) =>
      previous && previous.commentsCount !== undefined
        ? { ...previous, commentsCount: previous.commentsCount + 1 }
        : previous,
    );
  };

  if (!reviewId) {
    return (
      <section className="review-page screen">
        <p>{tr("Обзор не найден.", "Review not found.")}</p>
        <Link to="/">{tr("На ленту", "Back to feed")}</Link>
      </section>
    );
  }

  if (reviewQuery.isLoading) {
    return (
      <section className="review-page screen" aria-busy="true">
        <p className="muted">{tr("Загрузка обзора…", "Loading review…")}</p>
      </section>
    );
  }

  if (reviewQuery.isError || !reviewQuery.data) {
    const notFound =
      reviewQuery.error instanceof ApiError && reviewQuery.error.status === 404;
    return (
      <section className="review-page screen">
        <h1>
          {notFound
            ? tr("Обзор недоступен", "Review unavailable")
            : tr("Ошибка загрузки", "Loading error")}
        </h1>
        <p className="muted">
          {notFound
            ? tr(
                "Нет такого обзора или это чужой черновик.",
                "This review does not exist or is someone else's draft.",
              )
            : tr("Попробуйте ещё раз позже.", "Please try again later.")}
        </p>
        <Link to="/profile">{tr("В профиль", "To profile")}</Link>
      </section>
    );
  }

  const review = reviewQuery.data;
  const authorId = review.author.id;
  const isOwn = Boolean(profile && authorId === profile.id);
  const username = review.author.username.trim();
  const authorLabel = username ? `@${username}` : tr("Автор", "Author");
  const myVote =
    myVoteOverride ??
    (typeof review.viewerIsLike === "boolean" ? review.viewerIsLike : null);
  const media = review.mediaObject;
  const mediaTitle = media.title.trim() || tr("Произведение", "Title");
  const typeLabel = mediaTypeLabel(media.type);
  const pageStyle: CSSProperties | undefined = backdrop
    ? { ["--review-page-backdrop" as string]: `url("${backdrop}")` }
    : undefined;

  return (
    <article
      className={
        backdrop ? "review-page screen review-page--backdrop" : "review-page screen"
      }
      // Подложка автора — тёмная картинка на всю страницу: палитра всегда тёмная.
      data-theme={backdrop ? "dark" : undefined}
      style={pageStyle}
    >
      <div className="review-page__author">
        <Link className="review-page__author-link" to={`/profiles/${authorId}`}>
          <UserAvatar
            className="review-page__avatar"
            label={authorLabel}
            photoUrl={review.author.photoUrl}
            frameUrl={review.author.avatarFrame}
          />
          <UserName
            className="review-page__author-name"
            nameplate={review.author.nameplate}
            badge={review.author.badge}
          >
            {authorLabel}
          </UserName>
        </Link>
        {!isOwn ? (
          <div className="review-page__author-actions">
            <ReportReviewControl reviewId={review.id} />
            <FollowButton userId={authorId} />
          </div>
        ) : null}
      </div>
      <header className="review-page__head">
        <div className="review-page__poster" aria-hidden>
          <MediaPoster title={mediaTitle} posterUrl={media.posterUrl} />
        </div>
        <div className="review-page__titles">
          {review.hasSpoilers ? (
            <div className="review-page__meta">
              <span className="review-page__spoiler-flag">
                {tr("есть спойлеры", "contains spoilers")}
              </span>
            </div>
          ) : null}
          <p className="review-page__media">
            <span className="review-page__type">{typeLabel}</span>
            <span aria-hidden>·</span>
            <Link to={mediaObjectPath(media)}>{mediaTitle}</Link>
          </p>
          <h1>{review.title || mediaTitle}</h1>
          <p className="review-page__stats">
            <VoteCounts
              likes={review.likesCount}
              dislikes={review.dislikesCount}
              views={review.viewsCount}
              comments={review.commentsCount}
            />
            <span
              className="review-page__rating"
              aria-label={tr(
                `Оценка ${review.rating} из 10`,
                `Rating ${review.rating} out of 10`,
              )}
            >
              {review.rating}
              <small>/10</small>
            </span>
          </p>
          <Button asChild variant="secondary" className="review-page__media-button">
            <Link to={mediaObjectPath(media)}>
              {tr("О произведении →", "About the title →")}
            </Link>
          </Button>
          {isOwn ? (
            <Link className="review-page__edit" to={editReviewPath(review.id, media)}>
              {tr("Изменить", "Edit")}
            </Link>
          ) : null}
        </div>
      </header>

      <div className="review-page__blocks">
        <SpoilerText text={review.body} photoTitle={mediaTitle} onPhotoOpen={openPhoto} />
        <PhotoViewer
          photos={reviewPhotos(review.body)}
          index={photoIndex}
          title={tr(`Фото, обзор «${mediaTitle}»`, `Photo, review of ${mediaTitle}`)}
          onClose={() => navigate(-1)}
        />
      </div>

      {!profile ? (
        <div className="review-page__vote">
          <Button asChild>
            <Link to="/profile">{tr("Войти", "Sign in")}</Link>
          </Button>
        </div>
      ) : !isOwn ? (
        <div
          className="review-page__vote"
          role="group"
          aria-label={tr("Оценка обзора", "Rate the review")}
        >
          <Button
            type="button"
            className="review-page__vote-btn"
            variant={myVote === true ? "primary" : "secondary"}
            aria-label={tr("Нравится", "Like")}
            aria-pressed={myVote === true}
            aria-busy={voteMutation.isPending}
            disabled={!profile || voteMutation.isPending}
            onClick={() => voteMutation.mutate(true)}
          >
            <LikeIcon size={20} />
            <span>{review.likesCount}</span>
          </Button>
          <Button
            type="button"
            className="review-page__vote-btn review-page__vote-dislike"
            variant="secondary"
            aria-label={tr("Не нравится", "Dislike")}
            aria-pressed={myVote === false}
            aria-busy={voteMutation.isPending}
            disabled={!profile || voteMutation.isPending}
            onClick={() => voteMutation.mutate(false)}
          >
            <DislikeIcon size={20} />
            <span>{review.dislikesCount}</span>
          </Button>
        </div>
      ) : null}
      {review.status === "published" ? (
        <ReviewComments
          key={review.id}
          reviewId={review.id}
          onCommentCreated={onCommentCreated}
        />
      ) : null}
    </article>
  );
}
