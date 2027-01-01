import { SINGLES_PRICE_IDS } from "@/app/singles/cart/priceCatalog";
import { BULK_DISCOUNTS_LIVE, bulkPctForQty } from "@/app/lib/bulkDiscount";
import { everydayPct, pctOff, salePctForLines } from "@/app/lib/sale";

// ── Reta product (mirrors the Stripe Price + /singles catalog) ──────────────
export const RETA = {
  slug: "retatrutide" as const,
  priceId: SINGLES_PRICE_IDS.retatrutide,
  name: "Retatrutide",
  dose: "20mg",
  unitPriceCents: 21500,
  // Standard single-vial product shot used for the cart line (the tier
  // thumbnails use the 1/2/3-vial mockups, but the cart stays consistent).
  cartImage: "/reta-product-transparent-2.png",
};

// The reta vial tiers add N of the SAME product, so their discount is just the
// shared bulk-discount curve (2 → 10%, 3 → 15%). No per-tier codes — the
// checkout route auto-applies the coupon. See app/lib/bulkDiscount.ts.

export type Tier = {
  vials: number;
  label: string;
  blurb: string;
  /** Product mockup shown when this tier is selected (filenames have spaces). */
  image: string;
  /** Approx. how long this many vials lasts at a standard titration schedule. */
  supply: string;
  highlight?: boolean;
};

export const TIERS: Tier[] = [
  {
    vials: 1,
    label: "Single Vial",
    blurb: "One 20mg vial — try it or top up a run in progress.",
    image: "/bf/shred-1-hero.webp",
    supply: "6–8 weeks",
  },
  {
    vials: 2,
    label: "Two Vials",
    blurb: "Covers titration into your maintenance dose without a reorder.",
    image: "/bf/shred-2-hero.webp",
    supply: "12–16 weeks",
    highlight: true,
  },
  {
    vials: 3,
    label: "Full Cycle",
    blurb: "A complete research cycle, stocked start to finish.",
    image: "/bf/shred-3-hero-v2.webp",
    supply: "18–24 weeks",
  },
];

export function tierPricing(tier: Tier, saleActive = false, member = false) {
  const full = tier.vials * RETA.unitPriceCents;
  // Black Friday: the sale ladder (1 vial 20%, 2 → 30%, 3 → 35%).
  if (saleActive) {
    const pct = salePctForLines([{ priceId: RETA.priceId, quantity: tier.vials }]);
    const discounted = pctOff(full, pct);
    return { full, discounted, live: pct > 0, saves: full - discounted, pct, onSale: true };
  }
  const pct = member ? everydayPct(tier.vials, true) : bulkPctForQty(tier.vials);
  const live = BULK_DISCOUNTS_LIVE && pct > 0;
  const discounted = live ? Math.round(full * (1 - pct / 100)) : full;
  return { full, discounted, live, saves: full - discounted, pct, onSale: false };
}
