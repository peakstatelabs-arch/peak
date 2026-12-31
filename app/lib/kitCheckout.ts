import type Stripe from "stripe";
import { KIT_EXTRAS_PCT, priceKits } from "./powerCutKit";

/**
 * Discount + metadata for a checkout that holds full POWER CUT™ cycles. Uses
 * Stripe's own unit prices, so the charge lands on exactly $599 / $1,019 /
 * $1,259 (+ extras). No promo codes on top: `discounts` rules them out.
 * Throws rather than let a higher price through.
 */
export async function kitCheckoutParams(
  stripe: Stripe,
  lines: { priceId: string; quantity: number }[],
  opts: {
    nowMs: number;
    extrasPct?: number;
    /** Limit the coupon to these lines (other items are in the checkout). */
    scoped?: boolean;
    metadata?: Record<string, string>;
  },
): Promise<Pick<Stripe.Checkout.SessionCreateParams, "discounts" | "metadata" | "payment_intent_data">> {
  const extrasPct = opts.extrasPct ?? KIT_EXTRAS_PCT;
  const prices = await Promise.all(lines.map((l) => stripe.prices.retrieve(l.priceId)));
  const kit = priceKits(
    lines.map((l, i) => {
      const cents = prices[i].unit_amount;
      if (cents === null) throw new Error("Missing unit price.");
      return { ...l, unitPriceCents: cents };
    }),
    extrasPct,
  );
  if (!kit) throw new Error("No complete POWER CUT in this order.");
  const coupon = await stripe.coupons.create({
    amount_off: kit.discountCents,
    currency: prices[0].currency,
    duration: "once",
    // Shown at checkout, on the receipt and on the thank-you page (max 40).
    name:
      kit.extraVials > 0
        ? `POWER CUT\u2122 price + ${extrasPct}% off extras`
        : "POWER CUT\u2122 price",
    max_redemptions: 1,
    redeem_by: Math.floor(opts.nowMs / 1000) + 25 * 3600,
    ...(opts.scoped
      ? {
          applies_to: {
            products: prices.map((p) => (typeof p.product === "string" ? p.product : p.product.id)),
          },
        }
      : {}),
  });
  // Tag the order so it can be told apart from singles in Stripe / Zapier.
  const metadata = {
    powercut_kits: String(kit.kits),
    powercut_extra_vials: String(kit.extraVials),
    ...opts.metadata,
  };
  return { discounts: [{ coupon: coupon.id }], metadata, payment_intent_data: { metadata } };
}
