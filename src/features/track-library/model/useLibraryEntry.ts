import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import {
  deleteLibraryEntry,
  fetchLibraryEntry,
  updateLibraryEntry,
  type LibraryChange,
} from "@/entities/library";
import { currentAccountId } from "@/features/auth";
import type { MediaObjectRef } from "@/shared/lib/mediaObject";
import { applyOperations, createEntryQueue } from "./entryQueue";

export function libraryEntryQueryKey(media: MediaObjectRef) {
  return ["library-entry", media.type, media.id] as const;
}

/** Запись текущего пользователя и её правки. Компонент обязан иметь key из аккаунта и произведения. */
export function useLibraryEntry(media: MediaObjectRef, accountId: string) {
  const queryClient = useQueryClient();
  const queryKey = libraryEntryQueryKey(media);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchLibraryEntry(media, signal),
  });

  const [queue] = useState(() => {
    // Неотправленные правки нельзя выполнить или показать под другим аккаунтом.
    const sameAccount = () => (currentAccountId() ?? accountId) === accountId;

    return createEntryQueue(async (operation) => {
      if (!sameAccount()) return;
      try {
        const saved =
          operation.kind === "remove"
            ? await deleteLibraryEntry(media).then(() => null)
            : await updateLibraryEntry(media, operation.change);
        if (!sameAccount()) return;
        // Чтение, начатое до правки, не должно затереть её старым ответом.
        await queryClient.cancelQueries({ queryKey, exact: true });
        queryClient.setQueryData(queryKey, saved);
      } catch (error) {
        // Правка могла дойти до сервера, а запись — исчезнуть: перечитываем.
        void queryClient.invalidateQueries({ queryKey, exact: true });
        throw error;
      } finally {
        void queryClient.invalidateQueries({ queryKey: ["profile-library"] });
      }
    });
  });
  const { operations, error } = useSyncExternalStore(
    queue.subscribe,
    queue.getState,
    queue.getState,
  );

  return {
    query,
    /** `undefined` — ещё не загружена, `null` — произведения нет в библиотеке. */
    entry: query.data === undefined ? undefined : applyOperations(query.data, operations),
    saveError: error,
    change: (change: LibraryChange) => queue.push({ kind: "change", change }),
    remove: () => queue.push({ kind: "remove" }),
  };
}
