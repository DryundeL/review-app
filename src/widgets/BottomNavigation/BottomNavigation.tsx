import { useRef, useState, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, useLocation } from "react-router-dom";
import { fetchUnreadNotificationsCount } from "@/entities/settings";
import { useAuthSession, refreshSessionProfile } from "@/features/auth";
import { refreshQueriesForPath } from "@/shared/lib/refreshHome";
import { BrandLogo } from "@/shared/ui";
import { AccountMenu } from "./AccountMenu";
import { CreateMenu } from "./CreateMenu";
import { NavIcon } from "./NavIcon";
import {
  homeLink,
  notificationsLink,
  profileLink,
  searchLink,
  sectionLinks,
} from "./navLinks";
import { activeSection, activeTab } from "./navSection";
import "./BottomNavigation.css";
import { tr } from "@/shared/i18n";

export function BottomNavigation({ hideOnMobile = false }: { hideOnMobile?: boolean }) {
  const location = useLocation();
  const { profile } = useAuthSession();
  const section = activeSection(location.pathname);
  // На телефоне видны только вкладки, на ПК — ещё и разделы между ними.
  const tabs = profile
    ? [homeLink, searchLink, notificationsLink, profileLink]
    : [homeLink, searchLink];
  const items = [homeLink, searchLink, ...sectionLinks, ...tabs.slice(2)];
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const createRef = useRef<HTMLButtonElement>(null);
  // Переход на другую страницу (в том числе «назад») закрывает меню.
  const [menuPath, setMenuPath] = useState(location.pathname);
  if (menuPath !== location.pathname) {
    setMenuPath(location.pathname);
    if (createOpen) setCreateOpen(false);
  }

  const unreadQuery = useQuery({
    queryKey: ["notifications-unread"],
    queryFn: ({ signal }) => fetchUnreadNotificationsCount(signal),
    refetchInterval: 60_000,
    enabled: Boolean(profile),
  });

  const tab = activeTab(location.pathname);
  const activeIndex = tabs.findIndex((link) => link.to === tab);

  const unreadCount = unreadQuery.data?.count ?? 0;
  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <nav
      className={`bottom-nav${hideOnMobile ? " bottom-nav--desktop-only" : ""}`}
      aria-label={tr("Основная навигация", "Main navigation")}
    >
      <div className="bottom-nav__panel">
        <NavLink
          to="/"
          end
          className="bottom-nav__brand"
          aria-label={tr("Review Hub — главная", "Review Hub — home")}
        >
          <BrandLogo className="bottom-nav__logo" />
        </NavLink>
        <div
          className="bottom-nav__items"
          style={
            {
              "--active-tab": Math.max(0, activeIndex),
              "--tab-count": tabs.length,
            } as CSSProperties
          }
        >
          <div className="bottom-nav__bar" aria-hidden="true" />
          <span
            className="bottom-nav__indicator"
            data-visible={activeIndex >= 0}
            aria-hidden="true"
          />
          {items.map((link) => {
            const showBadge = link.icon === "bell" && unreadCount > 0;
            const isSection = sectionLinks.some((item) => item.to === link.to);
            const isCurrentPage = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                aria-label={
                  showBadge
                    ? `${link.label()}, ${tr("непрочитанных", "unread")}: ${unreadCount}`
                    : link.label()
                }
                aria-current={
                  isCurrentPage ? "page" : section === link.to ? "true" : undefined
                }
                className={[
                  "bottom-nav__link",
                  `bottom-nav__link--${link.icon}`,
                  isSection ? "bottom-nav__link--section" : "",
                  section === link.to ? "bottom-nav__link--active" : "",
                  tab === link.to ? "bottom-nav__link--tab-active" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={(event) => {
                  // Повторный тап по активной вкладке — перезапросить данные экрана.
                  // Раздел с параметрами (?tab=…) по клику открывается с начала.
                  if (!isCurrentPage || (isSection && location.search)) return;
                  event.preventDefault();
                  refreshQueriesForPath(queryClient, link.to);
                  if (link.to === "/profile") {
                    refreshSessionProfile();
                  }
                }}
              >
                <span className="bottom-nav__icon-wrap">
                  <NavIcon name={link.icon} />
                  {showBadge ? (
                    <span className="bottom-nav__badge" aria-hidden>
                      {badgeLabel}
                    </span>
                  ) : null}
                </span>
                <span className="bottom-nav__label">{link.label()}</span>
              </Link>
            );
          })}
        </div>
      </div>
      {profile ? (
        <>
          <button
            ref={createRef}
            type="button"
            aria-label={createOpen ? tr("Закрыть", "Close") : tr("Добавить", "Add")}
            aria-haspopup="dialog"
            aria-expanded={createOpen}
            className={[
              "bottom-nav__link",
              "bottom-nav__create",
              location.pathname === "/create" ? "bottom-nav__link--active" : "",
              createOpen ? "bottom-nav__create--open" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={() => setCreateOpen((value) => !value)}
          >
            <span className="bottom-nav__icon-wrap">
              <NavIcon name="plus" />
            </span>
            <span className="bottom-nav__label bottom-nav__label--create">
              {createOpen ? tr("Закрыть", "Close") : tr("Добавить", "Add")}
            </span>
          </button>
          <CreateMenu
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            anchorRef={createRef}
          />
          <AccountMenu profile={profile} />
        </>
      ) : (
        <NavLink
          to="/profile"
          end
          aria-label={tr("Войти", "Sign in")}
          className={({ isActive }) =>
            `bottom-nav__link bottom-nav__create${isActive ? " bottom-nav__link--active" : ""}`
          }
        >
          <span className="bottom-nav__icon-wrap">
            <NavIcon name="user" />
          </span>
          <span className="bottom-nav__label bottom-nav__label--create">
            {tr("Войти", "Sign in")}
          </span>
        </NavLink>
      )}
    </nav>
  );
}
