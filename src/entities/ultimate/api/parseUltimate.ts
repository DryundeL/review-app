import { z } from "zod";
import { unexpectedResponseError } from "../../../shared/api/errors.ts";
import { safeHttpsUrl } from "../../../shared/lib/safeHttpsUrl.ts";
import type { UltimateStatus } from "../model/types.ts";

const httpsUrl = z.string().transform((value, context) => {
  const url = safeHttpsUrl(value);
  if (url) return url;
  context.addIssue({ code: "custom", message: "not an https URL" });
  return z.NEVER;
});

const telegramUrl = httpsUrl.refine((url) => new URL(url).host === "t.me");

const statusSchema = z.object({
  active: z.boolean(),
  paidUntil: z.string().datetime({ offset: true }).nullable(),
  priceStars: z.number().int().positive(),
  cardPrice: z
    .object({
      amount: z.number().int().positive(),
      currency: z.string().regex(/^[A-Z]{3}$/),
    })
    .nullable(),
  provider: z.enum(["stars", "yookassa"]).nullable(),
  supportUrl: telegramUrl,
});

function parse<T>(schema: z.ZodType<T>, text: string): T {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw unexpectedResponseError();
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw unexpectedResponseError();
  return parsed.data;
}

export function parseUltimateStatusText(text: string): UltimateStatus {
  return parse(statusSchema, text);
}

export function parseInvoiceLinkText(text: string): string {
  return parse(z.object({ url: telegramUrl }), text).url;
}

export function parseCheckoutLinkText(text: string): string {
  return parse(z.object({ url: httpsUrl }), text).url;
}
