import { useEffect, useRef, useState, type RefObject } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createCardCheckout,
  createStarsInvoice,
  fetchUltimate,
  ULTIMATE_QUERY_KEY,
  type UltimateStatus,
} from "@/entities/ultimate";
import { ApiError } from "@/shared/api";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { intlLocale, tr } from "@/shared/i18n";
import { usePlatform } from "@/shared/platform";
import { Button } from "@/shared/ui";
import "./UltimatePage.css";

const POLL_MS = 2_000;
const POLL_LIMIT_MS = 60_000;
/** The server takes a card payment for the next period at most this early. */
const PREPAY_MS = 3 * 24 * 60 * 60 * 1000;

type Method = "stars" | "card";

export function UltimatePage() {
  const platform = usePlatform();
  const inTelegram = platform.kind === "telegram";
  const queryClient = useQueryClient();

  const [accepted, setAccepted] = useState(false);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<Method | null>(null);
  // State arrives with the next render; the second click of a double click comes earlier.
  const busyRef = useRef(false);
  // The paid date before the payment we wait for. A later date in the status confirms it:
  // `active` alone does not, because a renewal is paid while the subscription is active.
  const [paidBefore, setPaidBefore] = useState(readStartedPayment);
  const [late, setLate] = useState(false);

  const statusQuery = useQuery({
    queryKey: ULTIMATE_QUERY_KEY,
    queryFn: ({ signal }) => fetchUltimate(signal),
    refetchInterval: ({ state }) =>
      paidBefore !== null && !late && paidUntilMs(state.data) <= paidBefore
        ? POLL_MS
        : false,
  });
  const { data: status, refetch } = statusQuery;
  const paidUntil = paidUntilMs(status);
  const confirmed = paidBefore !== null && paidUntil > paidBefore;
  const unconfirmed = paidBefore !== null && !confirmed;
  const waiting = unconfirmed && !late;
  const showLate = unconfirmed && late;

  const now = Date.now();
  const canBuyStars = Boolean(status) && paidUntil <= now;
  const cardPrice = inTelegram ? null : (status?.cardPrice ?? null);
  const canBuyCard =
    cardPrice !== null &&
    (canBuyStars || (status?.provider === "yookassa" && paidUntil <= now + PREPAY_MS));
  const canBuy = canBuyStars || canBuyCard;

  const contentRef = useRef<HTMLElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const invoiceRef = useRef<HTMLAnchorElement>(null);
  useContentReveal(contentRef, Boolean(status));

  function startWaiting(before: number) {
    rememberStartedPayment(before);
    setPaidBefore(before);
    setLate(false);
    setError(null);
    setMethod(null);
    busyRef.current = false;
    void refetch({ cancelRefetch: false });
  }

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => {
      forgetStartedPayment();
      setLate(true);
    }, POLL_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [waiting]);

  useEffect(() => {
    if (!confirmed) return;
    forgetStartedPayment();
    setPaidBefore(null);
    setInvoiceUrl(null);
    void queryClient.invalidateQueries({ queryKey: ["gamification-me"] });
  }, [confirmed, queryClient]);

  useEffect(() => {
    // Telegram Desktop covers the browser without hiding the tab, a phone hides it without
    // moving the focus, and "Back" from YooKassa may restore this very page.
    const onReturn = () => {
      if (document.visibilityState === "hidden") return;
      const before = readStartedPayment();
      if (before !== null && !waiting) startWaiting(before);
      else void refetch({ cancelRefetch: false });
    };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  });

  useEffect(() => {
    if (invoiceUrl) invoiceRef.current?.focus();
  }, [invoiceUrl]);

  // The focused button may disappear together with its block.
  useEffect(() => {
    if (canBuy) return () => rescueFocus(statusRef);
  }, [canBuy]);
  useEffect(() => {
    if (showLate) return () => rescueFocus(statusRef);
  }, [showLate]);

  async function pay(next: Method) {
    if (busyRef.current || waiting) return;
    busyRef.current = true;
    setMethod(next);
    setError(null);
    try {
      const url = await (next === "card" ? createCardCheckout() : createStarsInvoice());
      // The person has left the page meanwhile: do not pull them into a payment.
      if (!contentRef.current) return;
      if (next === "card") {
        rememberStartedPayment(paidUntil);
        window.location.assign(url);
        // Stays busy while the browser is leaving the page.
        return;
      }
      if (platform.openInvoice) {
        const result = await platform.openInvoice(url);
        if (result === "paid" || result === "pending") return startWaiting(paidUntil);
        if (result === "failed")
          setError(
            tr("Платёж не прошёл. Попробуйте ещё раз.", "The payment failed. Try again."),
          );
      } else {
        setInvoiceUrl(url);
      }
    } catch (caught) {
      // A refusal often means that the status on the page is out of date.
      void refetch();
      if (caught instanceof ApiError && caught.code === "ALREADY_ACTIVE")
        void queryClient.invalidateQueries({ queryKey: ["gamification-me"] });
      else setError(payErrorMessage(caught));
    }
    busyRef.current = false;
    setMethod(null);
  }

  if (!status) {
    return (
      <section
        ref={contentRef}
        className="ultimate-page screen"
        aria-busy={statusQuery.isPending}
      >
        <h1>review-hub ultimate</h1>
        {statusQuery.isPending ? (
          <p className="ultimate-page__muted">{tr("Загрузка…", "Loading…")}</p>
        ) : (
          <>
            <p role="alert">
              {tr("Не удалось загрузить страницу.", "Could not load the page.")}
            </p>
            <Button variant="secondary" onClick={() => void refetch()}>
              {tr("Повторить", "Retry")}
            </Button>
          </>
        )}
      </section>
    );
  }

  const buttonProps = (name: Method) => ({
    className: "ultimate-page__pay",
    disabled: !accepted,
    // Not `disabled`: a disabled button loses the focus.
    "aria-disabled": waiting || method !== null,
    "aria-busy": method === name,
    onClick: () => void pay(name),
  });
  const price = `${status.priceStars} ⭐`;

  return (
    <section ref={contentRef} className="ultimate-page screen">
      <header className="ultimate-page__head">
        <h1>review-hub ultimate</h1>
        <p className="ultimate-page__price">
          {tr(`${price} каждые 30 дней`, `${price} every 30 days`)}
        </p>
      </header>

      <ul className="ultimate-page__perks">
        {perks().map((perk) => (
          <li key={perk}>
            <CheckIcon />
            {perk}
          </li>
        ))}
      </ul>

      <div className="ultimate-page__state">
        <div
          ref={statusRef}
          className="ultimate-page__status"
          role="status"
          tabIndex={-1}
        >
          {status.active ? (
            <p className="ultimate-page__until">
              {canBuyStars
                ? tr(
                    `Оплаченный срок закончился ${formatDate(paidUntil)}`,
                    `The paid period ended on ${formatDate(paidUntil)}`,
                  )
                : tr(
                    `Оплачено до ${formatDate(paidUntil)}`,
                    `Paid until ${formatDate(paidUntil)}`,
                  )}
            </p>
          ) : null}
          {waiting ? (
            <p>{tr("Ждём подтверждение оплаты…", "Waiting for the payment…")}</p>
          ) : showLate ? (
            <p>
              {tr(
                "Платёж ещё обрабатывается. Если вы уже заплатили, второй раз платить не нужно.",
                "The payment is still being processed. If you have already paid, do not pay again.",
              )}
            </p>
          ) : canBuyStars && invoiceUrl ? (
            <p>
              {tr(
                "Счёт готов. Откройте его в Telegram, а после оплаты вернитесь на эту страницу.",
                "The invoice is ready. Open it in Telegram and come back to this page after you pay.",
              )}
            </p>
          ) : null}
        </div>
        {showLate ? (
          <Button variant="secondary" onClick={() => startWaiting(paidBefore ?? 0)}>
            {tr("Проверить ещё раз", "Check again")}
          </Button>
        ) : null}
        {status.active ? (
          <p className="ultimate-page__muted">
            {activeHint(status, canBuyStars, cardPrice !== null)}
          </p>
        ) : null}
      </div>

      <Terms status={status} cardPrice={cardPrice} />

      {canBuy ? (
        <div className="ultimate-page__buy">
          <label className="ultimate-page__accept">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
            />
            {tr("Принимаю условия подписки", "I have read and accept the terms")}
          </label>
          {!canBuyStars ? null : accepted && invoiceUrl ? (
            <Button asChild className="ultimate-page__pay">
              <a
                ref={invoiceRef}
                href={invoiceUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => rememberStartedPayment(paidUntil)}
              >
                {tr("Открыть в Telegram", "Open in Telegram")}
              </a>
            </Button>
          ) : (
            <Button {...buttonProps("stars")}>
              {tr(`Подписаться за ${price}`, `Subscribe for ${price}`)}
            </Button>
          )}
          {canBuyCard && cardPrice ? (
            <Button {...buttonProps("card")} variant="secondary">
              {tr(
                `${formatPrice(cardPrice)} за 30 дней: карта или СБП`,
                `${formatPrice(cardPrice)} for 30 days: card or SBP`,
              )}
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="ultimate-page__error" role="alert">
          {error}
        </p>
      ) : null}

      <a
        className="ultimate-page__support"
        href={status.supportUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        {tr("Поддержка", "Support")}
      </a>
    </section>
  );
}

function perks(): string[] {
  return [
    tr("Рамки, фоны и подложки Ultimate", "Ultimate frames, backgrounds and backdrops"),
    tr("Плашка за ником", "A nameplate behind your nickname"),
    tr("Значок: один из 14", "A badge: one of 14"),
    tr("Обзоры до 50 000 символов", "Reviews up to 50,000 characters"),
  ];
}

function activeHint(status: UltimateStatus, ended: boolean, byCard: boolean): string {
  if (ended)
    return status.provider === "stars"
      ? tr(
          "Ultimate работает ещё сутки после этой даты. Если вы не отменяли подписку, продление ещё может прийти: подождите, прежде чем платить снова.",
          "Ultimate works for one more day after this date. If you did not cancel, the renewal may still be on its way: wait before you pay again.",
        )
      : tr(
          "Ultimate работает ещё сутки после этой даты.",
          "Ultimate works for one more day after this date.",
        );
  if (status.provider === "stars")
    return tr(
      "Отменить подписку можно в Telegram: Настройки → Мои звёзды → подписка. Доступ сохранится до конца оплаченного периода.",
      "You can cancel in Telegram: Settings → My Stars → the subscription. Access stays until the end of the paid period.",
    );
  return byCard
    ? tr(
        "Подписка не продлевается сама. Следующие 30 дней можно оплатить за 3 дня до окончания: они добавятся к оплаченному сроку.",
        "The subscription does not renew itself. You can pay for the next 30 days from 3 days before the end: they are added to the paid period.",
      )
    : tr(
        "Подписка не продлевается сама. Оформить её снова можно после этой даты.",
        "The subscription does not renew itself. You can subscribe again after this date.",
      );
}

/** The same terms as the bot's /terms; the website adds the card. */
function Terms({
  status,
  cardPrice,
}: {
  status: UltimateStatus;
  cardPrice: UltimateStatus["cardPrice"];
}) {
  return (
    <details className="ultimate-page__terms">
      <summary>{tr("Условия", "Terms")}</summary>
      <p>
        {tr(
          "Что входит: особые фоны, рамки и подложки, плашка за ником, значок и обзоры до 50 000 символов.",
          "Included: exclusive backgrounds, avatar frames and backdrops, a nameplate, a badge and reviews up to 50,000 characters.",
        )}
      </p>
      <p>
        {tr(
          `Цена: ${status.priceStars} Stars каждые 30 дней, пока вы не отмените подписку.`,
          `Price: ${status.priceStars} Stars every 30 days until you cancel.`,
        )}
      </p>
      <p>
        {tr(
          "Отмена в Telegram: Настройки → Мои звёзды → подписка. Доступ сохраняется до конца оплаченного периода.",
          "Cancelling in Telegram: Settings → My Stars → the subscription. Access stays until the end of the paid period.",
        )}
      </p>
      {cardPrice ? (
        <p>
          {tr(
            `Картой или через СБП: ${formatPrice(cardPrice)} один раз за 30 дней. Такая оплата не продлевается сама, отменять её не нужно.`,
            `By card or SBP: ${formatPrice(cardPrice)} once for 30 days. This payment does not renew itself, there is nothing to cancel.`,
          )}
        </p>
      ) : null}
      <p>
        {tr(
          "После окончания: оформление Ultimate скрывается и вернётся после новой оплаты. Опубликованные длинные обзоры остаются, но сохранить их правку можно только в пределах 20 000 символов.",
          "After it ends: Ultimate cosmetics are hidden and come back after a new payment. Published long reviews stay, but an edit can only be saved within 20,000 characters.",
        )}
      </p>
      <p>
        {tr(
          "Возврат: по запросу в течение 7 дней после оплаты.",
          "Refunds: on request within 7 days of a payment.",
        )}
      </p>
      <p>
        {tr("Контакт:", "Contact:")}{" "}
        <a href={status.supportUrl} target="_blank" rel="noopener noreferrer">
          @{new URL(status.supportUrl).pathname.slice(1)}
        </a>
      </p>
    </details>
  );
}

function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="m5 12.5 4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function rescueFocus(target: RefObject<HTMLElement | null>) {
  if (document.activeElement === document.body)
    target.current?.focus({ preventScroll: true });
}

/** 0 when no day is paid. */
function paidUntilMs(status: UltimateStatus | undefined): number {
  return status?.paidUntil ? Date.parse(status.paidUntil) : 0;
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(intlLocale(), { day: "numeric", month: "long" });
}

function formatPrice({ amount, currency }: { amount: number; currency: string }): string {
  return new Intl.NumberFormat(intlLocale(), {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: amount % 100 ? 2 : 0,
  }).format(amount / 100);
}

function payErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429)
    return tr(
      "Слишком много попыток оплаты. Попробуйте через час.",
      "Too many payment attempts. Try again in an hour.",
    );
  return tr(
    "Не удалось начать оплату. Попробуйте ещё раз чуть позже.",
    "Could not start the payment. Try again a little later.",
  );
}

/**
 * YooKassa returns to a plain /ultimate, so the tab itself remembers that a payment was started
 * and what was paid before it.
 */
const STARTED_KEY = "review.ultimate.started";

function rememberStartedPayment(paidBefore: number): void {
  try {
    sessionStorage.setItem(STARTED_KEY, String(paidBefore));
  } catch {
    // Without storage the page still shows the status, it just does not wait by itself.
  }
}

function readStartedPayment(): number | null {
  try {
    const value = sessionStorage.getItem(STARTED_KEY);
    return value === null ? null : Number(value) || 0;
  } catch {
    return null;
  }
}

function forgetStartedPayment(): void {
  try {
    sessionStorage.removeItem(STARTED_KEY);
  } catch {
    // Nothing was stored either.
  }
}
