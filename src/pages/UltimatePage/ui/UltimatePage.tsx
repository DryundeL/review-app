import { useEffect, useRef, useState, type RefObject } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  createCardCheckout,
  createStarsInvoice,
  fetchUltimate,
  ULTIMATE_QUERY_KEY,
  type UltimateStatus,
} from "@/entities/ultimate";
import { SIGN_IN_HERE, useAuthSession } from "@/features/auth";
import { ApiError } from "@/shared/api";
import { useContentReveal } from "@/shared/hooks/useContentReveal";
import { intlLocale, tr } from "@/shared/i18n";
import { isInsideTelegram, usePlatform } from "@/shared/platform";
import { Button } from "@/shared/ui";
import {
  beginWaiting,
  forgetPayment,
  readPayment,
  rememberPayment,
  resumePayment,
  waitLeftMs,
  type StartedPayment,
} from "../model/startedPayment";
import { Perks, TryOn } from "./UltimateShowcase";
import "./UltimatePage.css";

const POLL_MS = 2_000;
/** The server takes a card payment for the next period at most this early. */
const PREPAY_MS = 3 * 24 * 60 * 60 * 1000;

type Method = "stars" | "card";

export function UltimatePage() {
  const account = useAuthSession().profile?.id;
  // A started payment and an invoice belong to one account.
  return <Offer key={account ?? "guest"} guest={!account} />;
}

