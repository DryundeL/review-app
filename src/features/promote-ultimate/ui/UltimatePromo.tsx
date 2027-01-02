import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  GemIcon,
  ultimateBadgeImage,
  ultimateSetImages,
  type UltimateSet,
} from "@/entities/ultimate";
import { plural, tr } from "@/shared/i18n";
import { UserAvatar, UserName } from "@/shared/ui";
import { hideUltimateCard, isUltimateCardHidden } from "../model/cardDismissal";
import { useUltimatePromo } from "../model/useUltimatePromo";
import "./UltimatePromo.css";

/** A thin row under the logo, stuck to the top together with it. */
export function UltimateBar() {
  if (!useUltimatePromo()) return null;
  return (
    <Link className="ultimate-bar" to="/ultimate">
      <GemIcon size={15} />
      <strong>Ultimate</strong>
      <span>{tr("Аватарка, фото и рамки", "Avatar, photos and frames")}</span>
      <span aria-hidden>›</span>
    </Link>
  );
}

/** The person's own name and avatar dressed in a set. Closing hides it for 30 days. */
export function UltimateCard() {
  const profile = useUltimatePromo();
  const [hidden, setHidden] = useState(isUltimateCardHidden);
  if (!profile || hidden) return null;

  const { avatarFrame, nameplate } = ultimateSetImages("amethyst");
  const label = profile.username ? `@${profile.username}` : profile.firstName;
  return (
    <Banner set="amethyst">
      <UserAvatar
        className="ultimate-banner__avatar"
        label={profile.username || label}
        photoUrl={profile.photoUrl}
        frameUrl={avatarFrame}
      />
      <div className="ultimate-banner__body">
        <UserName
          className="ultimate-banner__name"
          nameplate={nameplate}
          badge={ultimateBadgeImage("game")}
          sample
        >
          {label}
        </UserName>
        <p>
          {tr(
            "Рамка, плашка и значок: примерьте на свой профиль",
            "A frame, a nameplate and a badge: try them on your profile",
          )}
        </p>
        <BannerLink>{tr("Доступно в Ultimate", "Available in Ultimate")}</BannerLink>
      </div>
      <button
        type="button"
        className="ultimate-banner__close"
        aria-label={tr("Скрыть предложение Ultimate", "Hide the Ultimate offer")}
        onClick={() => {
          hideUltimateCard();
          setHidden(true);
        }}
      >
        ×
      </button>
    </Banner>
  );
}

export function UltimateStrip() {
  if (!useUltimatePromo()) return null;
  return (
    <Link className="ultimate-strip" to="/ultimate">
      <GemIcon size={24} />
      <span className="ultimate-strip__body">
        <strong>{tr("Выделитесь в поиске", "Stand out in search")}</strong>
        <span>
          {tr(
            "Плашка и значок у ника доступны по подписке",
            "A nameplate and a badge come with the subscription",
          )}
        </span>
      </span>
      <span aria-hidden>›</span>
    </Link>
  );
}

export function UltimateShopBanner({ count }: { count: number }) {
  if (!useUltimatePromo() || count === 0) return null;
  return (
    <Banner set="emerald">
      <div className="ultimate-banner__body">
        <strong>
          {count} {plural(count, ["предмет", "предмета", "предметов"], ["item", "items"])}{" "}
          Ultimate
        </strong>
        <p>
          {tr(
            "Открываются все сразу, очки не нужны",
            "All unlocked at once, no points needed",
          )}
        </p>
        <BannerLink>{tr("Смотреть подписку", "See the subscription")}</BannerLink>
      </div>
    </Banner>
  );
}

function Banner({ set, children }: { set: UltimateSet; children: ReactNode }) {
  return (
    <aside
      className="ultimate-banner"
      aria-label="Ultimate"
      // The picture is dark in both themes.
      data-theme="dark"
      style={{
        ["--ultimate-banner" as string]: `url("${ultimateSetImages(set).background}")`,
      }}
    >
      {children}
    </aside>
  );
}

function BannerLink({ children }: { children: ReactNode }) {
  return (
    <Link className="ultimate-banner__link" to="/ultimate">
      <GemIcon size={15} />
      {children}
    </Link>
  );
}
