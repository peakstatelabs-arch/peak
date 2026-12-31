import type Stripe from "stripe";
import { addonEndsAtMs } from "./powerCutAddon";
import {
  matchOffer,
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
  match: SinglesProductSlug | null;
  /** The order's PaymentIntent: remembers the checkout opened per offer. */
  paymentIntent: Stripe.PaymentIntent;
};

/** Key on the order's PaymentIntent holding the checkout opened for an offer. */
export const claimKey = (kind: SinglesOfferKind) => `thankyou_${kind}_session`;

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
    const [upgradeUsed, matchUsed] = await Promise.all([used("upgrade"), used("match")]);
    const upgrade = upgradeUsed ? null : upgradeOffer(lines);
    const match = matchUsed ? null : matchOffer(lines);
    if (!upgrade && !match) return null;
    return {
      sessionId: session.id,
      email: session.customer_details?.email ?? undefined,
      endsAtMs,
      upgrade,
      match,
      paymentIntent: pi,
    };
  } catch (err) {
    console.error("fetchSinglesOffers error:", err);
    return null;
  }
}