function Offer({ guest }: { guest: boolean }) {
  const platform = usePlatform();
  const queryClient = useQueryClient();

  const [accepted, setAccepted] = useState(false);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [alreadyPaid, setAlreadyPaid] = useState(false);
  const [method, setMethod] = useState<Method | null>(null);
  // State arrives with the next render; the second click of a double click comes earlier.
  const busyRef = useRef(false);
  const [started, setStarted] = useState(resumePayment);
  const [late, setLate] = useState(() => started !== null && waitLeftMs(started) <= 0);

  const statusQuery = useQuery({
    // The answer to a guest must not greet the subscriber who signs in.
    queryKey: guest ? [...ULTIMATE_QUERY_KEY, "guest"] : ULTIMATE_QUERY_KEY,
    queryFn: ({ signal }) => fetchUltimate(signal),
    // A status cached before the payment would offer to pay again.
    refetchOnMount: "always",
    refetchInterval: ({ state }) =>
      started && !late && !isConfirmed(started, state.data) ? POLL_MS : false,
  });
  const { data: status, refetch } = statusQuery;
  const paidUntil = paidUntilMs(status);
  const confirmed = started !== null && isConfirmed(started, status);
  const unconfirmed = started !== null && !confirmed;
  const waiting = unconfirmed && !late;
  const showLate = unconfirmed && late;

  const now = Date.now();
  const canBuyStars = !guest && Boolean(status) && paidUntil <= now;
  const cardPrice = isInsideTelegram() ? null : (status?.cardPrice ?? null);
  const canBuyCard =
    !guest &&
    cardPrice !== null &&
    (canBuyStars || (status?.provider === "yookassa" && paidUntil <= now + PREPAY_MS));
  const canBuy = canBuyStars || canBuyCard;

  const contentRef = useRef<HTMLElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const invoiceRef = useRef<HTMLAnchorElement>(null);
  useContentReveal(contentRef, Boolean(status));

  function release() {
    busyRef.current = false;
    setMethod(null);
  }

  function startWaiting(payment: StartedPayment) {
    setStarted(beginWaiting(payment));
    setLate(false);
    setError(null);
    setAlreadyPaid(false);
    release();
    void refetch({ cancelRefetch: false });
  }

  useEffect(() => {
    if (!waiting || !started) return;
    const timer = window.setTimeout(() => setLate(true), waitLeftMs(started));
    return () => window.clearTimeout(timer);
  }, [waiting, started]);

  useEffect(() => {
    if (!confirmed) return;
    forgetPayment();
    setStarted(null);
    setInvoiceUrl(null);
    void queryClient.invalidateQueries({ queryKey: ["gamification-me"] });
  }, [confirmed, queryClient]);

  useEffect(() => {
    // Telegram Desktop covers the browser without hiding the tab, a phone hides it without
    // moving the focus, and "Back" from YooKassa may restore this very page, still busy.
    const onReturn = () => {
      if (document.visibilityState === "hidden") return;
      const payment = readPayment();
      if (payment?.waitingSince === null) return startWaiting(payment);
      if (payment) {
        // The return address opens a new document; "Back" from it restores this one, which
        // does not know yet that the waiting has begun.
        setStarted(payment);
        setLate(waitLeftMs(payment) <= 0);
      }
      void refetch({ cancelRefetch: false });
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      release();
      onReturn();
    };
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onReturn);
    };
  });

  useEffect(() => {
    if (invoiceUrl) invoiceRef.current?.focus();
  }, [invoiceUrl]);

  // The page is long, and the buttons are at its bottom: the answer to them must be seen.
  const answered = waiting || showLate || alreadyPaid;
  useEffect(() => {
    if (answered) statusRef.current?.scrollIntoView({ block: "center" });
  }, [answered]);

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
    setAlreadyPaid(false);
    try {
      const url = await (next === "card" ? createCardCheckout() : createStarsInvoice());
      // The person has left the page meanwhile: do not pull them into a payment.
      if (!contentRef.current) return;
      if (next === "card") {
        rememberPayment(paidUntil);
        window.location.assign(url);
        // Stays busy while the browser is leaving the page.
        return;
      }
      if (platform.openInvoice) {
        const result = await platform.openInvoice(url);
        if (result === "paid" || result === "pending")
          return startWaiting(rememberPayment(paidUntil));
        if (result === "failed")
          setError(
            tr("Платёж не прошёл. Попробуйте ещё раз.", "The payment failed. Try again."),
          );
      } else {
        setInvoiceUrl(url);
      }
    } catch (caught) {
      // A refusal often means that the status on the page is out of date.
      const refreshed = refetch();
      if (caught instanceof ApiError && caught.code === "ALREADY_ACTIVE") {
        void queryClient.invalidateQueries({ queryKey: ["gamification-me"] });
        await refreshed;
        setAlreadyPaid(true);
      } else setError(payErrorMessage(caught));
    }
    release();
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
      <TryOn>
        <header className="ultimate-page__head">
          <h1>review-hub ultimate</h1>
          <p className="ultimate-page__muted">
            {tr(
              "Выделите свой профиль и обзоры",
              "Make your profile and reviews stand out",
            )}
          </p>
        </header>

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
                  "Подтверждения оплаты пока нет. Если вы уже оплатили, второй раз платить не нужно: подтверждение может прийти позже.",
                  "The payment is not confirmed yet. If you have already paid, do not pay again: the confirmation may come later.",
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
            {alreadyPaid && canBuy ? (
              <p>
                {tr(
                  "Ultimate уже оплачен, платить сейчас не нужно.",
                  "Ultimate is already paid, no need to pay now.",
                )}
              </p>
            ) : null}
          </div>
          {showLate ? (
            <Button variant="secondary" onClick={() => startWaiting(started)}>
              {tr("Проверить ещё раз", "Check again")}
            </Button>
          ) : null}
          {status.active ? (
            <p className="ultimate-page__muted">
              {activeHint(status, canBuyStars, cardPrice !== null)}
            </p>
          ) : null}
          {status.active ? (
            <Button asChild variant="secondary">
              <Link to="/shop">{tr("Надеть в магазине", "Put it on in the shop")}</Link>
            </Button>
          ) : null}
        </div>
      </TryOn>

      <Perks />

      <section className="ultimate-page__section">
        <h2>{tr("Вопросы", "Questions")}</h2>
        <details className="ultimate-page__terms">
          <summary>{tr("Как отменить подписку?", "How do I cancel?")}</summary>
          <p>{cancelTerm()}</p>
          {cardPrice ? <p>{cardTerm(cardPrice)}</p> : null}
        </details>
        <details className="ultimate-page__terms">
          <summary>
            {tr("Что будет, когда она закончится?", "What happens when it ends?")}
          </summary>
          <p>{endTerm()}</p>
        </details>
        <Terms status={status} cardPrice={cardPrice} />
        <a
          className="ultimate-page__support"
          href={status.supportUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {tr("Поддержка", "Support")}
        </a>
      </section>

      {guest ? (
        <div className="ultimate-page__buy">
          <div className="ultimate-page__stars">
            <p className="ultimate-page__price">
              <strong>{price}</strong> {tr("каждые 30 дней", "every 30 days")}
              {cardPrice ? (
                <>
                  <br />
                  {cardOffer(cardPrice)}
                </>
              ) : null}
            </p>
            <Button asChild className="ultimate-page__pay ultimate-page__pay--main">
              {/* A link to the same address replaces the entry by default, and Back would skip the page. */}
              <Link to="/ultimate" state={SIGN_IN_HERE} replace={false}>
                {tr("Войти, чтобы подписаться", "Sign in to subscribe")}
              </Link>
            </Button>
          </div>
        </div>
      ) : canBuy ? (
        <div className="ultimate-page__buy">
          <label className="ultimate-page__accept">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
            />
            {tr("Принимаю условия подписки", "I have read and accept the terms")}
          </label>
          {canBuyStars ? (
            <div className="ultimate-page__stars">
              <p className="ultimate-page__price">
                <strong>{price}</strong> {tr("каждые 30 дней", "every 30 days")}
              </p>
              {accepted && invoiceUrl ? (
                <Button asChild className="ultimate-page__pay ultimate-page__pay--main">
                  <a
                    ref={invoiceRef}
                    href={invoiceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => rememberPayment(paidUntil)}
                  >
                    {tr("Открыть в Telegram", "Open in Telegram")}
                  </a>
                </Button>
              ) : (
                <Button
                  {...buttonProps("stars")}
                  className="ultimate-page__pay ultimate-page__pay--main"
                >
                  {tr("Подписаться", "Subscribe")}
                </Button>
              )}
            </div>
          ) : null}
          {canBuyCard && cardPrice ? (
            <Button {...buttonProps("card")} variant="secondary">
              {cardOffer(cardPrice)}
            </Button>
          ) : null}
          {error ? <PayError>{error}</PayError> : null}
        </div>
      ) : error ? (
        <PayError>{error}</PayError>
      ) : null}
    </section>
  );
}

