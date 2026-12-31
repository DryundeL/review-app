import { tr } from "../i18n/index.ts";
const API_ERROR_CODE_PATTERN = /^[A-Z0-9_]{1,40}$/;
const SENSITIVE_MESSAGE =
  /bearer\s+\S|tma\s+\S|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|[0-9a-f]{32}|token=|login_|initdata/i;

export type ApiErrorDetails = {
  field?: string;
  reason?: string;
  index?: number;
  /** The obscene word as the author wrote it: untrusted text, never HTML. */
  word?: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  readonly details?: ApiErrorDetails;

  constructor(status: number, code: string, message: string, details?: ApiErrorDetails) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function readErrorCode(value: unknown): string {
  if (typeof value !== "string" || !API_ERROR_CODE_PATTERN.test(value)) {
    return "UNKNOWN";
  }
  return value;
}

export function toPublicMessage(
  status: number,
  code: string,
  serverMessage: unknown,
): string {
  if (status === 429 || code === "RATE_LIMITED") {
    return tr(
      "Слишком много запросов. Подождите немного и повторите.",
      "Too many requests. Please wait a moment and try again.",
    );
  }

  if (isSafePublicMessage(serverMessage)) {
    return serverMessage.trim();
  }

  if (status === 0 || status >= 500) {
    return tr(
      "Не удалось связаться с сервером. Попробуйте ещё раз.",
      "Could not reach the server. Please try again.",
    );
  }

  return tr(
    "Не удалось выполнить запрос. Попробуйте ещё раз.",
    "The request failed. Please try again.",
  );
}

export function isSafePublicMessage(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const message = value.trim();
  if (message.length === 0 || message.length > 200) return false;
  if (/[\r\n]/.test(message)) return false;
  return !SENSITIVE_MESSAGE.test(message);
}

/** What to fix when the server refused a text for an obscene word; null for other errors. */
export function profanityMessage(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.details?.reason !== "profanity") return null;
  const { word } = error.details;
  return word
    ? tr(`Уберите мат: «${word}»`, `Please remove the obscene word: “${word}”`)
    : tr("Уберите мат из текста.", "Please remove the obscene language.");
}

export function unexpectedResponseError(): ApiError {
  return new ApiError(
    0,
    "UNKNOWN",
    tr("Сервер вернул неожиданный ответ.", "The server returned an unexpected response."),
  );
}
