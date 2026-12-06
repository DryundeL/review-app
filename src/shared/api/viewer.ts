import { isVisitorId } from "../lib/visitorId.ts";

/**
 * Опции запроса просмотра. Гость идёт без токена и с `X-Visitor-Id`,
 * вошедший пользователь — как обычно, с `Authorization`.
 */
export function viewerRequestOptions(
  visitorId: string | undefined,
): { auth?: false; headers?: Record<string, string> } {
  if (visitorId === undefined) return {};
  if (!isVisitorId(visitorId)) throw new TypeError("Invalid visitor id");
  return { auth: false, headers: { "X-Visitor-Id": visitorId } };
}
