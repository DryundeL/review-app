import { useCallback, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { GemIcon } from "@/entities/ultimate";
import { tr } from "@/shared/i18n";
import { AppImage, BadgeClickContext, Button, Modal, type BadgeOwner } from "@/shared/ui";
import "./UltimateBadgeProvider.css";

/** One window for every badge in the app: badges mostly sit inside links, a window there would be part of the link. */
export function UltimateBadgeProvider({ children }: { children: ReactNode }) {
  const { key } = useLocation();
  // Kept after closing, so that the window does not go blank while it fades out.
  const [owner, setOwner] = useState<BadgeOwner | null>(null);
  // Bound to the page it was opened on: any navigation, "back" included, closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const explain = useCallback(
    (next: BadgeOwner) => {
      setOwner(next);
      setOpenOn(key);
    },
    [key],
  );

  return (
    <BadgeClickContext value={explain}>
      {children}
      <Modal
        open={openOn === key}
        onOpenChange={(open) => {
          if (!open) setOpenOn(null);
        }}
        title="review-hub ultimate"
        className="ultimate-badge-modal"
      >
        {owner ? (
          <div className="ultimate-badge-modal__body">
            <AppImage
              className="ultimate-badge-modal__image"
              src={owner.badge}
              alt=""
              objectFit="contain"
            />
            <p className="ultimate-badge-modal__title">
              {tr("У ", "")}
              <strong>{owner.name}</strong>{" "}
              {tr("есть подписка Ultimate", "has an Ultimate subscription")}
            </p>
            <p className="ultimate-badge-modal__text">
              {tr(
                "Поэтому рядом с ником значок. С подпиской можно выбрать свой, а ещё поставить свою аватарку, рамку и плашку.",
                "That is why there is a badge by the name. The subscription lets you pick your own, along with an avatar, a frame and a nameplate.",
              )}
            </p>
            <Button asChild className="ultimate-badge-modal__link">
              <Link to="/ultimate">
                <GemIcon />
                {tr("Подробнее об Ultimate", "More about Ultimate")}
              </Link>
            </Button>
          </div>
        ) : null}
      </Modal>
    </BadgeClickContext>
  );
}
