import { useState } from "react";
import { Link } from "react-router-dom";
import { tr } from "@/shared/i18n";
import { useCanChangeAvatar } from "../model/useCanChangeAvatar";
import { AvatarDialog } from "./AvatarDialog";
import "./AvatarButton.css";

/** The camera on one's own avatar; without a subscription it leads to its page. */
export function AvatarButton({ hasCustomAvatar }: { hasCustomAvatar?: boolean }) {
  const [open, setOpen] = useState(false);
  const canChange = useCanChangeAvatar();
  const label = tr("Сменить аватарку", "Change the avatar");
  const icon = (
    <span className="avatar-button__face" aria-hidden>
      <CameraIcon />
    </span>
  );
  return (
    <>
      {canChange ? (
        <button
          type="button"
          className="avatar-button"
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          {icon}
        </button>
      ) : (
        <Link to="/ultimate" className="avatar-button" aria-label={label}>
          {icon}
        </Link>
      )}
      <AvatarDialog
        open={open}
        onOpenChange={setOpen}
        hasCustomAvatar={hasCustomAvatar}
      />
    </>
  );
}

function CameraIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </svg>
  );
}
