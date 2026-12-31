import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import {
  errorFromPayload,
  parseLoginPayload,
  parsePollPayload,
  parseProfileText,
  parseTokenPayload,
} from "./authPayload.ts";
import { apiClient } from "./client.ts";
import { ApiError, isSafePublicMessage, profanityMessage } from "./errors.ts";
import { isJwt } from "./jwt.ts";
import { clearAccessToken, getAccessToken, setAccessToken } from "./session.ts";
import { buildApiUrl } from "./url.ts";
import { setLocaleProvider } from "../i18n/index.ts";

const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.signaturevalue";
const LOGIN_ID = "a".repeat(32);
const LOGIN_URL = `https://t.me/review_bot?start=login_${LOGIN_ID}`;

describe("auth boundary", { concurrency: 1 }, () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearAccessToken();
  });

  test("keeps secrets out of API URLs", () => {
    assert.equal(
      buildApiUrl("http://localhost:8080", "/v1/auth/login"),
      "http://localhost:8080/v1/auth/login",
    );
    assert.equal(buildApiUrl("/api/", "/v1/profile"), "/api/v1/profile");
    assert.throws(() =>
      buildApiUrl("http://localhost:8080", `/v1/auth/login?loginId=${LOGIN_ID}`),
    );
    assert.throws(() =>
      buildApiUrl("http://localhost:8080", `/v1/auth/login?token=${TOKEN}`),
    );
    assert.throws(() => buildApiUrl("//evil.example", "/v1/profile"));
    assert.throws(() => buildApiUrl("http://user:pass@localhost:8080", "/v1/profile"));
  });

  test("accepts opaque base64 feed cursors as query values", () => {
    const cursor = "eyJzIjoibmV3Ii+/padding==";
    const url = buildApiUrl("http://localhost:8080", "/v1/feed", { cursor, sort: "new" });
    assert.ok(url.includes("cursor="));
    assert.ok(url.includes("sort=new"));
  });

  test("accepts Unicode media search query values", () => {
    const url = buildApiUrl("http://localhost:8080", "/v1/media-objects", {
      q: "матрица",
      limit: 50,
    });
    assert.ok(url.includes("q="));
    assert.ok(url.includes("limit=50"));
    assert.throws(() =>
      buildApiUrl("http://localhost:8080", "/v1/media-objects", { q: "bad\nquery" }),
    );
  });

  test("accepts only compact JWTs", () => {
    assert.equal(isJwt(TOKEN), true);
    assert.equal(isJwt(`${TOKEN} extra`), false);
    assert.equal(isJwt("a.b.c"), false);
    assert.equal(setAccessToken("not a token"), false);
    assert.equal(getAccessToken(), null);
    assert.equal(setAccessToken(TOKEN), true);
    assert.equal(getAccessToken(), TOKEN);
  });

  test("hides tokens and login ids from public errors", () => {
    assert.equal(isSafePublicMessage(`login_${LOGIN_ID}`), false);
    assert.equal(isSafePublicMessage(`Bearer ${TOKEN}`), false);
    const error = errorFromPayload(401, {
      error: { code: "UNAUTHORIZED", message: `bad ${TOKEN}` },
    });
    assert.equal(error.code, "UNAUTHORIZED");
    assert.equal(error.message.includes(TOKEN), false);
    assert.equal(error.message.includes("eyJ"), false);
  });

  test("keeps details.index in API errors", () => {
    const error = errorFromPayload(422, {
      error: {
        code: "VALIDATION_ERROR",
        message: "x",
        details: { field: "items.title", reason: "required", index: 2 },
      },
    });
    assert.deepEqual(error.details, {
      field: "items.title",
      reason: "required",
      index: 2,
    });
  });

  test("names the obscene word the server found", () => {
    const refused = (details: object, message = "invalid review") =>
      errorFromPayload(422, { error: { code: "VALIDATION_ERROR", message, details } });
    const profanity = { field: "body", reason: "profanity" };
    // 64 characters outside the BMP take 128 UTF-16 units.
    for (const word of ["Хуйня", "х у й н я", "𝐱".repeat(64)])
      assert.equal(
        profanityMessage(refused({ ...profanity, word }, "invalid input")),
        `Уберите мат: «${word}»`,
      );
    assert.equal(profanityMessage(refused(profanity)), "Уберите мат из текста.");
    assert.equal(profanityMessage(refused({ field: "body", reason: "too_long" })), null);
    assert.equal(profanityMessage(new Error("profanity")), null);
    try {
      setLocaleProvider(() => "en");
      assert.equal(
        profanityMessage(refused({ ...profanity, word: "х*йня" })),
        "Please remove the obscene word: “х*йня”",
      );
    } finally {
      setLocaleProvider(() => "ru");
    }
  });

  test("parses login, poll, and profile without keeping a pending token", () => {
    const login = parseLoginPayload(
      { loginId: LOGIN_ID, url: LOGIN_URL, expiresIn: 600 },
      (url) => url === LOGIN_URL,
    );
    assert.equal(login.expiresIn, 300);
    assert.deepEqual(parsePollPayload({ status: "pending", token: TOKEN }), {
      status: "pending",
    });
    assert.deepEqual(parsePollPayload({ status: "confirmed", token: TOKEN }), {
      status: "confirmed",
      token: TOKEN,
    });

    const telegramId = "1234567890123456789";
    const profile = parseProfileText(
      `{"needsOnboarding":false,"id":"11111111-1111-4111-8111-111111111111","telegramId":${telegramId},"username":"","firstName":"Ada","lastName":"","languageCode":"","isPremium":false,"photoUrl":"https://cdn.example/a.jpg"}`,
    );
    assert.equal(profile.telegramId, telegramId);
    assert.equal(profile.id, "11111111-1111-4111-8111-111111111111");
    assert.equal(profile.photoUrl, "https://cdn.example/a.jpg");
    const ownAvatar = "/storage/images/11111111-1111-4111-8111-111111111111.webp";
    assert.equal(
      parseProfileText(
        `{"needsOnboarding":false,"id":"11111111-1111-4111-8111-111111111111","telegramId":1,"username":"","firstName":"Ada","lastName":"","languageCode":"","isPremium":false,"photoUrl":"${ownAvatar}"}`,
      ).photoUrl,
      ownAvatar,
    );
    assert.equal(profile.email, undefined);
    assert.equal(profile.hasCustomAvatar, undefined);
    assert.notEqual(String(Number(telegramId)), telegramId);

    const withEmail = parseProfileText(
      `{"needsOnboarding":false,"id":"11111111-1111-4111-8111-111111111111","telegramId":${telegramId},"username":"","firstName":"Ada","lastName":"","languageCode":"","isPremium":false,"email":"User@Example.com","hasCustomAvatar":true}`,
    );
    assert.equal(withEmail.email, "user@example.com");
    assert.equal(withEmail.hasCustomAvatar, true);

    const droppedEmail = parseProfileText(
      `{"needsOnboarding":false,"id":"11111111-1111-4111-8111-111111111111","telegramId":${telegramId},"username":"","firstName":"Ada","lastName":"","languageCode":"","isPremium":false,"email":"not an email"}`,
    );
    assert.equal(droppedEmail.email, undefined);
    assert.equal(droppedEmail.firstName, "Ada");
  });

  test("lets in a person whose language Telegram did not send", () => {
    const profile = parseProfileText(
      `{"needsOnboarding":false,"id":"11111111-1111-4111-8111-111111111111","telegramId":1,"username":"","firstName":"Ada","lastName":"","isPremium":false}`,
    );
    assert.equal(profile.languageCode, "");
  });

  test("does not echo a rejected token payload", () => {
    assert.throws(
      () => parseTokenPayload({ token: "not-a-jwt" }),
      (error: unknown) =>
        error instanceof ApiError && !error.message.includes("not-a-jwt"),
    );
    assert.throws(
      () => parsePollPayload({ status: "confirmed" }),
      (error: unknown) =>
        error instanceof ApiError && error.message === "Сервер вернул неожиданный ответ.",
    );
  });

  test("sends the session only as a bearer header and drops it on 401", async () => {
    setAccessToken(TOKEN);
    let seenAuthorization: string | null = null;
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      assert.equal(url, "http://localhost:8080/v1/profile");
      seenAuthorization = new Headers(init?.headers).get("Authorization");
      assert.equal(init?.credentials, "omit");
      assert.equal(init?.redirect, "error");
      return new Response(
        JSON.stringify({ error: { code: "UNAUTHORIZED", message: "nope" } }),
        {
          status: 401,
          headers: { "content-type": "application/json" },
        },
      );
    };

    await assert.rejects(
      apiClient("/v1/profile"),
      (error: unknown) => error instanceof ApiError && error.status === 401,
    );
    assert.equal(seenAuthorization, `Bearer ${TOKEN}`);
    assert.equal(getAccessToken(), null);
  });

  test("sends the interface language as Accept-Language", async () => {
    const seen: (string | null)[] = [];
    globalThis.fetch = async (_input, init) => {
      seen.push(new Headers(init?.headers).get("Accept-Language"));
      return new Response("{}", { headers: { "content-type": "application/json" } });
    };
    setLocaleProvider(() => "en");
    await apiClient("/v1/review-types", { headers: { "Accept-Language": "de" } });
    setLocaleProvider(() => "ru");
    await apiClient("/v1/review-types");
    assert.deepEqual(seen, ["en", "ru"]);
  });

  test("retries 429 and then surfaces a safe message", async () => {
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      if (calls < 3) {
        return new Response(
          JSON.stringify({ error: { code: "RATE_LIMITED", message: "slow down" } }),
          {
            status: 429,
            headers: { "content-type": "application/json", "retry-after": "0" },
          },
        );
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const result = await apiClient<{ ok: boolean }>("/v1/profile");
    assert.equal(result.ok, true);
    assert.equal(calls, 3);
  });
});

