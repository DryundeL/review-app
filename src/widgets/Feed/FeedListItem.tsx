import { Link } from "react-router-dom";
import { listTypeLabel, reportList } from "@/entities/list";
import type { FeedListSummary } from "@/entities/review";
import { ReportListControl } from "@/features/report-list";
import { MediaPoster, VoteCounts } from "@/shared/ui";
import { formatLabel } from "@/widgets/ListCard";
import { backdropStyle } from "./backdropStyle";
import { FeedAuthor } from "./FeedAuthor";
import "./Feed.css";
import "./FeedListItem.css";
import { tr } from "@/shared/i18n";

type FeedListItemProps = {
  list: FeedListSummary;
  viewerId: string | null;
};

export function FeedListItem({ list, viewerId }: FeedListItemProps) {
  const backdrop = list.author.backdrop;
  const typeLabel = listTypeLabel(list.typeCode);
  const formatName = formatLabel(list.format);
  const title = list.title.trim() || formatName;
  const canReport = viewerId !== null && viewerId !== list.authorId;

  return (
    <div className="feed-item">
      <FeedAuthor authorId={list.authorId} author={list.author} viewerId={viewerId} />
      <div
        className={backdrop ? "shop-list-backdrop" : undefined}
        // Подложки — тёмные картинки: поверх них всегда тёмная палитра.
        data-theme={backdrop ? "dark" : undefined}
        style={backdropStyle(backdrop)}
      >
        <article className="feed-list">
          <Link
            className="feed-list__main"
            to={`/list-results/${list.id}`}
            aria-label={`${formatName}: ${title}`}
          >
            <span className="feed-list__cover" aria-hidden="true">
              <span className="feed-list__cover-stack" />
              <span className="feed-list__cover-image">
                <MediaPoster title={title} posterUrl={list.coverUrl} />
              </span>
            </span>

            <span
              className={
                canReport
                  ? "feed-list__body feed-list__body--reportable"
                  : "feed-list__body"
              }
            >
              <span className="feed-list__meta">
                <span className="feed-list__badge feed-list__badge--format">
                  {formatName}
                </span>
                {typeLabel ? <span className="feed-list__badge">{typeLabel}</span> : null}
              </span>
              <span className="feed-list__title">{title}</span>
              {list.templateTitle ? (
                <span className="feed-list__template">
                  {tr("по шаблону", "from template")} «{list.templateTitle}»
                </span>
              ) : null}
              <span className="feed-list__stats">
                <VoteCounts
                  likes={list.likesCount}
                  dislikes={list.dislikesCount}
                  views={list.viewsCount}
                  comments={list.commentsCount}
                />
              </span>
            </span>
          </Link>

          {canReport ? (
            <div className="feed-list__report">
              <ReportListControl
                submit={(reason) => reportList("results", list.id, reason)}
              />
            </div>
          ) : null}
        </article>
      </div>
    </div>
  );
}