function PayError({ children }: { children: string }) {
  return (
    <p className="ultimate-page__error" role="alert">
      {children}
    </p>
  );
}

function cancelTerm(): string {
  return tr(
    "Отмена в Telegram: Настройки → Мои звёзды → подписка. Доступ сохраняется до конца оплаченного периода.",
    "Cancelling in Telegram: Settings → My Stars → the subscription. Access stays until the end of the paid period.",
  );
}

function cardOffer(cardPrice: NonNullable<UltimateStatus["cardPrice"]>): string {
  return tr(
    `${formatPrice(cardPrice)} за 30 дней: карта или СБП`,
    `${formatPrice(cardPrice)} for 30 days: card or SBP`,
  );
}

function cardTerm(cardPrice: NonNullable<UltimateStatus["cardPrice"]>): string {
  return tr(
    `Картой или через СБП: ${formatPrice(cardPrice)} один раз за 30 дней. Такая оплата не продлевается сама, отменять её не нужно.`,
    `By card or SBP: ${formatPrice(cardPrice)} once for 30 days. This payment does not renew itself, there is nothing to cancel.`,
  );
}

function endTerm(): string {
  return tr(
    "После окончания: своя аватарка и оформление Ultimate скрываются и вернутся после новой оплаты. Опубликованные длинные обзоры и фото в них остаются, но сохранить правку можно только в пределах 20 000 символов и без новых фото. Битвы и шаблоны остаются. Большой шаблон можно менять, но не увеличить и не скопировать. Общий рейтинг скрывается до новой оплаты.",
    "After it ends: your own avatar and Ultimate cosmetics are hidden and come back after a new payment. Published long reviews and their photos stay, but an edit can only be saved within 20,000 characters and without new photos. Battles and templates stay. A big template can be edited but not enlarged or copied. The common rating is hidden until a new payment.",
  );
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
      <summary>{tr("Условия подписки", "Subscription terms")}</summary>
      <p>
        {tr(
          "Что входит: своя аватарка, фото в обзорах, особые фоны, рамки и подложки, плашка за ником, значок и обзоры до 50 000 символов. Битвы до 8 вариантов с окончанием через 1, 3 или 7 дней. Тир-листы и топы до 100 элементов и 20 тиров с общим рейтингом.",
          "Included: your own avatar, photos in reviews, exclusive backgrounds, avatar frames and backdrops, a nameplate, a badge and reviews up to 50,000 characters. Battles of up to 8 options that end in 1, 3 or 7 days. Tier lists and tops of up to 100 items and 20 tiers with a common rating.",
        )}
      </p>
      <p>
        {tr(
          `Цена: ${status.priceStars} Stars каждые 30 дней, пока вы не отмените подписку.`,
          `Price: ${status.priceStars} Stars every 30 days until you cancel.`,
        )}
      </p>
      <p>{cancelTerm()}</p>
      {cardPrice ? <p>{cardTerm(cardPrice)}</p> : null}
      <p>{endTerm()}</p>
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

function rescueFocus(target: RefObject<HTMLElement | null>) {
  if (document.activeElement === document.body)
    target.current?.focus({ preventScroll: true });
}

/** 0 when no day is paid. */
function paidUntilMs(status: UltimateStatus | undefined): number {
  return status?.paidUntil ? Date.parse(status.paidUntil) : 0;
}

/** `active` alone proves nothing: a renewal is paid while the subscription is active. */
function isConfirmed(payment: StartedPayment, status: UltimateStatus | undefined) {
  return paidUntilMs(status) > payment.paidBefore;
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
      "Слишком много попыток. Попробуйте ещё раз позже.",
      "Too many attempts. Try again later.",
    );
  return tr(
    "Не удалось начать оплату. Попробуйте ещё раз чуть позже.",
    "Could not start the payment. Try again a little later.",
  );
}
