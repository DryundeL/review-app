import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchCompletion,
  markCompleted,
  unmarkCompleted,
  type CompletionState,
} from "@/entities/completion";
import type { MediaObjectRef } from "@/shared/lib/mediaObject";

export function completionQueryKey(media: MediaObjectRef) {
  return ["media-completion", media.type, media.id] as const;
}

/** Состояние отметки и переключатель; запрос идёт только для вошедшего пользователя. */
export function useCompletion(media: MediaObjectRef, enabled: boolean) {
  const queryClient = useQueryClient();
  const queryKey = completionQueryKey(media);

  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchCompletion(media.type, media.id, signal),
    enabled,
  });

  const mutation = useMutation({
    mutationFn: async (next: boolean): Promise<CompletionState> => {
      if (next) return markCompleted(media.type, media.id);
      await unmarkCompleted(media.type, media.id);
      return { completed: false };
    },
    onSuccess: (state) => {
      queryClient.setQueryData(queryKey, state);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["profile-completions"] });
    },
  });

  return { query, mutation };
}
