import assert from "node:assert/strict";
import test from "node:test";
import { progressText, statusActionLabel } from "./labels.ts";
import {
  canSuggestCompletion,
  predictEntry,
  removalNeedsConfirmation,
  visibleTotal,
} from "./rules.ts";
import type { LibraryEntry } from "./types.ts";

const entry: LibraryEntry = {
  status: "in_progress",
  progress: 7,
  progressTotal: 12,
  progressUnit: "episodes",
  rating: null,
  reviewRating: null,
  reviewId: null,
  startedAt: null,
  completedAt: null,
  updatedAt: "2026-12-22T18:30:00Z",
};

test("прогресс запускает только новую или запланированную запись", () => {
  const status = (from: LibraryEntry["status"], progress: number | null) =>
    predictEntry({ ...entry, status: from }, { progress }).status;
  assert.equal(predictEntry(null, { progress: 1 }).status, "in_progress");
  assert.equal(status("planned", 1), "in_progress");
  assert.equal(status("planned", 0), "planned");
  assert.equal(status("planned", null), "planned");
  assert.equal(status("completed", 8), "completed");
  assert.equal(status("dropped", 8), "dropped");
  assert.equal(predictEntry(entry, { status: "planned", progress: 3 }).status, "planned");
});

test("пропущенное поле не меняется, null очищает", () => {
  assert.equal(predictEntry({ ...entry, rating: 8 }, { progress: 9 }).rating, 8);
  assert.equal(predictEntry({ ...entry, rating: 8 }, { rating: null }).rating, null);
});

test("устаревшее общее число скрывается", () => {
  assert.equal(visibleTotal(entry), 12);
  assert.equal(visibleTotal({ ...entry, progress: 13 }), null);
  assert.equal(progressText(entry), "Серия 7 из 12");
  assert.equal(progressText({ ...entry, progress: 13 }), "Серия 13");
  assert.equal(progressText({ ...entry, status: "completed" }), null);
  assert.equal(progressText({ ...entry, progress: 0 }), null);
});

test("завершение предлагается ровно на последней серии", () => {
  assert.equal(canSuggestCompletion({ ...entry, progress: 12 }), true);
  assert.equal(
    canSuggestCompletion({ ...entry, progress: 12, status: "completed" }),
    false,
  );
  assert.equal(canSuggestCompletion({ ...entry, progress: 13 }), false);
  assert.equal(canSuggestCompletion({ ...entry, progress: 0, progressTotal: 0 }), false);
});

test("подтверждение удаления: только если есть что терять", () => {
  assert.equal(removalNeedsConfirmation(entry), true);
  assert.equal(removalNeedsConfirmation({ ...entry, progress: null }), false);
  assert.equal(removalNeedsConfirmation({ ...entry, progress: 0, rating: 5 }), true);
});

test("подпись статуса зависит от типа", () => {
  assert.equal(statusActionLabel("completed", "book"), "Прочитал");
  assert.equal(statusActionLabel("completed", "game"), "Сыграл");
  assert.equal(statusActionLabel("in_progress", "manhwa"), "Читаю");
  assert.equal(statusActionLabel("planned", "dorama"), "Буду смотреть");
});
