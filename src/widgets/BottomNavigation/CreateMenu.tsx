import { useMemo, type RefObject } from "react";
import { LiquidMenu, type LiquidMenuOption } from "./LiquidMenu";
import { tr } from "@/shared/i18n";

function createOptions(): readonly LiquidMenuOption[] {
  return [
    {
      to: "/create",
      tone: "accent",
      title: tr("Обзор", "Review"),
      text: tr("Оценка и рецензия", "Rating and review"),
      icon: (
        <MenuIcon>
          <path d="M5 4h10l4 4v12H5z" />
          <path d="M15 4v4h4M8.5 12h7M8.5 16h5" />
        </MenuIcon>
      ),
    },
    {
      to: "/lists?create=1",
      tone: "gold",
      title: tr("Топ", "Top"),
      text: tr("Тир-лист, рейтинг, подборка", "Tier list, ranking, collection"),
      icon: (
        <MenuIcon>
          <rect x="3.5" y="4" width="4" height="4" rx="1" />
          <rect x="3.5" y="10" width="4" height="4" rx="1" />
          <rect x="3.5" y="16" width="4" height="4" rx="1" />
          <path d="M10.5 6h10M10.5 12h7M10.5 18h4" />
        </MenuIcon>
      ),
    },
    {
      to: "/my-lists?create=template",
      tone: "plain",
      title: tr("Шаблон", "Template"),
      text: tr("Свой набор для топов", "Your own set for tops"),
      icon: (
        <MenuIcon>
          <rect x="4" y="4" width="7" height="7" rx="1.5" />
          <rect x="13" y="4" width="7" height="7" rx="1.5" />
          <rect x="4" y="13" width="7" height="7" rx="1.5" />
          <path d="M16.5 13.5v6M13.5 16.5h6" />
        </MenuIcon>
      ),
    },
    {
      to: "/battles/new",
      tone: "accent",
      title: tr("Битва мнений", "Opinion battle"),
      text: tr("Голосование «что лучше»", "A “which is better” vote"),
      icon: (
        <MenuIcon>
          <BattleIconPaths />
        </MenuIcon>
      ),
    },
  ];
}

/** Меню «Что добавить» у кнопки «+». */
export function CreateMenu(props: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
}) {
  const options = useMemo(createOptions, []);
  return (
    <LiquidMenu {...props} options={options} label={tr("Что добавить", "What to add")} />
  );
}

/** Скрещённые мечи: пункт меню и раздел «Битвы». */
export function BattleIconPaths() {
  return (
    <>
      <path d="M4 4l11 11M20 4 9 15" />
      <path d="m12.5 17.5 5-5M16.5 16.5 20 20M11.5 17.5l-5-5M7.5 16.5 4 20" />
    </>
  );
}

/** Медаль: пункт меню и уведомления о достижениях. */
export function MedalIconPaths() {
  return (
    <>
      <circle cx="12" cy="8" r="5" />
      <path d="m8 12-2 9 6-3 6 3-2-9" />
    </>
  );
}

export function MenuIcon({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      {children}
    </svg>
  );
}
