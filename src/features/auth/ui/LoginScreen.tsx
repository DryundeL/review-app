import { splitLocalePath } from "@/shared/i18n/localePath";
import { useEffect, useState } from "react";
import authBgUrl from "@/assets/auth-background.webp";
import logoUrl from "@/assets/review-hub-logo.webp";
import { AppImage, Button, useImagePhase } from "@/shared/ui";
import { usePageMeta } from "@/shared/hooks";
import { metaForPath } from "@/shared/lib/pageMeta";
import { useAuthSession } from "../model/useAuthSession";
import { isTelegramLoginUrl } from "../model/telegramLoginUrl";
import { EmailLogin } from "./EmailLogin";
import "./LoginScreen.css";
import { tr } from "@/shared/i18n";

function reopenMiniAppText(): string {
  return tr(
    "Не удалось подтвердить сессию Telegram. Закройте Mini App и откройте его снова: Telegram выдаст новые данные для входа.",
    "Could not verify the Telegram session. Close the Mini App and open it again: Telegram will issue new sign-in data.",
  );
}

export function LoginScreen() {
  usePageMeta(metaForPath(splitLocalePath(window.location.pathname).path));
  const session = useAuthSession();
  const [emailLogin, setEmailLogin] = useState(false);
  const fallbackUrl =
    session.fallbackUrl && isTelegramLoginUrl(session.fallbackUrl)
      ? session.fallbackUrl
      : null;
  const showBrowserLogin =
    !session.isMiniApp &&
    (session.phase === "anonymous" ||
      session.phase === "denied" ||
      session.phase === "expired" ||
      (session.phase === "failed" && !session.hasToken));
  const showRetry = session.phase === "failed" && (session.isMiniApp || session.hasToken);
  const busy = session.phase === "booting" || session.phase === "authenticating";
  const status = messageFor(session.phase, session.message);
  const showCaption = showBrowserLogin && session.phase === "anonymous";
  const backgroundPhase = useImagePhase(authBgUrl);

  useEffect(() => {
    if (emailLogin || (!showBrowserLogin && !showRetry)) return;
    document.getElementById("login-action")?.focus();
  }, [emailLogin, showBrowserLogin, showRetry, session.phase]);

  // Экран лежит на тёмной фотографии: палитра всегда тёмная.
  return (
    <main className="login-screen" data-theme="dark">
      <div className="login-screen__bg" aria-hidden>
        <span
          className={
            backgroundPhase === "loading"
              ? "login-screen__bg-loader"
              : "login-screen__bg-loader login-screen__bg-loader--done"
          }
        />
        <span
          className={
            backgroundPhase === "ready"
              ? "login-screen__photo login-screen__photo--ready"
              : "login-screen__photo"
          }
          style={{ backgroundImage: `url(${authBgUrl})` }}
        />
      </div>
      <div className="login-screen__content">
        <header className="login-screen__brand">
          <h1 className="login-screen__title">
            <AppImage
              className="login-screen__logo"
              src={logoUrl}
              alt="Review Hub"
              width={768}
              height={256}
              objectFit="contain"
            />
          </h1>
          {emailLogin ? null : (
            <p className="login-screen__tagline">
              {tr(
                "Твои истории\nо том, что вдохновляет",
                "Your stories\nabout what inspires you",
              )}
            </p>
          )}
          <p className="login-screen__description">
            {tr(
              "Review Hub (Ревью Хаб) — сообщество с обзорами аниме, манги, фильмов и сериалов. Делитесь рецензиями, ставьте оценки и находите, что посмотреть или почитать.",
              "Review Hub is a community for reviews of anime, manga, movies and TV series. Share reviews, rate titles and find what to watch or read next.",
            )}
          </p>
        </header>

        <div className="login-screen__footer" data-nosnippet>
          {status && !emailLogin ? (
            <p
              className="login-screen__text"
              role="status"
              aria-live="polite"
              aria-busy={busy}
            >
              {status}
            </p>
          ) : null}
          {session.phase === "awaiting_confirmation" && fallbackUrl ? (
            <a
              className="login-screen__link"
              href={fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {tr("Открыть Telegram", "Open Telegram")}
            </a>
          ) : null}
          {showBrowserLogin && emailLogin ? (
            <EmailLogin onClose={() => setEmailLogin(false)} />
          ) : null}
          {showBrowserLogin && !emailLogin ? (
            <>
              <Button
                id="login-action"
                className="login-screen__action"
                onClick={session.startBrowserLogin}
              >
                <TelegramIcon />
                {tr("Войти через Telegram", "Sign in with Telegram")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="login-screen__action"
                onClick={() => setEmailLogin(true)}
              >
                {tr("Войти по почте", "Sign in with email")}
              </Button>
            </>
          ) : null}
          {showRetry ? (
            <Button
              id="login-action"
              className="login-screen__action"
              onClick={session.retryMiniAppLogin}
            >
              {tr("Повторить", "Retry")}
            </Button>
          ) : null}
          {showCaption && !emailLogin ? (
            <p className="login-screen__caption">
              {tr(
                "Делись. Читай. Оценивай. Открывай новое.",
                "Share. Read. Rate. Discover.",
              )}
            </p>
          ) : null}
        </div>
      </div>
    </main>
  );
}

function TelegramIcon() {
  return (
    <svg
      className="login-screen__tg-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden
    >
      <path
        fill="currentColor"
        d="M21.8 4.3c.3-.9-.5-1.6-1.3-1.3L2.9 9.6c-.9.3-.9 1.6.1 1.9l4.4 1.4 1.7 5.3c.3.9 1.5 1.1 2.1.4l2.5-2.8 4.7 3.5c.8.6 1.9.1 2.1-.8l2.3-14.2ZM9.2 13.1l8.3-5.2c.2-.1.4.2.2.3l-6.9 6.4-.3 3.3-1.3-4.8Z"
      />
    </svg>
  );
}

function messageFor(
  phase: ReturnType<typeof useAuthSession>["phase"],
  failure: string | null,
): string {
  switch (phase) {
    case "booting":
    case "authenticating":
      return tr("Входим…", "Signing in…");
    case "awaiting_confirmation":
      return tr(
        "Подтвердите вход в Telegram, затем вернитесь в браузер.",
        "Confirm the sign-in in Telegram, then return to the browser.",
      );
    case "denied":
      return tr("Вход отклонён.", "Sign-in was declined.");
    case "expired":
      return tr(
        "Ссылка на вход истекла. Начните заново.",
        "The sign-in link has expired. Start over.",
      );
    case "failed":
      return (
        failure ??
        tr(
          "Не удалось выполнить запрос. Попробуйте ещё раз.",
          "The request failed. Please try again.",
        )
      );
    case "miniapp_reopen":
      return reopenMiniAppText();
    case "anonymous":
    case "authenticated":
      return "";
  }
}
