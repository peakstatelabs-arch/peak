import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { SINGLES_PRICE_IDS } from "@/app/singles/cart/priceCatalog";
import { CHECKOUT_DEFAULTS, siteOrigin } from "@/app/lib/singlesCheckout";
import type { SinglesOfferKind, UpgradeOffer } from "@/app/lib/singlesOffer";
import { claimKey, fetchSinglesOffers } from "@/app/lib/singlesOfferOrder";
import { PREVIEW_COOKIE, isEverydaySite, resolveSalePhase } from "@/app/lib/sale";

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Checkout for a singles thank-you page offer. The browser only says which
 * order, which offer and (for extras) which products: what's allowed and the
 * price are worked out here from what Stripe says about the order.
 */
export async function POST(req: NextRequest) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return fail("Checkout is not configured.", 500);

  let body: { sessionId?: unknown; kind?: unknown; slugs?: unknown; expectedPct?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return fail("Invalid JSON body.", 400);
  }
  const kind: SinglesOfferKind | null =
    body.kind === "upgrade" || body.kind === "extras" ? body.kind : null;
  if (!kind || typeof body.sessionId !== "string") return fail("Unknown offer.", 400);

  const nowMs = Date.now();
  const stripe = new Stripe(key);
  const phase = resolveSalePhase(
    nowMs,
    req.cookies.get(PREVIEW_COOKIE)?.value,
    process.env.SALE_PREVIEW_SECRET,
  );
  const offers = isEverydaySite(phase)
    ? await fetchSinglesOffers(stripe, body.sessionId, nowMs)
    : null;
  if (!offers || (kind === "upgrade" ? !offers.upgrade : offers.extras.length === 0)) {
    return fail("This offer has ended or was already used.", 409);
  }
  let items: UpgradeOffer["add"];
  if (kind === "upgrade") {
    items = offers.upgrade!.add;
  } else {
    const wanted = Array.isArray(body.slugs) ? [...new Set<unknown>(body.slugs)] : [];
    items = offers.extras.filter((s) => wanted.includes(s)).map((slug) => ({ slug, quantity: 1 }));
    if (items.length === 0 || items.length !== wanted.length) {
      return fail("Please choose from the products in this offer.", 400);
    }
    // Never charge more than the page showed.
    if (typeof body.expectedPct === "number" && body.expectedPct > offers.extrasPct) {
      return fail("This price has changed. Please refresh the page.", 409);
    }
  }

  try {
    // One use per order: close a checkout opened earlier for this offer.
    const earlier = offers.paymentIntent.metadata?.[claimKey(kind)];
    if (earlier) {
      const old = await stripe.checkout.sessions.retrieve(earlier);
      if (old.status === "open") await stripe.checkout.sessions.expire(earlier);
    }

    const nowSec = Math.floor(nowMs / 1000);
    // Closes with the offer (Stripe needs at least 30 minutes, at most 24h).
    const expiresAt = Math.max(
      nowSec + 31 * 60,
      Math.min(Math.floor(offers.endsAtMs / 1000), nowSec + 24 * 3600 - 60),
    );
    let discount: Stripe.CouponCreateParams;
    if (kind === "upgrade") {
      const prices = await Promise.all(
        items.map((i) => stripe.prices.retrieve(SINGLES_PRICE_IDS[i.slug])),
      );
      const list = items.reduce((n, i, x) => {
        const cents = prices[x].unit_amount;
        if (cents === null) throw new Error("Missing unit price.");
        return n + cents * i.quantity;
      }, 0);
      discount = {
        amount_off: list - offers.upgrade!.priceCents,
        currency: prices[0].currency,
        name: "POWER CUT\u2122 upgrade",
      };
    } else {
      discount = {
        percent_off: offers.extrasPct,
        name: `Thank-you offer (${offers.extrasPct}% off)`,
      };
    }
    const coupon = await stripe.coupons.create({
      ...discount,
      duration: "once",
      max_redemptions: 1,
      redeem_by: expiresAt,
    });

    const metadata: Record<string, string> = {
      singles_offer: kind,
      original_order: offers.sessionId,
      // With the first order this completes a POWER CUT™: same tag as one
      // built in the cart, so the same Zap path can welcome them.
      ...(kind === "upgrade" ? { powercut_kits: "1" } : {}),
    };
    const origin = siteOrigin(req);
    const session = await stripe.checkout.sessions.create({
      ...CHECKOUT_DEFAULTS,
      line_items: items.map((i) => ({ price: SINGLES_PRICE_IDS[i.slug], quantity: i.quantity })),
      discounts: [{ coupon: coupon.id }],
      expires_at: expiresAt,
      metadata,
      payment_intent_data: { metadata },
      success_url: `${origin}/singles/thankyou?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/singles/thankyou?session_id=${offers.sessionId}`,
      ...(offers.email ? { customer_email: offers.email } : {}),
    });
    if (!session.url) throw new Error("Stripe did not return a checkout URL.");
    // Remember it before handing out the link, so it can't be used twice.
    await stripe.paymentIntents.update(offers.paymentIntent.id, {
      metadata: { [claimKey(kind)]: session.id },
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error(`Singles offer checkout error (${kind}):`, err);
    return fail("Something went wrong starting checkout. Please try again.", 502);
  }
}
