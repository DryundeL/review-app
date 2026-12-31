import { cosmeticImageUrls } from "../lib/cosmeticImageUrls.ts";
import { z } from "zod";
import { normalizeEmail } from "../lib/email.ts";
import { displayImageUrl } from "../lib/imageUrl.ts";
import {
  ApiError,
  readErrorCode,
  toPublicMessage,
  unexpectedResponseError,
} from "./errors.ts";
import { isJwt } from "./jwt.ts";

const MAX_LOGIN_TTL_SECONDS = 300;

const tokenSchema = z.object({
  token: z.string(),
});

const loginSchema = z.object({
  loginId: z.string().regex(/^[0-9a-f]{32}$/i),
  url: z.string(),
  expiresIn: z
    .number()
    .int()
    .positive()
    .max(24 * 60 * 60),
});

const pollSchema = z.object({
  status: z.enum(["pending", "confirmed", "denied"]),
  token: z.string().optional(),
});

const profileSchema = z.object({
  needsOnboarding: z.boolean(),
  id: z.string().uuid(),
  telegramId: z.number(),
  username: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  // The server leaves it out when Telegram did not send a language.
  languageCode: z.string().optional().default(""),
  isPremium: z.boolean(),
  followersCount: z.number().int().nonnegative().optional(),
  followingCount: z.number().int().nonnegative().optional(),
  isFollowing: z.boolean().optional(),
  isProfilePrivate: z.boolean().optional().default(false),
  followStatus: z.enum(["none", "pending", "following"]).optional(),
  isMe: z.boolean().optional(),
  photoUrl: z.string().optional().nullable(),
  background: z.string().nullish(),
  avatarFrame: z.string().nullish(),
  backdrop: z.string().nullish(),
  badge: z.string().nullish(),
  email: z.string().nullish(),
  hasCustomAvatar: z.boolean().optional(),
});

export type LoginChallenge = {
  loginId: string;
  url: string;
  expiresIn: number;
};

export type PollResult =
  { status: "pending" } | { status: "denied" } | { status: "confirmed"; token: string };

export type AuthProfile = {
  needsOnboarding: boolean;
  id: string;
  telegramId: string;
  username: string;
  firstName: string;
  lastName: string;
  languageCode: string;
  isPremium: boolean;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  isProfilePrivate: boolean;
  followStatus: "none" | "pending" | "following";
  isMe: boolean;
  photoUrl?: string;
  background?: string;
  avatarFrame?: string;
  backdrop?: string;
  badge?: string;
  /** Свой профиль. Нет поля — почта не привязана. */
  email?: string;
  /** An avatar was chosen; without a subscription photoUrl is still the Telegram photo. */
  hasCustomAvatar?: boolean;
};

export function parseTokenPayload(payload: unknown): string {
  const parsed = tokenSchema.safeParse(payload);
  if (!parsed.success || !isJwt(parsed.data.token)) {
    throw unexpectedResponseError();
  }
  return parsed.data.token;
}

export function parseLoginPayload(
  payload: unknown,
  isAllowedUrl: (url: string) => boolean,
): LoginChallenge {
  const parsed = loginSchema.safeParse(payload);
  if (!parsed.success || !isAllowedUrl(parsed.data.url)) {
    throw unexpectedResponseError();
  }

  return {
    loginId: parsed.data.loginId,
    url: parsed.data.url,
    expiresIn: Math.min(parsed.data.expiresIn, MAX_LOGIN_TTL_SECONDS),
  };
}

export function parsePollPayload(payload: unknown): PollResult {
  const parsed = pollSchema.safeParse(payload);
  if (!parsed.success) {
    throw unexpectedResponseError();
  }

  if (parsed.data.status === "confirmed") {
    if (!parsed.data.token || !isJwt(parsed.data.token)) {
      throw unexpectedResponseError();
    }
    return { status: "confirmed", token: parsed.data.token };
  }

  return { status: parsed.data.status };
}

export function readRawTelegramId(text: string): string | null {
  const match = text.match(/[{,]\s*"telegramId"\s*:\s*(\d+)/);
  return match?.[1] ?? null;
}

export function parseProfileText(text: string): AuthProfile {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }

  const parsed = profileSchema.safeParse(payload);
  if (!parsed.success) {
    throw unexpectedResponseError();
  }

  const telegramId = readRawTelegramId(text) ?? String(parsed.data.telegramId);
  const photoUrl = displayImageUrl(parsed.data.photoUrl ?? undefined);
  const email = normalizeEmail(parsed.data.email ?? "");
  return {
    needsOnboarding: parsed.data.needsOnboarding,
    id: parsed.data.id,
    telegramId,
    username: parsed.data.username,
    firstName: parsed.data.firstName,
    lastName: parsed.data.lastName,
    languageCode: parsed.data.languageCode,
    isPremium: parsed.data.isPremium,
    followersCount: parsed.data.followersCount ?? 0,
    followingCount: parsed.data.followingCount ?? 0,
    isFollowing: parsed.data.isFollowing ?? false,
    isProfilePrivate: parsed.data.isProfilePrivate,
    followStatus:
      parsed.data.followStatus ?? (parsed.data.isFollowing ? "following" : "none"),
    isMe: parsed.data.isMe ?? true,
    ...cosmeticImageUrls(parsed.data),
    ...(photoUrl ? { photoUrl } : {}),
    ...(email ? { email } : {}),
    ...(parsed.data.hasCustomAvatar ? { hasCustomAvatar: true } : {}),
  };
}

export function errorFromPayload(status: number, payload: unknown): ApiError {
  const envelope = z
    .object({
      error: z.object({
        code: z.string(),
        message: z.string(),
        details: z
          .object({
            field: z.string().max(40).optional(),
            reason: z.string().max(40).optional(),
            index: z.number().int().min(0).optional(),
            // The server sends up to 64 characters; an emoji or a rare letter takes two units.
            word: z.string().max(128).optional(),
          })
          .optional(),
      }),
    })
    .safeParse(payload);

  if (!envelope.success) {
    return new ApiError(status, "UNKNOWN", toPublicMessage(status, "UNKNOWN", undefined));
  }

  const code = readErrorCode(envelope.data.error.code);
  return new ApiError(
    status,
    code,
    toPublicMessage(status, code, envelope.data.error.message),
    envelope.data.error.details,
  );
}
