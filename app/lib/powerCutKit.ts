// "Build your own POWER CUT™" pricing. A cart holding 2 / 4 / 6 vials each of
// Retatrutide, CJC-1295 + Ipamorelin and BPC-157 + TB-500 is exactly a
// single / double / triple POWER CUT™, so it gets the POWER CUT™ price.
// Every other vial in that cart is 20% off (the 4+ vial everyday tier).
//
// Pure and import-light: shared by the cart, the stack pages and the checkout
// route, so the displayed price and the Stripe charge come from one rule.

import { SINGLES_PRICE_IDS } from "../singles/cart/priceCatalog";

/** POWER CUT™ everyday prices (match the Payment Links in siteCopy.ts). */
export const POWERCUT_REGULAR_CENTS: Record<string, number> = {
  single: 59900,
  double: 101900,
  triple: 125900,
};

export const KIT_PRICE_IDS: readonly string[] = [
  SINGLES_PRICE_IDS.retatrutide,
  SINGLES_PRICE_IDS["cjc-ipamorelin"],
  SINGLES_PRICE_IDS["bpc-tb500"],
];
/** Vials of each peptide in one POWER CUT™ cycle. */
export const VIALS_PER_KIT = 2;
/** Off every vial beyond the kits. */
export const KIT_EXTRAS_PCT = 20;
/** …and for members, one level up. */
export const MEMBER_KIT_EXTRAS_PCT = 25;
/** Same per-product cap as the cart and the checkout route. */
const MAX_QTY = 20;

const BUNDLES = [
  POWERCUT_REGULAR_CENTS.single,
  POWERCUT_REGULAR_CENTS.double,
  POWERCUT_REGULAR_CENTS.triple,
];

/** Cheapest way to buy `kits` cycles (4 cycles = triple + single). */
export function kitsPriceCents(kits: number): number {
  const best = [0];
  for (let n = 1; n <= kits; n++) {
    best[n] = Math.min(
      ...BUNDLES.slice(0, n).map((cents, i) => cents + best[n - i - 1]),
    );
  }
  return best[kits];
}

export type KitLine = { priceId: string; quantity: number; unitPriceCents: number };

export type KitPricing = {
  /** Complete POWER CUT™ cycles in the cart. */
  kits: number;
  kitCents: number;
  /** Percent off the vials beyond the kits. */
  extrasPct: number;
  /** Vials beyond the kits. */
  extraVials: number;
  totalCents: number;
  discountCents: number;
  /** Discounted total per line, in order; adds up to totalCents exactly. */
  lineCents: number[];
};

/** Kit pricing for (non-stack) lines, or null without a complete kit. */
export function priceKits(lines: KitLine[], extrasPct = KIT_EXTRAS_PCT): KitPricing | null {
  const qty = (id: string) =>
    lines.reduce((n, l) => (l.priceId === id ? n + l.quantity : n), 0);
  const kits = Math.floor(Math.min(...KIT_PRICE_IDS.map(qty)) / VIALS_PER_KIT);
  if (kits < 1) return null;

  // Split each line into vials inside the kits and extras.
  const left = new Map(KIT_PRICE_IDS.map((id) => [id, kits * VIALS_PER_KIT]));
  const split = lines.map((l) => {
    const inKit = Math.min(l.quantity, left.get(l.priceId) ?? 0);
    if (inKit > 0) left.set(l.priceId, left.get(l.priceId)! - inKit);
    return { inKit, extra: l.quantity - inKit, unit: l.unitPriceCents };
  });

  const kitList = split.reduce((n, s) => n + s.inKit * s.unit, 0);
  const extraList = split.reduce((n, s) => n + s.extra * s.unit, 0);
  const kitCents = kitsPriceCents(kits);
  const listCents = kitList + extraList;
  const totalCents = kitCents + extraList - Math.round((extraList * extrasPct) / 100);

  // Spread over the lines by running total, so rounding never loses a cent.
  let exact = 0;
  let given = 0;
  const lineCents = split.map((s) => {
    exact +=
      (s.inKit * s.unit * kitCents) / kitList +
      (s.extra * s.unit * (100 - extrasPct)) / 100;
    const cents = Math.round(exact) - given;
    given += cents;
    return cents;
  });
  if (lineCents.length > 0) lineCents[lineCents.length - 1] += totalCents - given;

  return {
    kits,
    kitCents,
    extrasPct,
    extraVials: split.reduce((n, s) => n + s.extra, 0),
    totalCents,
    discountCents: listCents - totalCents,
    lineCents,
  };
}

export type KitNudge = {
  /** Cycles the cart would hold after adding these vials. */
  kits: number;
  add: { priceId: string; quantity: number }[];
  addVials: number;
  /** Change in the cart total: negative = they pay less. */
  deltaCents: number;
};

/** Without a saving, only nudge carts this close to the next kit… */
const NEAR_VIALS = 3;
/** …and only when the added vials come at under half of list price. */
const NEAR_MAX_SHARE = 0.5;

/**
 * The best "complete your POWER CUT™" step from this cart: whichever makes
 * the total drop the most, else a nearby kit whose missing vials are cheap.
 * `priceOf` prices any set of lines (kits included).
 */
export function nextKitStep(
  lines: { priceId: string; quantity: number }[],
  unitCents: (priceId: string) => number,
  priceOf: (lines: KitLine[]) => number,
): KitNudge | null {
  const qty = new Map<string, number>();
  for (const l of lines) qty.set(l.priceId, (qty.get(l.priceId) ?? 0) + l.quantity);
  const have = KIT_PRICE_IDS.map((id) => qty.get(id) ?? 0);
  if (Math.max(...have) === 0) return null;

  const toLines = (m: Map<string, number>): KitLine[] =>
    [...m].map(([priceId, quantity]) => ({ priceId, quantity, unitPriceCents: unitCents(priceId) }));
  const now = priceOf(toLines(qty));

  const first = Math.floor(Math.min(...have) / VIALS_PER_KIT) + 1;
  const last = Math.min(
    MAX_QTY / VIALS_PER_KIT,
    Math.max(first, Math.ceil(Math.max(...have) / VIALS_PER_KIT)),
  );
  let best: KitNudge | null = null;
  for (let kits = first; kits <= last; kits++) {
    const after = new Map(qty);
    const add: KitNudge["add"] = [];
    let addList = 0;
    KIT_PRICE_IDS.forEach((id, i) => {
      const need = kits * VIALS_PER_KIT - have[i];
      if (need <= 0) return;
      add.push({ priceId: id, quantity: need });
      addList += need * unitCents(id);
      after.set(id, have[i] + need);
    });
    const addVials = add.reduce((n, a) => n + a.quantity, 0);
    const deltaCents = priceOf(toLines(after)) - now;
    const worthIt =
      deltaCents <= 0 ||
      (addVials <= NEAR_VIALS && deltaCents <= addList * NEAR_MAX_SHARE);
    if (addVials > 0 && worthIt && (!best || deltaCents < best.deltaCents)) {
      best = { kits, add, addVials, deltaCents };
    }
  }
  return best;
}
