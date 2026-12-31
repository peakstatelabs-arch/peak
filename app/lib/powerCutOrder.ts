import Stripe from "stripe";
import { kitsForSubtotal, type PowerCutSource } from "./powerCutAddon";

// Server-only: verify a paid POWER CUT™ order before offering add-ons on it.

export type PowerCutOrder = {
  sessionId: string;
  source: PowerCutSource;
  kits: number;
  /** When it was paid; starts the 24-hour add-on offer. */
  paidAtMs: number;
  email?: string;
  /** Product already bought with it (quiz bundle): left out of the offer. */
  quizExtra?: string;
};

const KEY_ENV: Record<PowerCutSource, string> = {
  powercut: "STRIPE_POWERCUT_SECRET_KEY",
  singles: "STRIPE_SECRET_KEY",
};

/**
 * The paid POWER CUT™ order behind a checkout session, or null. "powercut" =
 * the Payment Links; "singles" = built vial by vial in the cart (the checkout
 * route tags those with powercut_kits).
 */
export async function fetchPowerCutOrder(
  sessionId: string,
  source: PowerCutSource,
): Promise<PowerCutOrder | null> {
  const key = process.env[KEY_ENV[source]];
  if (!key || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null;
  const stripe = new Stripe(key);

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["payment_intent.latest_charge"],
    });
  } catch {
    // The restricted key may not read charges, or Stripe hiccuped: retry
    // plain. The clock then starts when checkout was opened.
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId);
    } catch (err) {
      console.error(`fetchPowerCutOrder error (${source}):`, err);
      return null;
    }
  }
  if (session.payment_status !== "paid") return null;
  // A singles order upgraded to a POWER CUT™ was itself an offer: no second one.
  if (session.metadata?.singles_offer) return null;

  const kits =
    source === "singles"
      ? Number(session.metadata?.powercut_kits) || 0
      : kitsForSubtotal(session.amount_subtotal ?? 0);
  if (kits < 1) return null;

  const pi = session.payment_intent;
  const charge = pi && typeof pi !== "string" ? pi.latest_charge : null;
  const paidAt = charge && typeof charge !== "string" ? charge.created : session.created;
  return {
    sessionId: session.id,
    source,
    kits,
    paidAtMs: paidAt * 1000,
    email: session.customer_details?.email ?? undefined,
    quizExtra: session.metadata?.powercut_quiz_extra || undefined,
  };
}

/** The server's clock, for pages that render a countdown per request. */
export const nowMs = () => Date.now();
