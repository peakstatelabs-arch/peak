// Thank-you page offers after a singles order, open for 24 hours from payment:
//  1. Upgrade to the POWER CUT™: ship the missing vials for $599 minus what
//     they already paid for the Reta / CJC / BPC vials that count toward it.
//  2. Any product they didn't buy (1 vial of each, never Retatrutide): 30% off
//     on a first order, 20% for returning customers.
// Pure rules, shared by the page and the checkout route.

import { SINGLES_PRICE_IDS, type SinglesProductSlug } from "../singles/cart/priceCatalog";
import { KIT_PRICE_IDS, VIALS_PER_KIT, kitsPriceCents } from "./powerCutKit";

export const FIRST_ORDER_PCT = 30;
/** Returning customers: no better than the everyday 4+ vial price. */
export const RETURNING_PCT = 20;
export type SinglesOfferKind = "upgrade" | "extras";

/** A paid order line; paidCents is after discounts, for the whole line. */
export type PaidLine = { priceId: string; quantity: number; paidCents: number };

const SLUG_OF = new Map(
  Object.entries(SINGLES_PRICE_IDS).map(([slug, id]) => [id as string, slug as SinglesProductSlug]),
);

export type UpgradeOffer = {
  add: { slug: SinglesProductSlug; quantity: number }[];
  /** What the order already counts for. */
  creditCents: number;
  /** What they pay now: the POWER CUT™ price minus the credit. */
  priceCents: number;
};

/** The upgrade, or null when nothing (or everything) in the order counts. */
export function upgradeOffer(lines: PaidLine[]): UpgradeOffer | null {
  let credit = 0;
  const add: UpgradeOffer["add"] = [];
  for (const id of KIT_PRICE_IDS) {
    const mine = lines.filter((l) => l.priceId === id && l.quantity > 0);
    const have = mine.reduce((n, l) => n + l.quantity, 0);
    const paid = mine.reduce((n, l) => n + l.paidCents, 0);
    const used = Math.min(have, VIALS_PER_KIT);
    if (have > 0) credit += (paid * used) / have;
    if (used < VIALS_PER_KIT) add.push({ slug: SLUG_OF.get(id)!, quantity: VIALS_PER_KIT - used });
  }
  const creditCents = Math.round(credit);
  const priceCents = kitsPriceCents(1) - creditCents;
  if (creditCents <= 0 || add.length === 0 || priceCents <= 0) return null;
  return { add, creditCents, priceCents };
}

/** Best matches first, by the main product they bought. */
const MATCHES: { bought: SinglesProductSlug; suggest: SinglesProductSlug[] }[] = [
  { bought: "retatrutide", suggest: ["cjc-ipamorelin", "bpc-tb500", "nad", "ghk-cu", "kpv"] },
  // Each row lists every other product except Retatrutide.
  { bought: "cjc-ipamorelin", suggest: ["nad", "bpc-tb500", "ghk-cu", "kpv"] },
  { bought: "bpc-tb500", suggest: ["kpv", "ghk-cu", "nad", "cjc-ipamorelin"] },
  { bought: "ghk-cu", suggest: ["bpc-tb500", "kpv", "nad", "cjc-ipamorelin"] },
  { bought: "kpv", suggest: ["bpc-tb500", "ghk-cu", "nad", "cjc-ipamorelin"] },
  { bought: "nad", suggest: ["bpc-tb500", "cjc-ipamorelin", "ghk-cu", "kpv"] },
];

/** Everything they didn't buy (never Retatrutide), best match first. */
export function extrasOffer(lines: PaidLine[]): SinglesProductSlug[] {
  const owned = new Set(lines.map((l) => SLUG_OF.get(l.priceId)));
  const row = MATCHES.find((m) => owned.has(m.bought));
  return row?.suggest.filter((s) => !owned.has(s)) ?? [];
}
