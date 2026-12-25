import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { fetchBattles, fetchProfileBattles, reportBattle } from "@/entities/battle";
import { useAuthSession } from "@/features/auth";
import { ReportListControl } from "@/features/report-list";
import { ApiError } from "@/shared/api";
import { tr } from "@/shared/i18n";
import { Button } from "@/shared/ui";
import { BattleAuthorLink, BattleCard } from "@/widgets/BattleCard";
import "./BattlesFeed.css";

type BattlesFeedProps = {
  /** Битвы одного автора; без него — общий раздел. */
  userId?: string;
  emptyState: ReactNode;
};

export function BattlesFeed({ userId, emptyState }: BattlesFeedProps) {
  const { profile } = useAuthSession();
  const query = useInfiniteQuery({
    queryKey: ["battles", userId ?? "all"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      userId
        ? fetchProfileBattles(userId, pageParam, signal)
        : fetchBattles(pageParam, signal),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const closedProfile =
    Boolean(userId) && query.error instanceof ApiError && query.error.status === 404;

  return (
    <div className="battles-feed">
      {query.isLoading ? (
        <p className="battles-feed__status" role="status" aria-busy="true">
          {tr("Загрузка…", "Loading…")}
        </p>
      ) : null}

      {query.isError && !query.data ? (
        closedProfile ? (
          <p className="battles-feed__status" role="status">
            {tr(
              "Битвы недоступны: профиль закрыт",
              "Battles are unavailable: the profile is private",
            )}
          </p>
        ) : (
          <div className="battles-feed__status" role="alert">
            <p>{tr("Не удалось загрузить битвы.", "Could not load battles.")}</p>
            <Button variant="secondary" onClick={() => void query.refetch()}>
              {tr("Повторить", "Retry")}
            </Button>
          </div>
        )
      ) : null}

      {query.isSuccess && items.length === 0 ? (
        <div className="battles-feed__status" role="status">
          {emptyState}
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="battles-feed__list">
          {items.map((battle) => {
            const hidden = battle.moderation === "hidden";
            const canReport = profile !== null && profile.id !== battle.author.id;
            return (
              <li key={battle.id} className="battles-feed__item">
                {userId ? null : <BattleAuthorLink author={battle.author} />}
                {hidden ? (
                  <p className="battle-hidden">
                    {tr("Скрыто модератором", "Hidden by a moderator")}
                  </p>
                ) : null}
                <BattleCard
                  battle={battle}
                  closed={hidden}
                  action={
                    canReport ? (
                      <ReportListControl
                        submit={(reason) => reportBattle(battle.id, reason)}
                      />
                    ) : null
                  }
                />
              </li>
            );
          })}
        </ul>
      ) : null}

      {query.isFetchNextPageError ? (
        <p className="battles-feed__status" role="alert">
          {tr("Не удалось загрузить продолжение.", "Could not load more.")}
        </p>
      ) : null}
      {query.hasNextPage ? (
        <Button
          variant="secondary"
          className="battles-feed__more"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage
            ? tr("Загрузка…", "Loading…")
            : tr("Показать ещё", "Show more")}
        </Button>
      ) : null}
    </div>
  );
}
