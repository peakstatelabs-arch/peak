// Retatrutide is out of stock until it ships on Dec 7. While this is on, every
// place that sells Reta shows a "Pre-order · Ships Dec 7" badge, the cart says
// how a mixed order ships, and the thank-you pages repeat it. Everything turns
// itself off at the end of the ship day (ET) — move both constants together if
// the date changes.
//
// No alias imports so it works in middleware, server and client code.

import { SINGLES_PRICE_IDS } from "../singles/cart/priceCatalog";

/** Shown in all copy. */
export const RETA_SHIP_DATE = "Dec 7";
/** Last moment the pre-order messaging shows (end of Dec 7, ET). */
export const RETA_PREORDER_ENDS_AT_MS = Date.parse("2026-12-07T23:59:59.999-05:00");

/** Ship day starts (midnight ET, Dec 7): what the home-page countdown counts to. */
export const RETA_SHIPS_AT_MS = Date.parse("2026-12-07T00:00:00.000-05:00");

export const RETA_PREORDER_BADGE = `Pre-order · Ships ${RETA_SHIP_DATE}`;

/** Retatrutide is back in stock: every pre-order badge and note is off. */
export const RETA_BACK_IN_STOCK = true;

export function isRetaPreorder(nowMs: number = Date.now()): boolean {
  if (RETA_BACK_IN_STOCK) return false;
  return nowMs <= RETA_PREORDER_ENDS_AT_MS;
}

export const RETA_PRICE_ID_SET = new Set<string>([SINGLES_PRICE_IDS.retatrutide]);

export function isRetaPriceId(priceId: string): boolean {
  return RETA_PRICE_ID_SET.has(priceId);
}

/** How an order ships, given which of its lines are Reta. */
export type RetaShipping = "none" | "all-reta" | "split";

export function retaShippingFor(lines: { isReta: boolean }[]): RetaShipping {
  const reta = lines.some((l) => l.isReta);
  if (!reta) return "none";
  return lines.every((l) => l.isReta) ? "all-reta" : "split";
}

/** One short line for the cart / thank-you page. */
export function retaShippingNote(kind: RetaShipping): string | null {
  if (kind === "all-reta") return `Pre-order: your Retatrutide ships ${RETA_SHIP_DATE}.`;
  if (kind === "split")
    return `Ships in 2 packages: everything else now, Retatrutide on ${RETA_SHIP_DATE}.`;
  return null;
}
