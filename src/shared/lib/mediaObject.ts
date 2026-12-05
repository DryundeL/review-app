// Относительный импорт с `.ts`: файл тестируется `node --test` без алиасов.
import type { MediaType } from "../types/media.ts";

/** id уникален только внутри типа: произведение адресуется парой. */
export type MediaObjectRef = { type: MediaType; id: string };

/** Ключ для сравнения, дедупликации и `key` в списках. */
export function mediaObjectKey(ref: { type: string; id: string }): string {
  return `${ref.type}:${ref.id}`;
}

export function mediaObjectPath(ref: MediaObjectRef): string {
  return `/media-objects/${encodeURIComponent(ref.type)}/${encodeURIComponent(ref.id)}`;
}

/** Ссылка на редактор нового обзора по произведению. */
export function createReviewPath(ref: MediaObjectRef): string {
  const query = new URLSearchParams({ mediaObjectType: ref.type, mediaObjectId: ref.id });
  return `/create?${query}`;
}

/** Ссылка на редактор существующего обзора; пара избавляет от поиска по «Моим обзорам». */
export function editReviewPath(reviewId: string, ref: MediaObjectRef): string {
  const query = new URLSearchParams({ mediaObjectType: ref.type, mediaObjectId: ref.id });
  return `/reviews/${encodeURIComponent(reviewId)}/edit?${query}`;
}
