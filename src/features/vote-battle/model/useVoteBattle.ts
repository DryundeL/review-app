import { useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { fetchBattle, voteBattle, type BattlePage } from "@/entities/battle";
import type { FeedPage } from "@/entities/review";
import { ApiError } from "@/shared/api";
import { replaceInBattlePages, replaceInFeed } from "./voteCache";

/** Голос в битве. Результаты приходят в ответе: до него проценты неизвестны. */
export function useVoteBattle(battleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (optionId: string) => {
      try {
        return await voteBattle(battleId, optionId);
      } catch (error) {
        if (!(error instanceof ApiError && error.code === "BATTLE_ENDED")) throw error;
        // The page was open past the end: show the result in place of an error.
        return fetchBattle(battleId).catch(() => {
          throw error;
        });
      }
    },
    // Чтение, начатое до голоса, не должно затереть ответ с результатами.
    onMutate: () => queryClient.cancelQueries({ queryKey: ["battle", battleId] }),
    onSuccess: (battle) => {
      queryClient.setQueryData(["battle", battle.id], battle);
      queryClient.setQueriesData<InfiniteData<FeedPage>>({ queryKey: ["feed"] }, (data) =>
        replaceInFeed(data, battle),
      );
      queryClient.setQueriesData<InfiniteData<BattlePage>>(
        { queryKey: ["battles"] },
        (data) => replaceInBattlePages(data, battle),
      );
    },
    onError: (error) => {
      if (!(error instanceof ApiError && error.status === 404)) return;
      // Карточка сама покажет «недоступна»; списки перезагрузятся при следующем открытии.
      for (const queryKey of [["feed"], ["battles"]])
        void queryClient.invalidateQueries({ queryKey, refetchType: "none" });
    },
  });
}
