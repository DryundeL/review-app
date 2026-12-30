import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router-dom";
import { ContentPreferencesOnboarding } from "@/features/content-preferences/ContentPreferences";
import { refreshSessionProfile } from "@/features/auth";
import { UltimateBar } from "@/features/promote-ultimate";
import { useMediaQuery, usePageMeta } from "@/shared/hooks";
import { metaForPath } from "@/shared/lib/pageMeta";
import { refreshHomeFeed } from "@/shared/lib/refreshHome";
import { createRouteScrollRestoration } from "@/shared/lib/routeScroll";
import { BrandLogo } from "@/shared/ui";
import { BottomNavigation, sectionLinks } from "@/widgets/BottomNavigation";
import { RightRail } from "@/widgets/RightRail";
import "./AppShell.css";
import { tr } from "@/shared/i18n";

/** Страница шаблона или топа (не редактор). */
function isListViewPath(pathname: string): boolean {
  return /^\/list-(?:templates|results)\/[^/]+$/.test(pathname);
}

/** Куда вести «Назад», если в истории некуда (страницу открыли по ссылке). */
function backFallback(pathname: string): string {
  if (pathname === "/settings" || pathname === "/shop") return "/profile";
  if (isSectionRoot(pathname)) return "/search";
  if (pathname === "/my-lists" || isListViewPath(pathname)) return "/lists";
  if (pathname.startsWith("/battles/")) return "/battles";
  return "/";
}

function showBackButton(pathname: string): boolean {
  return (
    pathname === "/settings" ||
    pathname === "/shop" ||
    pathname === "/ultimate" ||
    pathname === "/create" ||
    pathname === "/achievements" ||
    pathname.startsWith("/media-objects/") ||
    pathname.startsWith("/reviews/") ||
    // «Топов» нет в нижнем меню на телефоне — без кнопки отсюда не выйти.
    pathname === "/lists" ||
    pathname === "/my-lists" ||
    pathname === "/catalog" ||
    pathname.startsWith("/catalog/") ||
    pathname === "/battles" ||
    (pathname.startsWith("/battles/") && pathname !== "/battles/new") ||
    isListViewPath(pathname)
    // Редакторы шаблона, топа и битвы — без кнопки: у них свой выход через guard несохранённых правок.
    // /profiles/:id — «Назад» в topbar профиля (как «Магазин» на своём).
  );
}

/** Разделы из шапки ПК: там «Назад» не нужна, на телефоне они открываются из поиска. */
function isSectionRoot(pathname: string): boolean {
  return sectionLinks.some((link) => link.to === pathname);
}

/** Страницы-ленты, рядом с которыми на широком ПК есть место для рекомендаций. */
function showRightRail(pathname: string): boolean {
  return pathname === "/" || pathname === "/notifications";
}

/** Совпадает с брейкпоинтом .app-shell--rail в AppShell.css. */
const RAIL_QUERY = "(min-width: 1088px)";

/** React Router кладёт idx в history.state — надёжнее, чем history.length. */
function canNavigateBack(): boolean {
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  return typeof idx === "number" ? idx > 0 : window.history.length > 1;
}

