import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import type { RemoteReviewSummary } from "@/entities/review";
import { useAuthSession } from "@/features/auth";
import { ReportReviewControl } from "@/features/report-review";
import { mediaTypeLabel } from "@/shared/types";
import { Button, MediaPoster, Modal, VoteCounts } from "@/shared/ui";
import "./RemoteReviewCard.css";
import { tr } from "@/shared/i18n";
import { editReviewPath } from "@/shared/lib/mediaObject";

type RemoteReviewCardProps = {
  review: RemoteReviewSummary;
  canEdit?: boolean;
  /** Лента: только published — иконку статуса не показываем. */
  hideStatus?: boolean;
  /** Родитель уже рисует подложку через .shop-list-backdrop. */
  hideBackdrop?: boolean;
  onDelete?: (reviewId: string) => Promise<void> | void;
  deleting?: boolean;
};

export function RemoteReviewCard({
  review,
  canEdit = false,
  hideStatus = false,
  hideBackdrop = false,
  onDelete,
  deleting = false,
}: RemoteReviewCardProps) {
  const { profile } = useAuthSession();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const media = review.mediaObject;
  const mediaTitle = media.title.trim() || tr("Произведение", "Title");
  const typeLabel = media.type ? mediaTypeLabel(media.type) : null;
  const editHref = editReviewPath(review.id, media);
  const reviewHref =
    review.status === "draft" && canEdit ? editHref : `/reviews/${review.id}`;
  const authorId = review.author?.id ?? review.authorId;
  const canReport =
    review.status === "published" && profile != null && profile.id !== authorId;
  const backdrop = hideBackdrop ? undefined : review.author?.backdrop;
  const cardStyle: CSSProperties | undefined = backdrop
    ? { ["--remote-review-backdrop" as string]: `url("${backdrop}")` }
    : undefined;

  return (
    <article
      className={backdrop ? "remote-review remote-review--backdrop" : "remote-review"}
      // Подложки — тёмные картинки: поверх них всегда тёмная палитра.
      data-theme={backdrop ? "dark" : undefined}
      style={cardStyle}
    >
      <div className="remote-review__row">
        <Link
          className="remote-review__main"
          to={reviewHref}
          aria-label={`${tr("Обзор", "Review")}: ${review.title || mediaTitle}`}
        >
          <span className="remote-review__poster">
            <MediaPoster title={mediaTitle} posterUrl={media.posterUrl} />
          </span>

          <span className="remote-review__body">
            <span
              className={
                canReport
                  ? "remote-review__meta remote-review__meta--reportable"
                  : "remote-review__meta"
              }
            >
              {typeLabel ? (
                <span className="remote-review__badge remote-review__badge--live">
                  {typeLabel}
                </span>
              ) : null}
              {review.hasSpoilers ? (
                <span className="remote-review__spoiler-flag">
                  {tr("есть спойлеры", "contains spoilers")}
                </span>
              ) : null}
              {!hideStatus ? (
                <span
                  className={
                    review.status === "draft"
                      ? "remote-review__status remote-review__status--draft"
                      : "remote-review__status remote-review__status--live"
                  }
                  title={
                    review.status === "draft"
                      ? tr("Черновик", "Draft")
                      : tr("Опубликован", "Published")
                  }
                  aria-label={
                    review.status === "draft"
                      ? tr("Черновик", "Draft")
                      : tr("Опубликован", "Published")
                  }
                >
                  {review.status === "draft" ? <DraftIcon /> : <PublishedIcon />}
                </span>
              ) : null}
            </span>

            {review.hasUnpublishedChanges ? (
              <span className="remote-review__unpublished">
                {tr("Есть неопубликованные правки", "Has unpublished changes")}
              </span>
            ) : null}
            <span className="remote-review__title">{review.title || mediaTitle}</span>

            <span className="remote-review__media">{mediaTitle}</span>

            <span className="remote-review__stats">
              <span className="remote-review__stats-left">
                <VoteCounts
                  likes={review.likesCount}
                  dislikes={review.dislikesCount}
                  views={review.viewsCount}
                  comments={review.commentsCount}
                />
              </span>
              <span
                className={
                  review.rating === null
                    ? "remote-review__rating remote-review__rating--empty"
                    : "remote-review__rating"
                }
                aria-label={
                  review.rating === null
                    ? tr("Без оценки", "No rating")
                    : tr(
                        `Оценка ${review.rating} из 10`,
                        `Rating ${review.rating} out of 10`,
                      )
                }
              >
                <span className="remote-review__rating-star" aria-hidden="true">
                  ★
                </span>
                {review.rating ?? "—"}
                <small>/10</small>
              </span>
            </span>
          </span>
        </Link>

        {canReport ? (
          <div className="remote-review__report">
            <ReportReviewControl reviewId={review.id} />
          </div>
        ) : null}
      </div>

      {canEdit ? (
        <div className="remote-review__actions">
          <Button asChild className="remote-review__action" variant="secondary">
            <Link to={editHref}>{tr("Изменить", "Edit")}</Link>
          </Button>
          {onDelete ? (
            <Button
              type="button"
              className="remote-review__action remote-review__action--danger"
              variant="secondary"
              disabled={deleting}
              onClick={() => setConfirmOpen(true)}
            >
              {tr("Удалить", "Delete")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {onDelete ? (
        <Modal
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={tr("Удалить обзор?", "Delete review?")}
        >
          <p className="remote-review__confirm-text">
            {tr(
              `«${review.title || mediaTitle}» будет удалён без возможности восстановить.`,
              `“${review.title || mediaTitle}” will be deleted permanently.`,
            )}
          </p>
          <div className="remote-review__confirm-actions">
            <Button
              type="button"
              variant="secondary"
              disabled={deleting}
              onClick={() => setConfirmOpen(false)}
            >
              {tr("Отмена", "Cancel")}
            </Button>
            <Button
              type="button"
              className="remote-review__action--danger-solid"
              disabled={deleting}
              onClick={async () => {
                await onDelete(review.id);
                setConfirmOpen(false);
              }}
            >
              {tr("Удалить", "Delete")}
            </Button>
          </div>
        </Modal>
      ) : null}
    </article>
  );
}

function PublishedIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden focusable="false">
      <circle
        cx="8"
        cy="8"
        r="6.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M4.75 8.2 6.9 10.3 11.25 5.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DraftIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden focusable="false">
      <path
        d="M3.5 12.5h3.2L12.8 6.4a1.2 1.2 0 0 0 0-1.7L11.3 3.2a1.2 1.2 0 0 0-1.7 0L4.2 8.6v3.9Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M9.2 4.1 11.9 6.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
