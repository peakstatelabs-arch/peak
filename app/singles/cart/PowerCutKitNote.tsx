"use client";

import posthog from "posthog-js";
import { formatUsd, useCart, type CartLine } from "./CartContext";
import { SINGLES_PRICE_IDS, isStackPriceId, type SinglesProductSlug } from "./priceCatalog";
import { product } from "@/app/lib/bfStacks";
import { KIT_EXTRAS_PCT, nextKitStep, type KitNudge, type KitPricing } from "@/app/lib/powerCutKit";
import { priceCart } from "@/app/lib/sale";
import { pingCartEvent, trackAddToCartInPostHog } from "@/app/lib/trackAddToCart";

const SLUG_OF = Object.fromEntries(
  Object.entries(SINGLES_PRICE_IDS).map(([slug, id]) => [id, slug]),
) as Record<string, SinglesProductSlug>;

/** Short names, for tight spots and when several vials are listed. */
const TINY_NAME: Partial<Record<SinglesProductSlug, string>> = {
  "cjc-ipamorelin": "CJC/IPA",
  "bpc-tb500": "BPC/TB",
};

/** The next POWER CUT™ step for this cart (everyday site only), or null. */
export function cartKitNudge(lines: CartLine[]): KitNudge | null {
  return nextKitStep(
    lines.filter((l) => !isStackPriceId(l.priceId)),
    (id) => product(SLUG_OF[id]).priceCents,
    (ls) => priceCart(ls, false, false, true).totalCents,
  );
}

/** "1 BPC-157 + TB-500" or "1 Retatrutide, 2 BPC/TB" */
export function kitAddLabel(n: KitNudge, short = false): string {
  return n.add
    .map((a) => {
      const slug = SLUG_OF[a.priceId];
      return `${a.quantity} ${short || n.add.length > 1 ? (TINY_NAME[slug] ?? product(slug).name) : product(slug).name}`;
    })
    .join(", ");
}

export function kitName(kits: number): string {
  return kits === 1 ? "POWER CUT\u2122" : `${kits}× POWER CUT\u2122`;
}

/**
 * Cart note for the POWER CUT™ price: what they unlocked, and/or the vials
 * that would complete the next one (with a one-tap add).
 */
export function PowerCutKitNote({
  kit,
  nudge,
  totalCents,
}: {
  kit: KitPricing | null;
  nudge: KitNudge | null;
  totalCents: number;
}) {
  const { addItem } = useCart();
  if (!kit && !nudge) return null;

  function addMissing(n: KitNudge) {
    for (const a of n.add) {
      const p = product(SLUG_OF[a.priceId]);
      addItem(
        {
          slug: p.slug,
          priceId: p.priceId,
          name: p.name,
          dose: p.dose,
          unitPriceCents: p.priceCents,
          image: p.image,
        },
        a.quantity,
      );
      trackAddToCartInPostHog({
        funnel: "powercut_nudge",
        product_slug: p.slug,
        product_name: p.name,
        price_id: p.priceId,
        dose: p.dose,
        unit_price_cents: p.priceCents,
        quantity: a.quantity,
      });
    }
    try {
      posthog.capture("powercut_nudge_click", {
        kits: n.kits,
        added_vials: n.addVials,
        total_change_cents: n.deltaCents,
      });
    } catch {
      // never block the cart
    }
    // One abandoned-cart ping for the whole add ("singles" = the Zap's path).
    pingCartEvent({
      funnel: "singles",
      source: "powercut_nudge",
      product_name: `${kitName(n.kits)} (built in cart)`,
      items: kitAddLabel(n),
      quantity: n.addVials,
      price: formatUsd(totalCents + n.deltaCents),
    });
  }

  return (
    <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-3">
      {kit && (
        <>
          <p className="text-sm font-bold text-[var(--accent-dark)]">
            ✓ You built {kit.kits === 1 ? "the POWER CUT\u2122" : kitName(kit.kits)}:{" "}
            {formatUsd(kit.kitCents)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--primary)]/70">
            {kit.kits * 10} weeks · 1-on-1 coaching included
            {kit.extraVials > 0
              ? ` · ${KIT_EXTRAS_PCT}% off your ${kit.extraVials} extra vial${kit.extraVials === 1 ? "" : "s"}`
              : ""}
          </p>
        </>
      )}
      {nudge && (
        <div
          className={`flex items-center justify-between gap-3 ${
            kit ? "mt-2.5 border-t border-[var(--accent)]/30 pt-2.5" : ""
          }`}
        >
          <div className="min-w-0">
            {!kit && (
              <p className="text-sm font-bold text-[var(--accent-dark)]">
                You&rsquo;re {nudge.addVials} vial{nudge.addVials === 1 ? "" : "s"} from the POWER CUT&trade;
              </p>
            )}
            <p className="mt-0.5 text-xs text-[var(--primary)]/80">
              Add {kitAddLabel(nudge)}
              {kit ? ` for ${kitName(nudge.kits)}` : ""}{" "}
              {nudge.deltaCents < 0 ? (
                <>
                  and pay{" "}
                  <strong className="text-[var(--accent-dark)]">{formatUsd(-nudge.deltaCents)} less</strong>
                </>
              ) : nudge.deltaCents === 0 ? (
                <>
                  for <strong className="text-[var(--accent-dark)]">nothing extra</strong>
                </>
              ) : (
                <>
                  for just{" "}
                  <strong className="text-[var(--accent-dark)]">{formatUsd(nudge.deltaCents)} more</strong>
                </>
              )}
              . New total: {formatUsd(totalCents + nudge.deltaCents)}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => addMissing(nudge)}
            className="flex-shrink-0 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-extrabold text-[#0b0f1a] hover:opacity-90"
          >
            + Add {nudge.addVials}
          </button>
        </div>
      )}
    </div>
  );
}
