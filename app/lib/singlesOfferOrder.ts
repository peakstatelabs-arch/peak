import Stripe from "stripe";
import { addonEndsAtMs } from "./powerCutAddon";
import {
  FIRST_ORDER_PCT,
  RETURNING_PCT,
  extrasOffer,
  upgradeOffer,
  type PaidLine,
  type SinglesOfferKind,
  type UpgradeOffer,
} from "./singlesOffer";
import type { SinglesProductSlug } from "@/app/singles/cart/priceCatalog";

// Server-only: what a paid singles order is offered on its thank-you page.

export type SinglesOfferState = {
  sessionId: string;
  email?: string;
  endsAtMs: number;
  upgrade: UpgradeOffer | null;
  /** Products they can add (1 vial each), best match first. */
  extras: SinglesProductSlug[];
  /** Percent off the extras: higher on a first order. */
  extrasPct: number;
  /** The order's PaymentIntent: remembers the checkout opened per offer. */
  paymentIntent: Stripe.PaymentIntent;
};

/** Key on the order's PaymentIntent holding the checkout opened for an offer. */
export const claimKey = (kind: SinglesOfferKind) => `thankyou_${kind}_session`;

/**
 * True when this email paid for an earlier order, singles or POWER CUT™ (two
 * Stripe accounts). If an account can't be searched it counts as no earlier
 * order there: better a rare extra 10% off than a new customer turned away.
 */
export async function orderedBefore(email: string, beforeSec: number): Promise<boolean> {
  const keys = [process.env.STRIPE_SECRET_KEY, process.env.STRIPE_POWERCUT_SECRET_KEY];
  const emails = [...new Set([email, email.toLowerCase()])];
  const found = await Promise.all(
    keys.flatMap((key) =>
      emails.map(async (e) => {
        if (!key) return false;
        try {
          const list = await new Stripe(key).checkout.sessions.list({
            customer_details: { email: e },
            created: { lt: beforeSec },
            status: "complete",
            limit: 100,
          });
          return list.data.some((s) => s.payment_status === "paid");
        } catch (err) {
          console.error("orderedBefore error:", err);
          return false;
        }
      }),
    ),
  );
  return found.includes(true);
}

/**
 * Offers still open for this order, or null: unpaid, refunded, past 24 hours,
 * or an order that has its own offer (a full POWER CUT™) or came from one.
 */
export async function fetchSinglesOffers(
  stripe: Stripe,
  sessionId: string,
  nowMs: number,
): Promise<SinglesOfferState | null> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null;
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["line_items.data.price", "payment_intent.latest_charge"],
    });
    if (session.payment_status !== "paid") return null;
    const m = session.metadata ?? {};
    if (m.powercut_kits || m.powercut_addon || m.singles_offer) return null;

    const pi = session.payment_intent;
    if (!pi || typeof pi === "string") return null;
    const charge = pi.latest_charge;
    if (!charge || typeof charge === "string" || charge.amount_refunded > 0) return null;
    const endsAtMs = addonEndsAtMs(charge.created * 1000);
    if (nowMs >= endsAtMs) return null;

    const lines: PaidLine[] = (session.line_items?.data ?? []).map((l) => ({
      priceId: l.price?.id ?? "",
      quantity: l.quantity ?? 0,
      paidCents: l.amount_total,
    }));
    const used = async (kind: SinglesOfferKind) => {
      const id = pi.metadata?.[claimKey(kind)];
      return id ? (await stripe.checkout.sessions.retrieve(id)).status === "complete" : false;
    };
    const email = session.customer_details?.email ?? undefined;
    const [upgradeUsed, extrasUsed, returning] = await Promise.all([
      used("upgrade"),
      used("extras"),
      email ? orderedBefore(email, session.created) : false,
    ]);
    const upgrade = upgradeUsed ? null : upgradeOffer(lines);
    const extras = extrasUsed ? [] : extrasOffer(lines);
    if (!upgrade && extras.length === 0) return null;
    return {
      sessionId: session.id,
      email,
      endsAtMs,
      upgrade,
      extras,
      extrasPct: returning ? RETURNING_PCT : FIRST_ORDER_PCT,
      paymentIntent: pi,
    };
  } catch (err) {
    console.error("fetchSinglesOffers error:", err);
    return null;
  }
}
