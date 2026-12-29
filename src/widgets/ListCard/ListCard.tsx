import { Link } from "react-router-dom";
import { listTypeLabel, type Card } from "@/entities/list";
import { formatLabel } from "./formatLabels";
import { MediaPoster, UserAvatar, UserName } from "@/shared/ui";
import "./ListCard.css";
import { tr } from "@/shared/i18n";

type ListCardProps = {
  card: Card;
  href: string;
  /** Шаблон помечается бейджем, чтобы его не путали с топом. */
  kind?: "templates" | "results";
};

export function ListCard({ card, href, kind }: ListCardProps) {
  const typeLabel = listTypeLabel(card.typeCode);
  return (
    <article className="list-card">
      <Link
        className="list-card__main"
        to={href}
        aria-label={`${kind === "templates" ? tr("Шаблон", "Template") : tr("Топ", "Top")}: ${card.title}`}
      >
        <span className="list-card__cover">
          <MediaPoster title={card.title} posterUrl={card.coverUrl} />
        </span>
        <span className="list-card__body">
          <span className="list-card__meta">
            {kind === "templates" ? (
              <span className="list-card__badge list-card__badge--template">
                {tr("Шаблон", "Template")}
              </span>
            ) : null}
            <span className="list-card__badge">{formatLabel(card.format)}</span>
            {typeLabel ? <span className="list-card__badge">{typeLabel}</span> : null}
            {card.status === "draft" ? (
              <span className="list-card__badge list-card__badge--status">
                {tr("Черновик", "Draft")}
              </span>
            ) : null}
            {card.visibility === "unlisted" ? (
              <span className="list-card__badge list-card__badge--status">
                {tr("По ссылке", "Link only")}
              </span>
            ) : null}
            {card.moderation === "hidden" ? (
              <span className="list-card__badge list-card__badge--danger">
                {tr("Скрыто модератором", "Hidden by a moderator")}
              </span>
            ) : null}
          </span>
          <span className="list-card__title">{card.title}</span>
          {card.templateTitle ? (
            <span className="list-card__subtitle">
              {tr("по шаблону", "from template")} «{card.templateTitle}»
            </span>
          ) : null}
          <span className="list-card__author">
            <UserAvatar
              className="list-card__avatar"
              label={card.author.username}
              photoUrl={card.author.photoUrl}
              frameUrl={card.author.avatarFrame}
            />
            <UserName nameplate={card.author.nameplate} badge={card.author.badge}>
              {card.author.username}
            </UserName>
          </span>
        </span>
      </Link>
    </article>
  );
}
