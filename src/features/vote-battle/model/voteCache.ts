import type { InfiniteData } from "@tanstack/react-query";
import type { Battle, BattlePage } from "../../../entities/battle/model/types.ts";
import type { FeedPage } from "../../../entities/review/model/remote.ts";

/**
 * Обновляют битву в загруженных страницах. undefined — битвы там нет: setQueriesData
 * тогда не трогает запрос и не снимает с него пометку «устарел».
 */

export function replaceInBattlePages(
  data: InfiniteData<BattlePage> | undefined,
  battle: Battle,
): InfiniteData<BattlePage> | undefined {
  if (!data?.pages.some((page) => page.items.some((item) => item.id === battle.id)))
    return undefined;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => (item.id === battle.id ? battle : item)),
    })),
  };
}

export function replaceInFeed(
  data: InfiniteData<FeedPage> | undefined,
  battle: Battle,
): InfiniteData<FeedPage> | undefined {
  const has = data?.pages.some((page) =>
    page.items.some((item) => item.kind === "battle" && item.battle.id === battle.id),
  );
  if (!data || !has) return undefined;
  const { votesCount, viewerOptionId, options, endsAt, ended } = battle;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) =>
        item.kind === "battle" && item.battle.id === battle.id
          ? // Автор ленты богаче (подложка, рамка, подписка) — его не заменяем.
            {
              ...item,
              battle: {
                ...item.battle,
                votesCount,
                viewerOptionId,
                options,
                endsAt,
                ended,
              },
            }
          : item,
      ),
    })),
  };
}
