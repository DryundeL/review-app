import type { LibraryChange, LibraryEntry } from "./types.ts";

/** Общее число из каталога; скрыто, если пользователь уже ушёл дальше. */
export function visibleTotal(entry: LibraryEntry): number | null {
  const { progress, progressTotal } = entry;
  return progressTotal !== null && (progress ?? 0) <= progressTotal
    ? progressTotal
    : null;
}

/** Отмечена последняя известная серия, но сервер сам запись не завершает. */
export function canSuggestCompletion(entry: LibraryEntry): boolean {
  return (
    entry.status !== "completed" &&
    entry.progressTotal !== null &&
    entry.progressTotal > 0 &&
    entry.progress === entry.progressTotal
  );
}

/** Удаление безвозвратно стирает историю: с прогрессом или оценкой нужно подтверждение. */
export function removalNeedsConfirmation(entry: LibraryEntry): boolean {
  return (entry.progress ?? 0) > 0 || entry.rating !== null;
}

/**
 * Ожидаемый вид записи до ответа сервера. Повторяет серверное правило: прогресс больше нуля
 * без статуса переводит новую или запланированную запись в `in_progress`.
 * Даты и данные каталога придут с ответом.
 */
export function predictEntry(
  entry: LibraryEntry | null,
  change: LibraryChange,
): LibraryEntry {
  const base: LibraryEntry = entry ?? {
    status: "planned",
    progress: null,
    progressTotal: null,
    progressUnit: null,
    rating: null,
    reviewRating: null,
    reviewId: null,
    startedAt: null,
    completedAt: null,
    updatedAt: new Date().toISOString(),
  };
  const starts = base.status === "planned" && (change.progress ?? 0) > 0;
  return {
    ...base,
    ...change,
    status: change.status ?? (starts ? "in_progress" : base.status),
  };
}