test("session profile preserves direct cosmetic URLs without catalog codes", () => {
  const value = parseProfileText(
    JSON.stringify({
      id: "11111111-1111-4111-8111-111111111111",
      needsOnboarding: false,
      telegramId: 123,
      username: "ann",
      firstName: "Ann",
      lastName: "",
      languageCode: "ru",
      isPremium: false,
      avatarFrame: "/storage/gemification/frame.webp",
      backdrop: "/storage/gemification/list.webp",
      background: "/storage/gemification/bg.webp",
      badge: "/storage/gamification/badge_movie.webp",
    }),
  );
  assert.equal(value.avatarFrame, "/storage/gemification/frame.webp");
  assert.equal(value.backdrop, "/storage/gemification/list.webp");
  assert.equal(value.background, "/storage/gemification/bg.webp");
  assert.equal(value.badge, "/storage/gamification/badge_movie.webp");
});

test("own profile requires explicit boolean onboarding state", () => {
  const payload = {
    id: "11111111-1111-4111-8111-111111111111",
    telegramId: 123,
    username: "",
    firstName: "",
    lastName: "",
    languageCode: "ru",
    isPremium: false,
  };
  assert.throws(() => parseProfileText(JSON.stringify(payload)));
  assert.throws(() =>
    parseProfileText(JSON.stringify({ ...payload, needsOnboarding: "true" })),
  );
  assert.equal(
    parseProfileText(JSON.stringify({ ...payload, needsOnboarding: true }))
      .needsOnboarding,
    true,
  );
  assert.equal(
    parseProfileText(JSON.stringify({ ...payload, needsOnboarding: false }))
      .needsOnboarding,
    false,
  );
});
