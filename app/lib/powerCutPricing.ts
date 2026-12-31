// POWER CUT™ everyday prices (the Payment Links in content/siteCopy.ts, no
// promo code). Savings are shown against buying the same vials as singles
// (POWERCUT_VALUE_CENTS in sale.ts).
import { POWERCUT_SALE, POWERCUT_VALUE_CENTS } from "./sale";
import { POWERCUT_REGULAR_CENTS } from "./powerCutKit";

export { POWERCUT_REGULAR_CENTS };

/** Price, singles value, savings and % for a tier, sale or everyday. */
export function powerCutPrice(id: string, sale: boolean) {
  const value = POWERCUT_VALUE_CENTS[id];
  const price = sale ? POWERCUT_SALE[id].saleCents : POWERCUT_REGULAR_CENTS[id];
  const saved = value - price;
  return { value, price, saved, pct: Math.round((saved / value) * 100) };
}
