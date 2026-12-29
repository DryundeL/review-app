import { currentAccountId } from "@/features/auth";

/**
 * YooKassa returns to a plain /ultimate, so the tab itself remembers a started payment. The mark
 * outlives the waiting: a late confirmation must not look like an invitation to pay again.
 */
export type StartedPayment = {
  accountId: string | null;
  /** The paid date before this payment, in ms; 0 when no day was paid. */
  paidBefore: number;
  startedAt: number;
  /** When the person came back and the page began to ask; null while they are still paying. */
  waitingSince: number | null;
};

export const WAIT_LIMIT_MS = 60_000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const STORAGE_KEY = "review.ultimate.started";

export function rememberPayment(paidBefore: number): StartedPayment {
  return save({
    accountId: currentAccountId(),
    paidBefore,
    startedAt: Date.now(),
    waitingSince: null,
  });
}

export function beginWaiting(payment: StartedPayment): StartedPayment {
  return save({ ...payment, waitingSince: Date.now() });
}

/** The payment to show when the page opens: the first return begins the waiting. */
export function resumePayment(): StartedPayment | null {
  const payment = readPayment();
  return payment?.waitingSince === null ? beginWaiting(payment) : payment;
}

export function waitLeftMs({ waitingSince }: StartedPayment): number {
  return (waitingSince ?? Date.now()) + WAIT_LIMIT_MS - Date.now();
}

export function readPayment(): StartedPayment | null {
  try {
    const payment = parse(sessionStorage.getItem(STORAGE_KEY));
    if (!payment || Date.now() - payment.startedAt > MAX_AGE_MS) {
      forgetPayment();
      return null;
    }
    return payment.accountId === currentAccountId() ? payment : null;
  } catch {
    return null;
  }
}

export function forgetPayment(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored either.
  }
}

function save(payment: StartedPayment): StartedPayment {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payment));
  } catch {
    // Without storage the page still shows the status, it just does not wait after a return.
  }
  return payment;
}

function parse(text: string | null): StartedPayment | null {
  const value = JSON.parse(text ?? "null") as Partial<StartedPayment> | null;
  if (
    !value ||
    !(value.accountId === null || typeof value.accountId === "string") ||
    typeof value.paidBefore !== "number" ||
    typeof value.startedAt !== "number" ||
    !(value.waitingSince === null || typeof value.waitingSince === "number")
  )
    return null;
  return value as StartedPayment;
}
