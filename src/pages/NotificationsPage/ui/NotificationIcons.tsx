import { CommentsIcon, LikeIcon } from "@/shared/ui";
import type { ReactNode } from "react";
import { BattleIconPaths, MedalIconPaths } from "@/widgets/BottomNavigation";

type IconProps = { size?: number };

/** Значок на аватаре. null — у типа нет значка. */
export function NotificationTypeIcon({ type, size }: IconProps & { type: string }) {
  switch (type) {
    case "like":
    case "list_like":
      return <LikeIcon size={size} />;
    case "comment":
      return <CommentsIcon size={size} />;
    case "comment_reply":
      return <ReplyIcon size={size} />;
    case "follow":
      return <PersonIcon size={size} />;
    case "follow_request":
      return <PersonAddIcon size={size} />;
    case "follow_approved":
      return <CheckIcon size={size} />;
    default:
      return null;
  }
}

export function ReplyIcon({ size = 18 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M10 8.5V5a1 1 0 0 0-1.7-.7l-6 6a1 1 0 0 0 0 1.4l6 6A1 1 0 0 0 10 17v-3.4c4.6.2 7.7 1.6 10.2 5.1a.6.6 0 0 0 1.1-.4C20.5 12.6 16.6 9.2 10 8.5Z"
      />
    </svg>
  );
}

export function PersonIcon({ size = 18 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.5-8 5.6 0 .8.6 1.4 1.4 1.4h13.2c.8 0 1.4-.6 1.4-1.4C20 16.5 16.4 14 12 14Z"
      />
    </svg>
  );
}

export function PersonAddIcon({ size = 18 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M10 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.5-8 5.6 0 .8.6 1.4 1.4 1.4h13.2c.8 0 1.4-.6 1.4-1.4 0-3.1-3.6-5.6-8-5.6Zm9-6a1 1 0 0 0-1 1v2h-2a1 1 0 1 0 0 2h2v2a1 1 0 1 0 2 0v-2h2a1 1 0 1 0 0-2h-2V9a1 1 0 0 0-1-1Z"
      />
    </svg>
  );
}

export function BellIcon({ size = 18 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M12 2a7 7 0 0 0-7 7c0 4.4-1.2 6.1-2 6.8A1.2 1.2 0 0 0 3.8 18h16.4a1.2 1.2 0 0 0 .8-2.2c-.8-.7-2-2.4-2-6.8a7 7 0 0 0-7-7Zm-2.6 17.5a2.7 2.7 0 0 0 5.2 0H9.4Z"
      />
    </svg>
  );
}

function CheckIcon({ size = 18 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false">
      <path
        d="m5 12.5 4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BattleIcon() {
  return (
    <StrokeIcon>
      <BattleIconPaths />
    </StrokeIcon>
  );
}

export function MedalIcon() {
  return (
    <StrokeIcon>
      <MedalIconPaths />
    </StrokeIcon>
  );
}

function StrokeIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function SettingsGearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.6.24-1.15.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.77 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.42.34.66.22l2.39-.96c.48.39 1.03.7 1.63.94l.36 2.54c.05.24.25.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.6-.24 1.15-.55 1.63-.94l2.39.96c.24.12.52.02.66-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
      />
    </svg>
  );
}
