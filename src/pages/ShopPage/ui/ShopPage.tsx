import { useRef } from "react";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  equipCosmetics,
  fetchGamificationMe,
  fetchShopCatalog,
  purchaseShopItem,
  type EquippedCosmetics,
  type ShopItem,
  type ShopItemKind,
} from "@/entities/gamification";
import { fetchUltimate, GemIcon, ULTIMATE_QUERY_KEY } from "@/entities/ultimate";
import { refreshSessionProfile } from "@/features/auth";
import { UltimateShopBanner } from "@/features/promote-ultimate";
import { ApiError } from "@/shared/api";
import { AppImage, Button } from "@/shared/ui";
import "./ShopPage.css";
import { tr } from "@/shared/i18n";

function kindLabel(kind: ShopItemKind): string {
  switch (kind) {
    case "avatar_frame":
      return tr("Рамки", "Frames");
    case "background":
      return tr("Фоны", "Backgrounds");
    case "backdrop":
      return tr("Подложки", "Backdrops");
    case "nameplate":
      return tr("Плашки", "Nameplates");
    case "badge":
      return tr("Значки", "Badges");
  }
}

const KIND_ORDER: ShopItemKind[] = [
  "avatar_frame",
  "background",
  "backdrop",
  "nameplate",
  "badge",
];

