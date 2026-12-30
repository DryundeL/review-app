import { useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import type { SessionProfile } from "@/entities/user";
import { UserAvatar } from "@/shared/ui";
import { MenuIcon } from "./CreateMenu";
import { NavIcon } from "./NavIcon";
import { LiquidMenu, type LiquidMenuOption } from "./LiquidMenu";
import "./AccountMenu.css";
import { tr } from "@/shared/i18n";

// Порядок — от кнопки. Профиль открывает сам аватар.
function accountOptions(): readonly LiquidMenuOption[] {
  return [
    {
      to: "/achievements",
      tone: "gold",
      title: tr("Достижения", "Achievements"),
      text: tr("Награды и прогресс", "Rewards and progress"),
      icon: (
        <MenuIcon>
          <circle cx="12" cy="8" r="5" />
          <path d="m8 12-2 9 6-3 6 3-2-9" />
        </MenuIcon>
      ),
    },
    {
      to: "/shop",
      tone: "gold",
      title: tr("Магазин", "Shop"),
      text: tr("Рамки, фоны и подложки", "Frames, backgrounds and backdrops"),
      icon: (
        <MenuIcon>
          <path d="M4 8h16l-1 13H5L4 8Z" />
          <path d="M8 8V6a4 4 0 0 1 8 0v2" />
        </MenuIcon>
      ),
    },
    {
      to: "/ultimate",
      tone: "gold",
      title: "Ultimate",
      text: tr("Подписка и её возможности", "The subscription and its perks"),
      icon: (
        <MenuIcon>
          <path d="M7 4h10l4 6-9 10L3 10l4-6Z" />
          <path d="M3 10h18M12 20 8.5 10 11 4M12 20l3.5-10L13 4" />
        </MenuIcon>
      ),
    },
    {
      to: "/settings",
      tone: "plain",
      title: tr("Настройки", "Settings"),
      text: tr("Аккаунт и приватность", "Account and privacy"),
      icon: (
        <MenuIcon>
          <path d="M4 6h16M4 12h16M4 18h16" />
          <path d="M8 3v6M16 9v6M10 15v6" />
        </MenuIcon>
      ),
    },
  ];
}

/** Пути, при которых кнопка «⋯» подсвечена как активная. */
const ACCOUNT_PATHS = new Set<string>(accountOptions().map((item) => item.to));

/**
 * Аккаунт в шапке (только ПК): аватар ведёт в профиль, а редкие разделы
 * вытекают из «⋯» каплями — так же, как варианты у «Добавить».
 */
export function AccountMenu({ profile }: { profile: SessionProfile }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const options = useMemo(accountOptions, []);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const display =
    profile.firstName.trim() ||
    (profile.username ? `@${profile.username}` : tr("Профиль", "Profile"));

  // Переход на другую страницу (в том числе «назад») закрывает меню.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    if (open) setOpen(false);
  }

  return (
    <div className="account-menu">
      <Link
        to="/profile"
        className={
          pathname === "/profile"
            ? "account-menu__profile account-menu__profile--active"
            : "account-menu__profile"
        }
        aria-label={`${tr("Мой профиль", "My profile")}: ${display}`}
        aria-current={pathname === "/profile" ? "page" : undefined}
        title={display}
      >
        <UserAvatar
          className="account-menu__avatar"
          label={display}
          photoUrl={profile.photoUrl}
          frameUrl={profile.avatarFrame}
        />
      </Link>
      <button
        ref={triggerRef}
        type="button"
        className={
          ACCOUNT_PATHS.has(pathname)
            ? "account-menu__trigger account-menu__trigger--active"
            : "account-menu__trigger"
        }
        aria-label={tr("Аккаунт: ещё разделы", "Account: more sections")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <NavIcon name="more" className="account-menu__more" />
      </button>
      <LiquidMenu
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        options={options}
        label={tr("Аккаунт", "Account")}
      />
    </div>
  );
}
