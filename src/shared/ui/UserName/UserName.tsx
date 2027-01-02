import { useContext, type MouseEvent, type ReactNode } from "react";
import { tr } from "@/shared/i18n";
import { cn } from "@/shared/lib/cn";
import { storageImageUrl } from "@/shared/lib/storageImageUrl";
import { AppImage, useImagePhase } from "../AppImage";
import { BadgeClickContext } from "./BadgeClickContext";
import "./UserName.css";

type UserNameProps = {
  children: ReactNode;
  nameplate?: string;
  badge?: string;
  /** A try-on: the person does not own this badge, so there is nothing to explain. */
  sample?: boolean;
  className?: string;
};

export function UserName({
  children,
  nameplate: rawNameplate,
  badge: rawBadge,
  sample = false,
  className,
}: UserNameProps) {
  const nameplate = storageImageUrl(rawNameplate);
  const badge = storageImageUrl(rawBadge);
  const onBadgeClick = useContext(BadgeClickContext);
  // White text without its dark plate is unreadable in the light theme.
  const hasPlate = useImagePhase(nameplate) !== "error" && nameplate !== undefined;

  if (!hasPlate && !badge) return <span className={className}>{children}</span>;

  const badgeImage = badge ? (
    <AppImage
      className="user-name__badge"
      src={badge}
      alt=""
      aria-hidden
      decoding="async"
      objectFit="contain"
    />
  ) : null;

  return (
    <span className={cn("user-name", className)}>
      <span
        className={cn("user-name__text", hasPlate && "user-name__text--plate")}
        style={hasPlate ? { borderImageSource: `url("${nameplate}")` } : undefined}
      >
        {children}
      </span>
      {badge && onBadgeClick && !sample ? (
        <button
          type="button"
          className="user-name__badge-button"
          aria-label={tr("Значок Ultimate", "Ultimate badge")}
          aria-haspopup="dialog"
          onClick={(event: MouseEvent) => {
            // The name is usually a link, and the badge must not follow it.
            event.preventDefault();
            event.stopPropagation();
            onBadgeClick({ badge, name: children });
          }}
        >
          {badgeImage}
        </button>
      ) : (
        badgeImage
      )}
    </span>
  );
}
