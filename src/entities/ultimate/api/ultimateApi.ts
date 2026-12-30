import { apiClient } from "../../../shared/api/client.ts";
import type { UltimateStatus } from "../model/types.ts";
import {
  parseCheckoutLinkText,
  parseInvoiceLinkText,
  parseUltimateStatusText,
} from "./parseUltimate.ts";

export const ULTIMATE_QUERY_KEY = ["ultimate"] as const;
/** The answer to a guest must not greet the subscriber who signs in. */
export const ULTIMATE_GUEST_QUERY_KEY = [...ULTIMATE_QUERY_KEY, "guest"] as const;

export function fetchUltimate(signal?: AbortSignal): Promise<UltimateStatus> {
  return apiClient("/v1/billing/ultimate", { signal, parse: parseUltimateStatusText });
}

// Payment links are limited to 10 an hour, so a 429 is shown at once instead of retried.
export function createStarsInvoice(): Promise<string> {
  return apiClient("/v1/billing/ultimate/invoice", {
    method: "POST",
    retryRateLimited: false,
    parse: parseInvoiceLinkText,
  });
}

export function createCardCheckout(): Promise<string> {
  return apiClient("/v1/billing/ultimate/checkout", {
    method: "POST",
    retryRateLimited: false,
    parse: parseCheckoutLinkText,
  });
}
