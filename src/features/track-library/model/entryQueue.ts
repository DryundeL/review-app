import type {
  LibraryChange,
  LibraryEntry,
} from "../../../entities/library/model/types.ts";
import { predictEntry } from "../../../entities/library/model/rules.ts";

export type EntryOperation =
  { kind: "change"; change: LibraryChange } | { kind: "remove" };

export type EntryQueueState = {
  /** Первая операция уже отправлена, остальные ждут. */
  operations: readonly EntryOperation[];
  error: unknown;
};

/**
 * Очередь правок одной записи: в полёте не больше одного запроса, а нажатия за это время
 * сливаются в следующий. При ошибке очередь сбрасывается, и на экране снова то, что
 * подтвердил сервер.
 */
export function createEntryQueue(send: (operation: EntryOperation) => Promise<void>) {
  let state: EntryQueueState = { operations: [], error: null };
  const listeners = new Set<() => void>();

  function update(next: EntryQueueState) {
    state = next;
    for (const listener of listeners) listener();
  }

  async function run() {
    while (state.operations.length > 0) {
      try {
        await send(state.operations[0]!);
      } catch (error) {
        update({ operations: [], error });
        return;
      }
      update({ ...state, operations: state.operations.slice(1) });
    }
  }

  function append(operation: EntryOperation): EntryOperation[] {
    const [inFlight, ...waiting] = state.operations;
    if (!inFlight) return [operation];
    // Удаление отменяет всё, что ещё не отправлено.
    if (operation.kind === "remove") return [inFlight, operation];
    const last = waiting.at(-1);
    if (last?.kind !== "change") return [inFlight, ...waiting, operation];
    const change = { ...last.change, ...operation.change };
    return [inFlight, ...waiting.slice(0, -1), { kind: "change", change }];
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    push(operation: EntryOperation) {
      const idle = state.operations.length === 0;
      update({ operations: append(operation), error: null });
      if (idle) void run();
    },
  };
}

/** Запись с учётом ещё не подтверждённых правок. */
export function applyOperations(
  entry: LibraryEntry | null,
  operations: readonly EntryOperation[],
): LibraryEntry | null {
  return operations.reduce<LibraryEntry | null>(
    (current, operation) =>
      operation.kind === "remove" ? null : predictEntry(current, operation.change),
    entry,
  );
}