export function AppShell() {
  const { pathname, search, key: locationKey } = useLocation();
  const navigationType = useNavigationType();
  const mainRef = useRef<HTMLElement>(null);
  const previousPathRef = useRef(pathname);
  const scrollRestorationRef = useRef<ReturnType<
    typeof createRouteScrollRestoration
  > | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refreshAfterBackRef = useRef(false);
  // Обзор, профиль и списки ставят meta сами — иначе shell перетрёт после их effect.
  const pageOwnsMeta =
    /^\/reviews\/[^/]+$/.test(pathname) ||
    pathname.startsWith("/profiles/") ||
    pathname.startsWith("/media-objects/") ||
    pathname === "/catalog" ||
    pathname.startsWith("/catalog/") ||
    pathname === "/lists" ||
    pathname === "/battles" ||
    (pathname.startsWith("/battles/") && pathname !== "/battles/new") ||
    pathname === "/my-lists" ||
    pathname.startsWith("/list-templates/") ||
    pathname.startsWith("/list-results/");
  usePageMeta(pageOwnsMeta ? null : metaForPath(pathname));
  const hideNav =
    pathname === "/create" ||
    pathname === "/ultimate" ||
    pathname.startsWith("/media-objects/") ||
    pathname.startsWith("/reviews/");
  const showBack = showBackButton(pathname);
  const withRail = showRightRail(pathname);
  // Монтируем колонку только там, где она видна: на телефоне и в Telegram — без лишних запросов.
  const railVisible = useMediaQuery(RAIL_QUERY) && withRail;

  useLayoutEffect(() => {
    const restoration = createRouteScrollRestoration();
    scrollRestorationRef.current = restoration;
    return () => {
      restoration.dispose();
      scrollRestorationRef.current = null;
    };
  }, []);

  // В каталоге ?page — другая страница: открываем её сверху. На остальных экранах
  // параметры меняют вкладку или фильтр, и прокрутка остаётся на месте.
  const scrollPath = pathname.startsWith("/catalog/") ? pathname + search : pathname;
  useLayoutEffect(() => {
    scrollRestorationRef.current?.navigate(locationKey, navigationType, scrollPath);
  }, [locationKey, navigationType, scrollPath]);

  useLayoutEffect(() => {
    const previousPath = previousPathRef.current;
    previousPathRef.current = pathname;
    const main = mainRef.current;
    if (
      previousPath === pathname ||
      !main?.animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const styles = getComputedStyle(main);
    const animation = main.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      {
        duration: parseFloat(styles.getPropertyValue("--motion-duration-normal")) || 240,
        easing: styles.getPropertyValue("--motion-ease").trim() || "ease-out",
      },
    );
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cancel = () => animation.cancel();
    motionPreference.addEventListener("change", cancel);
    return () => {
      animation.cancel();
      motionPreference.removeEventListener("change", cancel);
    };
  }, [pathname]);

  useEffect(() => {
    if (!refreshAfterBackRef.current) return;
    refreshAfterBackRef.current = false;
    // После перехода «назад» активные запросы целевой страницы перезапрашиваем сразу.
    void queryClient.invalidateQueries({ refetchType: "active" });
    if (pathname === "/profile" || pathname.startsWith("/profiles/")) {
      refreshSessionProfile();
    }
  }, [pathname, queryClient]);

  function handleBack() {
    refreshAfterBackRef.current = true;
    if (canNavigateBack()) {
      navigate(-1);
      return;
    }
    navigate(backFallback(pathname), { replace: true });
  }

  return (
    <div className={withRail ? "app-shell app-shell--rail" : "app-shell"}>
      <header className="app-shell__header">
        <div className="app-shell__header-row">
          <NavLink
            to="/"
            className="app-shell__brand"
            end
            onClick={(event) => {
              if (pathname !== "/") return;
              event.preventDefault();
              refreshHomeFeed(queryClient);
            }}
          >
            <BrandLogo className="app-shell__logo" />
          </NavLink>
        </div>
        {pathname === "/ultimate" ? null : <UltimateBar />}
      </header>
      <BottomNavigation hideOnMobile={hideNav} />
      <main
        ref={mainRef}
        className={hideNav ? "app-shell__main app-shell__main--solo" : "app-shell__main"}
      >
        {showBack ? (
          <div
            className={
              isSectionRoot(pathname)
                ? "app-shell__back-row app-shell__back-row--mobile"
                : "app-shell__back-row"
            }
          >
            <button
              type="button"
              className="app-shell__back"
              aria-label={tr("Назад", "Back")}
              onClick={handleBack}
            >
              <BackArrowIcon />
            </button>
          </div>
        ) : null}
        <Outlet />
      </main>
      {railVisible ? (
        <div className="app-shell__rail">
          <RightRail />
        </div>
      ) : null}
      <ContentPreferencesOnboarding />
    </div>
  );
}

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false">
      <path fill="currentColor" d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
    </svg>
  );
}
