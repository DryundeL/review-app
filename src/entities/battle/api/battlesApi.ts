import { apiClient, ApiError } from "@/shared/api";
import { tr } from "@/shared/i18n";
import type { Battle, BattleInput, BattlePage } from "../model/types";
import { parseBattlePageText, parseBattleText } from "./parseBattles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 20;

function assertUuid(value: string): string {
  if (!UUID.test(value)) {
    throw new ApiError(404, "NOT_FOUND", tr("Не найдено.", "Not found."));
  }
  return value;
}

function battlePath(id: string): string {
  return `/v1/battles/${assertUuid(id)}`;
}

function fetchPage(
  path: string,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<BattlePage> {
  return apiClient(path, {
    query: { limit: PAGE_SIZE, cursor },
    signal,
    parse: parseBattlePageText,
  });
}

export function fetchBattles(cursor?: string, signal?: AbortSignal): Promise<BattlePage> {
  return fetchPage("/v1/battles", cursor, signal);
}

export function fetchProfileBattles(
  userId: string,
  cursor?: string,
  signal?: AbortSignal,
): Promise<BattlePage> {
  return fetchPage(`/v1/profiles/${assertUuid(userId)}/battles`, cursor, signal);
}

export function fetchBattle(id: string, signal?: AbortSignal): Promise<Battle> {
  return apiClient(battlePath(id), { signal, parse: parseBattleText });
}

export function createBattle(input: BattleInput): Promise<Battle> {
  return apiClient("/v1/battles", {
    method: "POST",
    body: input,
    // 429 здесь чаще всего суточный лимит: повтор через секунды не поможет.
    retryRateLimited: false,
    parse: parseBattleText,
  });
}

/** Ставит или переносит голос; снять его нельзя. Ответ — битва уже с результатами. */
export function voteBattle(id: string, optionId: string): Promise<Battle> {
  return apiClient(`${battlePath(id)}/vote`, {
    method: "PUT",
    body: { optionId },
    parse: parseBattleText,
  });
}

export function deleteBattle(id: string): Promise<void> {
  return apiClient(battlePath(id), { method: "DELETE" });
}

export function reportBattle(id: string, reasonCode: string): Promise<void> {
  return apiClient(`${battlePath(id)}/reports`, {
    method: "POST",
    body: { reasonCode },
    parse: () => undefined,
  });
}
