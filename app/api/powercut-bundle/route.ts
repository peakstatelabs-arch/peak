import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { isAddonKey } from "@/app/lib/bfStacks";
import { kitCheckoutParams } from "@/app/lib/kitCheckout";
import {
  BUNDLE_EXTRA_PCT,
  bundleExtra,
  bundleLines,
  type BundleTier,
} from "@/app/lib/powerCutBundle";
import { PREVIEW_COOKIE, isEverydaySite, resolveSalePhase } from "@/app/lib/sale";
import { CHECKOUT_DEFAULTS, siteOrigin } from "@/app/lib/singlesCheckout";

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * One checkout for a quiz result: the POWER CUT™ plus the product for their
 * extra goal. The browser only names the size and the goal; the products,
 * quantities and price are decided here.
 */
export async function POST(req: NextRequest) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return fail("Checkout is not configured.", 500);

  let body: { tier?: unknown; addon?: unknown; referral?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return fail("Invalid JSON body.", 400);
  }
  const extra = isAddonKey(body.addon) ? bundleExtra(body.addon) : null;
  if (!extra || (body.tier !== 1 && body.tier !== 2 && body.tier !== 3)) {
    return fail("Unknown stack.", 400);
  }
  const tier: BundleTier = body.tier;

  const nowMs = Date.now();
  const phase = resolveSalePhase(
    nowMs,
    req.cookies.get(PREVIEW_COOKIE)?.value,
    process.env.SALE_PREVIEW_SECRET,
  );
  if (!isEverydaySite(phase)) {
    return fail("This price has changed. Please refresh the page.", 409);
  }

  // Affiliate credit (Rewardful): Stripe rejects a blank reference, and
  // Rewardful needs a Stripe customer to attach the referral to.
  const referral =
    typeof body.referral === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(body.referral)
      ? body.referral
      : null;

  try {
    const stripe = new Stripe(key);
    const lines = bundleLines(tier, extra.slug);
    const origin = siteOrigin(req);
    const session = await stripe.checkout.sessions.create({
      ...CHECKOUT_DEFAULTS,
      line_items: lines.map((l) => ({ price: l.priceId, quantity: l.quantity })),
      ...(await kitCheckoutParams(stripe, lines, {
        nowMs,
        extrasPct: BUNDLE_EXTRA_PCT,
        metadata: { powercut_quiz_extra: extra.slug },
      })),
      ...(referral
        ? { client_reference_id: referral, customer_creation: "always" as const }
        : {}),
      success_url: `${origin}/singles/thankyou?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/getpowercut?quiz=1&tier=${tier}&addon=${body.addon}`,
    });
    if (!session.url) throw new Error("Stripe did not return a checkout URL.");
    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("POWER CUT bundle checkout error:", err);
    return fail("Something went wrong starting checkout. Please try again.", 502);
  }
}
