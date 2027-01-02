import { lazy, Suspense, type ComponentType } from "react";
import { AuthGate } from "@/features/auth";
import { UltimateBadgeProvider } from "@/features/promote-ultimate";
import { Link, Route, Routes } from "react-router-dom";
import { BattlePage } from "@/pages/BattlePage";
import { BattlesPage } from "@/pages/BattlesPage";
import { CatalogPage, CatalogSectionPage } from "@/pages/CatalogPage";
import { FeedPage } from "@/pages/FeedPage";
import { ListResultPage } from "@/pages/ListResultPage";
import { ListsPage } from "@/pages/ListsPage";
import { ListTemplatePage } from "@/pages/ListTemplatePage";
import { MediaObjectPage } from "@/pages/MediaObjectPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { ReviewPage } from "@/pages/ReviewPage";
import { SearchPage } from "@/pages/SearchPage";
import { UltimatePage } from "@/pages/UltimatePage";
import { tr } from "@/shared/i18n";
import { AppShell } from "@/widgets/AppShell";
import { AccountLocaleSync } from "./AccountLocaleSync";
import { AccountThemeSync } from "./AccountThemeSync";

// Страницы из isClientOnlyPath: SSR их не рендерит, поэтому они грузятся
// отдельными чанками и не попадают в стартовый бандл публичных страниц.
// Публичные страницы остаются статическими: иначе гидратация ждала бы чанк.
const CreateReviewPage = lazyPage(() =>
  import("@/pages/CreateReviewPage").then((m) => m.CreateReviewPage),
);
const CreateBattlePage = lazyPage(() =>
  import("@/pages/CreateBattlePage").then((m) => m.CreateBattlePage),
);
const NotificationsPage = lazyPage(() =>
  import("@/pages/NotificationsPage").then((m) => m.NotificationsPage),
);
const AchievementsPage = lazyPage(() =>
  import("@/pages/AchievementsPage").then((m) => m.AchievementsPage),
);
const ShopPage = lazyPage(() => import("@/pages/ShopPage").then((m) => m.ShopPage));
const SettingsPage = lazyPage(() =>
  import("@/pages/SettingsPage").then((m) => m.SettingsPage),
);

const MyListsPage = lazyPage(() =>
  import("@/pages/MyListsPage").then((m) => m.MyListsPage),
);
const ListResultEditorPage = lazyPage(() =>
  import("@/pages/ListResultEditorPage").then((m) => m.ListResultEditorPage),
);
const ListTemplateEditorPage = lazyPage(() =>
  import("@/pages/ListTemplateEditorPage").then((m) => m.ListTemplateEditorPage),
);

function lazyPage(load: () => Promise<ComponentType>) {
  const Page = lazy(() => load().then((component) => ({ default: component })));
  return function LazyPage() {
    return (
      <Suspense
        fallback={
          <section className="screen" aria-busy="true">
            <p className="muted">{tr("Загрузка…", "Loading…")}</p>
          </section>
        }
      >
        <Page />
      </Suspense>
    );
  };
}

export function AppRoutes() {
  return (
    <AuthGate>
      <AccountLocaleSync />
      <AccountThemeSync />
      <Routes>
        <Route
          element={
            <UltimateBadgeProvider>
              <AppShell />
            </UltimateBadgeProvider>
          }
        >
          <Route index element={<FeedPage />} />
          <Route path="media-objects/:mediaType/:mediaId" element={<MediaObjectPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="catalog" element={<CatalogPage />} />
          <Route path="catalog/:mediaType" element={<CatalogSectionPage />} />
          <Route path="catalog/:mediaType/:genre" element={<CatalogSectionPage />} />
          <Route path="battles" element={<BattlesPage />} />
          <Route path="battles/new" element={<CreateBattlePage />} />
          <Route path="battles/:battleId" element={<BattlePage />} />
          <Route path="lists" element={<ListsPage />} />
          <Route path="list-templates/:templateId" element={<ListTemplatePage />} />
          <Route
            path="list-templates/:templateId/edit"
            element={<ListTemplateEditorPage />}
          />
          <Route path="list-results/:resultId" element={<ListResultPage />} />
          <Route path="list-results/:resultId/edit" element={<ListResultEditorPage />} />
          <Route path="my-lists" element={<MyListsPage />} />
          <Route path="create" element={<CreateReviewPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="profiles/:userId" element={<ProfilePage />} />
          <Route path="achievements" element={<AchievementsPage />} />
          <Route path="shop" element={<ShopPage />} />
          <Route path="ultimate" element={<UltimatePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="reviews/:reviewId/edit" element={<CreateReviewPage />} />
          <Route path="reviews/:reviewId" element={<ReviewPage />} />
          <Route
            path="*"
            element={
              <section className="screen">
                <h1>{tr("Страница не найдена", "Page not found")}</h1>
                <Link to="/">{tr("На главную", "Go to home")}</Link>
              </section>
            }
          />
        </Route>
      </Routes>
    </AuthGate>
  );
}
