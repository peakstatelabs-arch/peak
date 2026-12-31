// Quiz result "burn fat and build muscle" + one extra goal: the POWER CUT™ and
// the product for that goal in a single checkout. The extra comes in enough
// vials for every cycle, at 30% off. (40% stays the thank-you page offer.)
// Pure rules, shared by the page and the checkout route.

import { product, type AddonKey, type ProductSlug } from "./bfStacks";
import { KIT_PRICE_IDS, VIALS_PER_KIT, priceKits, type KitLine } from "./powerCutKit";

export const BUNDLE_EXTRA_PCT = 30;

export type BundleTier = 1 | 2 | 3;
export type BundleExtra = { slug: ProductSlug; title: string; why: string };

/** Extra goals a POWER CUT™ doesn't already cover. */
const EXTRAS: Partial<Record<AddonKey, BundleExtra>> = {
  gut: { slug: "kpv", title: "Gut Health", why: "gut health and recovery" },
  skin: { slug: "ghk-cu", title: "Radiant Skin", why: "radiant, glowing skin" },
  energy: { slug: "nad", title: "Energy & Focus", why: "energy, focus and drive" },
};

export const bundleExtra = (addon: AddonKey | null): BundleExtra | null =>
  (addon && EXTRAS[addon]) || null;

/** Vials of the extra: enough for the full cycle(s). */
export const bundleExtraVials = (tier: BundleTier) => tier * VIALS_PER_KIT;

/** Everything in the box, before prices. */
export function bundleLines(tier: BundleTier, slug: ProductSlug) {
  const quantity = tier * VIALS_PER_KIT;
  return [...KIT_PRICE_IDS, product(slug).priceId].map((priceId) => ({ priceId, quantity }));
}

/** What the page shows; the route charges the same rule on Stripe's prices. */
export function bundlePrice(tier: BundleTier, slug: ProductSlug) {
  const extraVials = bundleExtraVials(tier);
  const extraList = product(slug).priceCents * extraVials;
  const cents: Record<string, number> = Object.fromEntries(
    (["retatrutide", "cjc-ipamorelin", "bpc-tb500", slug] as ProductSlug[]).map((s) => [
      product(s).priceId,
      product(s).priceCents,
    ]),
  );
  const lines: KitLine[] = bundleLines(tier, slug).map((l) => ({
    ...l,
    unitPriceCents: cents[l.priceId],
  }));
  const kit = priceKits(lines, BUNDLE_EXTRA_PCT)!;
  const value = kit.totalCents + kit.discountCents;
  return {
    price: kit.totalCents,
    kitCents: kit.kitCents,
    extraCents: kit.totalCents - kit.kitCents,
    extraList,
    extraVials,
    value,
    saved: kit.discountCents,
    pct: Math.round((kit.discountCents / value) * 100),
  };
}
