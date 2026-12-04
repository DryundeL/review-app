import { z } from "zod";
import { parseTokenPayload } from "../../../shared/api/authPayload.ts";
import { apiClient } from "../../../shared/api/client.ts";
import { ApiError, unexpectedResponseError } from "../../../shared/api/errors.ts";
import { normalizeCode, normalizeEmail } from "../../../shared/lib/email.ts";
import { tr } from "../../../shared/i18n/index.ts";

export const EMAIL_RESEND_MS = 60_000;

const MAX_TTL_SECONDS = 24 * 60 * 60;

const challengeSchema = z.object({
  expiresIn: z.number().int().positive().max(MAX_TTL_SECONDS),
});

export type EmailChallenge = {
  expiresIn: number;
};

export function parseEmailChallenge(payload: unknown): EmailChallenge {
  const parsed = challengeSchema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  return { expiresIn: parsed.data.expiresIn };
}

function requireEmail(raw: string): string {
  const email = normalizeEmail(raw);
  if (!email)
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      tr("Проверьте адрес почты.", "Check the email address."),
    );
  return email;
}

function requireCode(raw: string): string {
  const code = normalizeCode(raw);
  if (!code)
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      tr("Код — это 6 цифр.", "The code is 6 digits."),
    );
  return code;
}

/** 202 — код отправлен. null — этот адрес уже привязан, письма не было. */
export async function requestEmailBind(
  rawEmail: string,
  signal?: AbortSignal,
): Promise<EmailChallenge | null> {
  const email = requireEmail(rawEmail);
  const payload = await apiClient<unknown>("/v1/email", {
    method: "POST",
    body: { email },
    signal,
  });
  if (payload == null) return null;
  return parseEmailChallenge(payload);
}

/** Неверный код тоже 401. Сессию из-за этого не сбрасываем. */
export async function confirmEmailBind(
  rawCode: string,
  signal?: AbortSignal,
): Promise<void> {
  const code = requireCode(rawCode);
  await apiClient("/v1/email/confirm", {
    method: "POST",
    body: { code },
    signal,
    keepSessionOn401: true,
  });
}

export async function requestEmailLogin(
  rawEmail: string,
  signal?: AbortSignal,
): Promise<EmailChallenge> {
  const email = requireEmail(rawEmail);
  const payload = await apiClient<unknown>("/v1/auth/email", {
    method: "POST",
    auth: false,
    body: { email },
    signal,
  });
  return parseEmailChallenge(payload);
}

export async function confirmEmailLogin(
  rawEmail: string,
  rawCode: string,
  signal?: AbortSignal,
): Promise<string> {
  const email = requireEmail(rawEmail);
  const code = requireCode(rawCode);
  const payload = await apiClient<unknown>("/v1/auth/email/confirm", {
    method: "POST",
    auth: false,
    body: { email, code },
    signal,
  });
  return parseTokenPayload(payload);
}

export function emailFlowMessage(
  error: unknown,
  step: "address" | "code" | "login",
): string {
  if (!(error instanceof ApiError)) {
    return tr(
      "Не удалось связаться с сервером. Попробуйте ещё раз.",
      "Could not reach the server. Please try again.",
    );
  }
  if (error.code === "EMAIL_CONFLICT")
    return tr(
      "Этот адрес уже привязан к другому аккаунту.",
      "This address is already linked to another account.",
    );
  if (error.code === "EMAIL_UNAVAILABLE")
    return tr(
      "Не удалось отправить письмо. Попробуйте позже.",
      "Could not send the email. Please try again later.",
    );
  if (error.status === 422) {
    return step === "address"
      ? tr("Проверьте адрес почты.", "Check the email address.")
      : tr("Код — это 6 цифр.", "The code is 6 digits.");
  }
  if (error.status === 401) {
    return step === "login"
      ? tr("Не удалось войти. Проверьте код.", "Could not sign in. Check the code.")
      : tr("Код неверный или устарел.", "The code is invalid or has expired.");
  }
  return error.message;
}
