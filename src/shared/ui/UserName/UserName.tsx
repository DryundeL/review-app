import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { storageImageUrl } from "@/shared/lib/storageImageUrl";
import { AppImage, useImagePhase } from "../AppImage";
import "./UserName.css";

type UserNameProps = {
  children: ReactNode;
  nameplate?: string;
  badge?: string;
  className?: string;
};

export function UserName({
  children,
  nameplate: rawNameplate,
  badge: rawBadge,
  className,
}: UserNameProps) {
  const nameplate = storageImageUrl(rawNameplate);
  const badge = storageImageUrl(rawBadge);
  // White text without its dark plate is unreadable in the light theme.
  const hasPlate = useImagePhase(nameplate) !== "error" && nameplate !== undefined;

  if (!hasPlate && !badge) return <span className={className}>{children}</span>;

  return (
    <span className={cn("user-name", className)}>
      <span
        className={cn("user-name__text", hasPlate && "user-name__text--plate")}
        style={hasPlate ? { borderImageSource: `url("${nameplate}")` } : undefined}
      >
        {children}
      </span>
      {badge ? (
        <AppImage
          className="user-name__badge"
          src={badge}
          alt=""
          aria-hidden
          decoding="async"
          objectFit="contain"
        />
      ) : null}
    </span>
  );
}
