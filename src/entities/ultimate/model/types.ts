export type UltimateStatus = {
  active: boolean;
  paidUntil: string | null;
  priceStars: number;
  /** `amount` is in minor units: kopecks for RUB. Null when card payments are off. */
  cardPrice: { amount: number; currency: string } | null;
  provider: "stars" | "yookassa" | null;
  supportUrl: string;
};
