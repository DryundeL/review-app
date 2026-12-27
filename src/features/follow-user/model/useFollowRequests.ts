import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listFollowRequests, resolveFollowRequest } from "@/entities/user";
import { refreshSessionProfile } from "@/features/auth";
import { ApiError } from "@/shared/api";

/** Входящие заявки. Один кэш на профиль и уведомления. */
export function useFollowRequests({ enabled = true }: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: ["follow-requests"],
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => listFollowRequests(pageParam, signal),
    getNextPageParam: (page, pages) => {
      const offset = pages.reduce((sum, item) => sum + item.items.length, 0);
      return page.items.length === 20 && offset <= 10000 ? offset : undefined;
    },
  });
}

/** gone — заявку уже отменили или обработали. */
export type FollowRequestOutcome = "accepted" | "declined" | "gone";

export function useResolveFollowRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      accept,
    }: {
      userId: string;
      accept: boolean;
    }): Promise<FollowRequestOutcome> => {
      try {
        await resolveFollowRequest(userId, accept);
        return accept ? "accepted" : "declined";
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return "gone";
        throw error;
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["follow-requests"] });
      await queryClient.invalidateQueries({ queryKey: ["profile-connections"] });
      refreshSessionProfile();
    },
  });
}
