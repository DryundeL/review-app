import { z } from "zod";
import { ApiError, unexpectedResponseError } from "../../../shared/api/errors.ts";
import { displayImageUrl } from "../../../shared/lib/imageUrl.ts";
import { storageImageUrl } from "../../../shared/lib/storageImageUrl.ts";
import { tr } from "../../../shared/i18n/index.ts";

const commentSchema = z.object({
  id: z.string().uuid(),
  // У комментария обзора — reviewId, у комментария топа — resultId.
  reviewId: z.string().uuid().optional(),
  resultId: z.string().uuid().optional(),
  parentId: z.string().uuid().nullable(),
  author: z.object({
    id: z.string().uuid(),
    username: z.string(),
    photoUrl: z.string().nullish().transform(displayImageUrl),
    avatarFrame: z.string().nullish().transform(storageImageUrl),
    nameplate: z.string().nullish().transform(storageImageUrl),
    badge: z.string().nullish().transform(storageImageUrl),
  }),
  body: z.string(),
  createdAt: z.string().datetime({ offset: true }),
  // null — комментарий не редактировали. Старые ответы API поле не присылают.
  editedAt: z
    .string()
    .datetime({ offset: true })
    .nullish()
    .transform((value) => value ?? null),
  hasReplies: z.boolean(),
});
const pageSchema = z.object({
  items: z.array(commentSchema).max(50),
  // Комментарии обзоров отдают null, топов — опускают поле на последней странице.
  nextCursor: z
    .string()
    .min(1)
    .nullish()
    .transform((value) => value ?? null),
});
export type RemoteComment = z.infer<typeof commentSchema>;
export type CommentPage = z.infer<typeof pageSchema>;

function parse<T>(schema: z.ZodType<T>, text: string): T {
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    throw unexpectedResponseError();
  }
}
export const parseCommentText = (text: string) => parse(commentSchema, text);
export const parseCommentsText = (text: string) => parse(pageSchema, text);

export function normalizeCommentBody(body: string): string {
  const trimmed = body.trim();
  if (!trimmed || Array.from(trimmed).length > 2000) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      tr(
        "Комментарий должен содержать от 1 до 2000 символов.",
        "A comment must be 1 to 2000 characters long.",
      ),
    );
  }
  return trimmed;
}

/** Заменяет комментарий по id; порядок и остальные элементы не меняются. */
export function replaceComment(
  items: RemoteComment[],
  comment: RemoteComment,
): RemoteComment[] {
  return items.map((item) => (item.id === comment.id ? comment : item));
}

export function mergeComments(pages: RemoteComment[][]): RemoteComment[] {
  return Array.from(new Map(pages.flat().map((item) => [item.id, item])).values());
}