export function ShopPage() {
  const queryClient = useQueryClient();

  const catalogQuery = useQuery({
    queryKey: ["shop-catalog"],
    queryFn: ({ signal }) => fetchShopCatalog(signal),
  });

  const meQuery = useQuery({
    queryKey: ["gamification-me"],
    queryFn: ({ signal }) => fetchGamificationMe(signal),
  });

  const ultimateQuery = useQuery({
    queryKey: ULTIMATE_QUERY_KEY,
    queryFn: ({ signal }) => fetchUltimate(signal),
  });

  const purchaseMutation = useMutation({
    mutationFn: (itemId: string) => purchaseShopItem(itemId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["gamification-me"] });
    },
  });

  const equipMutation = useMutation({
    mutationFn: (item: ShopItem) =>
      equipCosmetics({
        [equipKey(item.kind)]: item.code,
      }),
    onError: (_error, item) => {
      // The subscription has probably ended while the shop was open.
      if (item.ultimateOnly)
        void queryClient.invalidateQueries({ queryKey: ULTIMATE_QUERY_KEY });
    },
    onSuccess: async (equipped) => {
      queryClient.setQueryData(["gamification-me"], (prev: unknown) => {
        if (!prev || typeof prev !== "object") return prev;
        return { ...prev, equipped };
      });
      refreshSessionProfile();
    },
  });

  const unequipMutation = useMutation({
    mutationFn: (kind: ShopItemKind) =>
      equipCosmetics({
        [equipKey(kind)]: null,
      }),
    onSuccess: async (equipped) => {
      queryClient.setQueryData(["gamification-me"], (prev: unknown) => {
        if (!prev || typeof prev !== "object") return prev;
        return { ...prev, equipped };
      });
      refreshSessionProfile();
    },
  });

  const contentRef = useRef<HTMLElement>(null);
  useContentReveal(contentRef, Boolean(catalogQuery.data && meQuery.data));

  if (catalogQuery.isLoading || meQuery.isLoading) {
    return (
      <section ref={contentRef} className="shop-page screen" aria-busy="true">
        <h1>{tr("Магазин", "Shop")}</h1>
        <p className="shop-page__muted">{tr("Загрузка…", "Loading…")}</p>
      </section>
    );
  }

  if (catalogQuery.isError || meQuery.isError || !catalogQuery.data || !meQuery.data) {
    return (
      <section ref={contentRef} className="shop-page screen" role="alert">
        <h1>{tr("Магазин", "Shop")}</h1>
        <p>{messageFromError(catalogQuery.error ?? meQuery.error)}</p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void catalogQuery.refetch();
            void meQuery.refetch();
          }}
        >
          {tr("Повторить", "Retry")}
        </Button>
      </section>
    );
  }

  const me = meQuery.data;
  const owned = new Set(me.ownedCodes);
  const busy =
    purchaseMutation.isPending || equipMutation.isPending || unequipMutation.isPending;
  const actionError =
    purchaseMutation.error ?? equipMutation.error ?? unequipMutation.error;

  return (
    <section ref={contentRef} className="shop-page screen">
      <header className="shop-page__head">
        <h1>{tr("Магазин", "Shop")}</h1>
        <p className="shop-page__balance" aria-live="polite">
          {tr("Баланс", "Balance")}: <strong>{me.pointsBalance}</strong>
        </p>
        <details className="shop-page__help">
          <summary className="shop-page__help-trigger">
            <span className="shop-page__help-icon" aria-hidden="true">
              ?
            </span>
            {tr("Как заработать очки", "How to earn points")}
          </summary>
          <p className="shop-page__help-text">
            {tr(
              "Публикуйте обзоры, получайте лайки и новых подписчиков, открывайте достижения. Очки за обзоры начисляются не больше чем за три обзора в сутки. Откройте все достижения — и получите набор, который нельзя купить.",
              "Publish reviews, get likes and new followers, and unlock achievements. Up to three reviews a day earn points. Unlock every achievement to get a set that cannot be bought.",
            )}
          </p>
        </details>
      </header>

      <UltimateShopBanner
        count={catalogQuery.data.items.filter((item) => item.ultimateOnly).length}
      />

      {actionError ? (
        <p className="shop-page__error" role="alert">
          {messageFromError(actionError, equipMutation.variables?.ultimateOnly)}
        </p>
      ) : null}

      {KIND_ORDER.map((kind) => {
        const items = catalogQuery.data.items.filter((item) => item.kind === kind);
        if (items.length === 0) return null;
        return (
          <section
            key={kind}
            className="shop-page__section"
            aria-labelledby={`shop-${kind}`}
          >
            <h2 id={`shop-${kind}`} className="shop-page__section-title">
              {kindLabel(kind)}
            </h2>
            <ul className="shop-page__grid">
              {items.map((item) => {
                const preview = item.url;
                const isEquipped = Boolean(
                  item.url && me.equipped[equipKey(kind)] === item.url,
                );
                // An equipped Ultimate item can be taken off without a subscription too.
                const isOwned = item.ultimateOnly
                  ? ultimateQuery.data?.active || isEquipped
                  : owned.has(item.code);
                return (
                  <li
                    key={item.id}
                    className="shop-page__card"
                    data-reveal-id={`shop:${item.id}`}
                    data-equipped={isEquipped}
                  >
                    <div
                      className={`shop-page__preview shop-page__preview--${kind}`}
                      aria-hidden
                    >
                      {preview ? (
                        <AppImage
                          src={preview}
                          alt=""
                          objectFit={
                            kind === "background" || kind === "backdrop"
                              ? "cover"
                              : "contain"
                          }
                        />
                      ) : null}
                    </div>
                    <div className="shop-page__meta">
                      <span className="shop-page__title">{item.title}</span>
                      <span className="shop-page__price">
                        {item.rewardOnly ? (
                          tr("За все достижения", "For all achievements")
                        ) : item.ultimateOnly ? (
                          <>
                            <GemIcon size={14} />
                            {tr("По подписке", "Subscription")}
                          </>
                        ) : (
                          `${item.price} ${tr("очк.", "pts")}`
                        )}
                      </span>
                    </div>
                    <div className="shop-page__actions">
                      {!isOwned && item.rewardOnly ? null : !isOwned &&
                        item.ultimateOnly ? (
                        <Button asChild className="shop-page__btn" variant="secondary">
                          <Link to="/ultimate">{tr("Подробнее", "Learn more")}</Link>
                        </Button>
                      ) : !isOwned ? (
                        <Button
                          type="button"
                          className="shop-page__btn"
                          aria-busy={
                            purchaseMutation.isPending &&
                            purchaseMutation.variables === item.id
                          }
                          disabled={busy || me.pointsBalance < item.price}
                          onClick={() => purchaseMutation.mutate(item.id)}
                        >
                          {tr("Купить", "Buy")}
                        </Button>
                      ) : isEquipped ? (
                        <Button
                          type="button"
                          className="shop-page__btn"
                          variant="secondary"
                          disabled={busy}
                          aria-busy={
                            unequipMutation.isPending &&
                            unequipMutation.variables === kind
                          }
                          onClick={() => unequipMutation.mutate(kind)}
                        >
                          {tr("Снять", "Unequip")}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          className="shop-page__btn"
                          variant="secondary"
                          disabled={busy}
                          aria-busy={
                            equipMutation.isPending &&
                            equipMutation.variables?.id === item.id
                          }
                          onClick={() => equipMutation.mutate(item)}
                        >
                          {tr("Надеть", "Equip")}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {catalogQuery.data.items.length === 0 ? (
        <p className="shop-page__muted" role="status">
          {tr("Каталог пока пуст.", "The catalog is empty for now.")}
        </p>
      ) : null}
    </section>
  );
}

function equipKey(kind: ShopItemKind): keyof EquippedCosmetics {
  return kind === "avatar_frame" ? "avatarFrame" : kind;
}

function messageFromError(error: unknown, ultimateOnly = false): string {
  if (error instanceof ApiError) {
    if (error.code === "INSUFFICIENT_POINTS")
      return tr("Недостаточно очков.", "Not enough points.");
    if (error.code === "CONFLICT") return tr("Уже куплено.", "Already purchased.");
    if (error.code === "NOT_OWNED")
      return ultimateOnly
        ? tr("Для этого нужна подписка Ultimate.", "This needs an Ultimate subscription.")
        : tr("Сначала купите предмет.", "Buy the item first.");
    return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return tr("Не удалось выполнить запрос.", "The request failed.");
}
