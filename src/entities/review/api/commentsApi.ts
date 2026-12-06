import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api";
import {
  normalizeCommentBody,
  parseCommentText,
  parseCommentsText,
} from "./parseComments";
import { tr } from "@/shared/i18n";

function assertId(id: string): string {
  if (!z.string().uuid().safeParse(id).success) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      tr(
        "Некорректный идентификатор комментария или обзора.",
        "Invalid comment or review ID.",
      ),
    );
  }
  return id;
}
/** Чьё обсуждение: обзора или результата топа. Контракт комментариев у них общий. */
export type CommentTarget = "reviews" | "list-results";

export function listComments(
  reviewId: string,
  parentId: string | null,
  cursor?: string,
  signal?: AbortSignal,
  target: CommentTarget = "reviews",
) {
  return apiClient(`/v1/${target}/${assertId(reviewId)}/comments`, {
    query: {
      limit: 20,
      parentId: parentId === null ? undefined : assertId(parentId),
      cursor,
    },
    signal,
    parse: parseCommentsText,
  });
}
export function createComment(
  reviewId: string,
  body: string,
  parentId: string | null,
  target: CommentTarget = "reviews",
) {
  return apiClient(`/v1/${target}/${assertId(reviewId)}/comments`, {
    method: "POST",
    body: {
      body: normalizeCommentBody(body),
      parentId: parentId === null ? null : assertId(parentId),
    },
    parse: parseCommentText,
  });
}

/** Правит текст своего комментария. Меняется только body. */
export function updateComment(
  reviewId: string,
  commentId: string,
  body: string,
  target: CommentTarget = "reviews",
) {
  return apiClient(
    `/v1/${target}/${assertId(reviewId)}/comments/${assertId(commentId)}`,
    {
      method: "PATCH",
      body: { body: normalizeCommentBody(body) },
      parse: parseCommentText,
    },
  );
}
