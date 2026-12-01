// POWER CUT™ everyday prices (the Payment Links in content/siteCopy.ts, no
// promo code). Savings are shown against buying the same vials as singles
// (POWERCUT_VALUE_CENTS in sale.ts).
import { POWERCUT_SALE, POWERCUT_VALUE_CENTS } from "./sale";

export const POWERCUT_REGULAR_CENTS: Record<string, number> = {
  single: 59900,
  double: 101900,
  triple: 125900,
};

/** Price, singles value, savings and % for a tier, sale or everyday. */
export function powerCutPrice(id: string, sale: boolean) {
  const value = POWERCUT_VALUE_CENTS[id];
  const price = sale ? POWERCUT_SALE[id].saleCents : POWERCUT_REGULAR_CENTS[id];
  const saved = value - price;
  return { value, price, saved, pct: Math.round((saved / value) * 100) };
}
