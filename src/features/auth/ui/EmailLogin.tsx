import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "@/shared/api";
import { codeLifetimeLabel, normalizeCode, normalizeEmail } from "@/shared/lib/email";
import { useSecondsLeft } from "@/shared/hooks";
import { Button, Input } from "@/shared/ui";
import {
  EMAIL_RESEND_MS,
  confirmEmailLogin,
  emailFlowMessage,
  requestEmailLogin,
} from "../api/emailApi";
import { acceptAccessToken } from "../model/authController";
import { useAbortableRequest } from "../model/useAbortableRequest";
import "./LoginScreen.css";
import { tr } from "@/shared/i18n";

type EmailLoginProps = {
  onClose: () => void;
};

export function EmailLogin({ onClose }: EmailLoginProps) {
  const { busy, run } = useAbortableRequest();
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const secondsLeft = useSecondsLeft(resendAt);
  const normalizedDraft = normalizeEmail(draft);
  const cooling = secondsLeft > 0 && sentTo !== null && normalizedDraft === sentTo;

  useEffect(() => {
    document
      .getElementById(pending ? "email-login-code" : "email-login-address")
      ?.focus();
  }, [pending]);

  function rememberSend(address: string) {
    setSentTo(address);
    setResendAt(Date.now() + EMAIL_RESEND_MS);
  }

  function noteRateLimit(caught: unknown, address: string): boolean {
    if (
      !(caught instanceof ApiError) ||
      (caught.status !== 429 && caught.code !== "RATE_LIMITED")
    ) {
      return false;
    }
    rememberSend(address);
    setInfo(
      tr(
        "Код на этот адрес уже запрашивали. Подождите минуту.",
        "A code was already requested for this address. Please wait a minute.",
      ),
    );
    return true;
  }

  async function sendAddress(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    if (!normalizedDraft || cooling) {
      if (!normalizedDraft)
        setError(tr("Проверьте адрес почты.", "Check the email address."));
      return;
    }
    try {
      const outcome = await run((signal) => requestEmailLogin(normalizedDraft, signal));
      if (!outcome.ok) return;
      rememberSend(normalizedDraft);
      setPending(normalizedDraft);
      setCode("");
      setInfo(
        tr(
          `Если ${normalizedDraft} привязан к аккаунту, код уже в письме. Действует ${codeLifetimeLabel(outcome.value.expiresIn)}.`,
          `If ${normalizedDraft} is linked to an account, the code is in your inbox. It is valid for ${codeLifetimeLabel(outcome.value.expiresIn)}.`,
        ),
      );
    } catch (caught) {
      if (!noteRateLimit(caught, normalizedDraft))
        setError(emailFlowMessage(caught, "address"));
    }
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!pending) return;
    setError(null);
    const normalized = normalizeCode(code);
    if (!normalized) {
      setError(tr("Код — это 6 цифр.", "The code is 6 digits."));
      return;
    }
    try {
      const outcome = await run((signal) =>
        confirmEmailLogin(pending, normalized, signal),
      );
      if (!outcome.ok) return;
      acceptAccessToken(outcome.value);
    } catch (caught) {
      if (!noteRateLimit(caught, pending)) setError(emailFlowMessage(caught, "login"));
    }
  }

  async function resend() {
    if (!pending || secondsLeft > 0 || busy) return;
    setError(null);
    try {
      const outcome = await run((signal) => requestEmailLogin(pending, signal));
      if (!outcome.ok) return;
      rememberSend(pending);
      setInfo(
        tr(
          `Если ${pending} привязан к аккаунту, код уже в письме. Действует ${codeLifetimeLabel(outcome.value.expiresIn)}.`,
          `If ${pending} is linked to an account, the code is in your inbox. It is valid for ${codeLifetimeLabel(outcome.value.expiresIn)}.`,
        ),
      );
    } catch (caught) {
      if (!noteRateLimit(caught, pending)) setError(emailFlowMessage(caught, "address"));
    }
  }

  return (
    <div className="login-screen__form">
      {pending ? (
        <form key="code" onSubmit={(event) => void confirm(event)} noValidate>
          <Field id="email-login-code" label={tr("Код из письма", "Code from the email")}>
            <Input
              id="email-login-code"
              name="one-time-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              disabled={busy}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy(error, info)}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                setError(null);
              }}
            />
          </Field>
          <Messages error={error} info={info} />
          <div className="login-screen__form-actions">
            <Button
              type="submit"
              aria-busy={busy}
              className="login-screen__action"
              disabled={busy || code.length !== 6}
            >
              {tr("Войти", "Sign in")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="login-screen__action"
              disabled={busy || secondsLeft > 0}
              aria-busy={busy}
              onClick={() => void resend()}
            >
              {secondsLeft > 0
                ? `${tr("Повторить через", "Retry in")} ${secondsLeft}`
                : tr("Отправить снова", "Send again")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setPending(null);
                setCode("");
                setError(null);
              }}
            >
              {tr("Другая почта", "Different email")}
            </Button>
          </div>
        </form>
      ) : (
        <form key="email" onSubmit={(event) => void sendAddress(event)} noValidate>
          <Field id="email-login-address" label={tr("Почта", "Email")}>
            <Input
              id="email-login-address"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={254}
              placeholder="name@example.com"
              value={draft}
              disabled={busy}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy(error, info)}
              onChange={(event) => {
                setDraft(event.target.value);
                setError(null);
              }}
            />
          </Field>
          <Messages error={error} info={info} />
          <div className="login-screen__form-actions">
            <Button
              type="submit"
              aria-busy={busy}
              className="login-screen__action"
              disabled={busy || cooling}
            >
              {cooling
                ? `${tr("Повторить через", "Retry in")} ${secondsLeft}`
                : tr("Получить код", "Get code")}
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              {tr("К входу через Telegram", "Back to Telegram sign-in")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="login-screen__field" htmlFor={id}>
      {label}
      {children}
    </label>
  );
}

function Messages({ error, info }: { error: string | null; info: string | null }) {
  return (
    <>
      {info ? (
        <p id="email-login-status" className="login-screen__status" role="status">
          {info}
        </p>
      ) : null}
      {error ? (
        <p id="email-login-error" className="login-screen__error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

function describedBy(error: string | null, info: string | null): string | undefined {
  const ids = [
    info ? "email-login-status" : null,
    error ? "email-login-error" : null,
  ].filter((id): id is string => id !== null);
  return ids.length > 0 ? ids.join(" ") : undefined;
}
