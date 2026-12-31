// POWER CUT™ thank-you page offer: 40% off the three products that aren't
// already in the kit, for 24 hours from the moment the POWER CUT™ was paid,
// then 20%. Pure rules, shared by the offer and the checkout route.

import { SINGLES_PRICE_IDS, type SinglesProductSlug } from "../singles/cart/priceCatalog";
import { VIALS_PER_KIT, kitsPriceCents } from "./powerCutKit";

export const ADDON_PCT = 40;
/** Once the 24 hours are up (same as the 4+ vial tier). */
export const ADDON_LATE_PCT = 20;
export const ADDON_WINDOW_MS = 24 * 3600 * 1000;

/** The only products in the offer: nothing that's already in the kit. */
export const ADDON_SLUGS: readonly SinglesProductSlug[] = ["ghk-cu", "nad", "kpv"];
export const ADDON_PRICE_IDS: ReadonlySet<string> = new Set(
  ADDON_SLUGS.map((s) => SINGLES_PRICE_IDS[s]),
);

/** Which Stripe account took the POWER CUT™ order. */
export type PowerCutSource = "powercut" | "singles";

export const addonEndsAtMs = (paidAtMs: number) => paidAtMs + ADDON_WINDOW_MS;
export const addonPctAt = (paidAtMs: number, nowMs: number) =>
  nowMs < addonEndsAtMs(paidAtMs) ? ADDON_PCT : ADDON_LATE_PCT;

/** Most vials of each product: enough for every cycle they bought. */
export const addonLimit = (kits: number) => Math.max(1, kits) * VIALS_PER_KIT;

/**
 * Cycles in a POWER CUT™ Payment Link order, from its price before any promo
 * code ($599 / $1,019 / $1,259).
 */
export function kitsForSubtotal(subtotalCents: number): number {
  let kits = 1;
  while (kits < 3 && subtotalCents >= kitsPriceCents(kits + 1)) kits++;
  return kits;
}
