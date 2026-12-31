import { LogoMenu } from "@/app/components/sale/LogoMenu";
import type { Metadata } from "next";
import Stripe from "stripe";
import { Container } from "@/app/components/Container";
import { Section } from "@/app/components/Section";
import { siteCopy } from "@/content/siteCopy";
import {
  RECOVERY_STACK_PRICE_IDS,
  SINGLES_PRICE_IDS,
} from "@/app/singles/cart/priceCatalog";
import { PowerCutAddonOffer } from "@/app/components/sale/PowerCutAddonOffer";
import { addonEndsAtMs } from "@/app/lib/powerCutAddon";
import { fetchPowerCutOrder, nowMs } from "@/app/lib/powerCutOrder";
import { SinglesOffers } from "@/app/components/sale/SinglesOffers";
import { fetchSinglesOffers } from "@/app/lib/singlesOfferOrder";
import { getSalePhase } from "@/app/lib/salePhaseServer";
import { isEverydaySite } from "@/app/lib/sale";
import { SmsOptIn } from "@/app/components/SmsOptIn";
import { LegalLinks } from "@/app/components/LegalPage";
import {
  fetchCheckoutContact,
  isCompleteContact,
  phoneLast4,
} from "@/app/lib/smsOptIn";
import { RetaPreorderBadge, RetaShipNote } from "@/app/components/reta/RetaPreorderBadge";
import { InboxNotice } from "@/app/components/InboxNotice";
import {
  RETA_SHIP_DATE,
  isRetaPreorder,
  isRetaPriceId,
  retaShippingFor,
  retaShippingNote,
} from "@/app/lib/retaPreorder";

export const metadata: Metadata = {
  title: "Order Confirmed — Peak State Labs",
  description:
    "Your Peak State Labs singles order is confirmed. Lab-tested peptides leaving the lab within 24 hours.",
};

export const dynamic = "force-dynamic";

type OrderLine = {
  name: string;
  quantity: number;
  amountCents: number;
  isReta: boolean;
};

type OrderSummary = {
  lines: OrderLine[];
  subtotalCents: number;
  discountCents: number;
  discountLabel?: string;
  shippingCents: number;
  totalCents: number;
  currency: string;
  shippingName?: string;
  shippingLine1?: string;
  shippingLine2?: string;
  shippingCity?: string;
  shippingState?: string;
  shippingPostal?: string;
  shippingCountry?: string;
  email?: string;
  /** Full POWER CUT™ cycles in this order (built vial by vial in the cart). */
  kits: number;
};

const ALLOWED_PRICE_IDS = new Set<string>([
  ...Object.values(SINGLES_PRICE_IDS),
  ...Object.values(RECOVERY_STACK_PRICE_IDS),
]);

async function fetchOrder(sessionId: string): Promise<OrderSummary | null> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  try {
    const stripe = new Stripe(key);
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: [
        "line_items",
        "line_items.data.price",
        "collected_information",
        "total_details.breakdown",
      ],
    });

    if (session.mode !== "payment") return null;
    if (session.payment_status !== "paid" && session.status !== "complete") {
      return null;
    }

    const lineItems = session.line_items?.data ?? [];
    const lines: OrderLine[] = [];
    for (const li of lineItems) {
      const priceId =
        typeof li.price === "string" ? li.price : li.price?.id ?? "";
      // Only render items that came from the singles catalog. Anything else
      // means a session we didn't create — refuse to leak details.
      if (!ALLOWED_PRICE_IDS.has(priceId)) return null;
      lines.push({
        name: li.description ?? "Peak State Labs vial",
        quantity: li.quantity ?? 1,
        // Regular price before discounts, so each line matches the Stripe
        // receipt; the discount is shown as its own row below.
        amountCents: li.amount_subtotal ?? 0,
        isReta: isRetaPriceId(priceId),
      });
    }

    const discountCents = session.total_details?.amount_discount ?? 0;
    const discountLabel =
      discountCents > 0
        ? await discountName(stripe, session.total_details?.breakdown?.discounts)
        : undefined;

    const shipping = session.collected_information?.shipping_details;
    const address = shipping?.address;

    return {
      lines,
      subtotalCents: session.amount_subtotal ?? 0,
      discountCents,
      discountLabel,
      shippingCents:
        (session.total_details?.amount_shipping ?? 0) as number,
      totalCents: session.amount_total ?? 0,
      currency: (session.currency ?? "usd").toUpperCase(),
      shippingName: shipping?.name ?? undefined,
      shippingLine1: address?.line1 ?? undefined,
      shippingLine2: address?.line2 ?? undefined,
      shippingCity: address?.city ?? undefined,
      shippingState: address?.state ?? undefined,
      shippingPostal: address?.postal_code ?? undefined,
      shippingCountry: address?.country ?? undefined,
      email: session.customer_details?.email ?? undefined,
      kits: Number(session.metadata?.powercut_kits) || 0,
    };
  } catch (err) {
    console.error("singles/thankyou fetchOrder error:", err);
    return null;
  }
}

/**
 * Customer-facing name of the discount(s) on a session, e.g. "BULK10" or the
 * promo code they typed. Falls back to undefined (shown as "Discount") if
 * Stripe can't tell us.
 */
async function discountName(
  stripe: Stripe,
  discounts?: Stripe.Checkout.Session.TotalDetails.Breakdown.Discount[],
): Promise<string | undefined> {
  const names: string[] = [];
  for (const { discount } of discounts ?? []) {
    try {
      const promo = discount.promotion_code;
      if (promo) {
        const code =
          typeof promo === "string"
            ? (await stripe.promotionCodes.retrieve(promo)).code
            : promo.code;
        if (code) names.push(code);
        continue;
      }
      const coupon = discount.source?.coupon;
      if (coupon) {
        const c =
          typeof coupon === "string"
            ? await stripe.coupons.retrieve(coupon)
            : coupon;
        names.push(c.name || c.id);
      }
    } catch (err) {
      console.error("singles/thankyou discountName error:", err);
    }
  }
  return names.length ? names.join(", ") : undefined;
}

function formatUsd(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export default async function SinglesThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string; pc?: string }>;
}) {
  const { session_id, pc } = await searchParams;
  // The SMS contact is looked up on its own (no price allowlist), so sale
  // orders and any future pricing changes still get the customer's details.
  const [order, smsContact] = session_id
    ? await Promise.all([
        fetchOrder(session_id),
        fetchCheckoutContact(session_id, "singles"),
      ])
    : [null, null];
  const builtPowerCut = (order?.kits ?? 0) > 0;
  const powerCutOrder =
    builtPowerCut && session_id ? await fetchPowerCutOrder(session_id, "singles") : null;
  // Plain singles order: finish the POWER CUT™ for the difference, or add
  // anything they didn't buy at 30% off (20% if they've ordered before).
  const offers =
    order && !builtPowerCut && session_id && isEverydaySite(await getSalePhase())
      ? await fetchSinglesOffers(new Stripe(process.env.STRIPE_SECRET_KEY!), session_id, nowMs())
      : null;
  const firstName = order?.shippingName?.trim().split(/\s+/)[0];
  // Retatrutide is on pre-order: say how this order ships. POWER CUT™ add-on
  // orders (pc=1) go out with the kit, which ships on the Reta date.
  const retaShipping =
    order && isRetaPreorder() ? retaShippingFor(order.lines) : "none";
  const powerCutAddon = pc === "1" && isRetaPreorder();
  const shipNote = powerCutAddon
    ? `These ship with your POWER CUT\u2122 kit on ${RETA_SHIP_DATE}.`
    : retaShippingNote(retaShipping);

  return (
    <div className="min-h-screen bg-white text-[var(--primary)]">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-[var(--border)] glass">
        <Container className="flex h-16 items-center justify-between">
          <LogoMenu
            fallback={
              <a href="/" className="flex items-center gap-2 font-bold text-lg">
                <img
                  src="/logo.png"
                  alt="Peak State Labs Logo"
                  className="h-7 w-7 rounded-lg"
                />
                <span className="hidden sm:inline">{siteCopy.brand.name}</span>
              </a>
            }
          >
            <img
              src="/logo.png"
              alt="Peak State Labs Logo"
              className="h-7 w-7 rounded-lg"
            />
            <span className="hidden sm:inline">{siteCopy.brand.name}</span>
          </LogoMenu>
        </Container>
      </header>

      <main>
        {/* Hero */}
        <Section className="relative overflow-hidden gradient-hero !py-10 sm:!py-14">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -top-40 right-[-10%] h-96 w-96 rounded-full bg-[var(--accent)]/10 blur-3xl" />
            <div className="absolute top-1/2 left-[-10%] h-80 w-80 rounded-full bg-[var(--accent)]/5 blur-3xl" />
          </div>

          <Container className="relative">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/15 px-4 py-2 text-sm font-bold tracking-wider text-[var(--accent-dark)] animate-fade-in">
                <span className="h-2 w-2 rounded-full bg-[var(--accent)] animate-pulse-slow" />
                <span>ORDER CONFIRMED</span>
              </div>

              <h1 className="mt-6 text-balance text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight animate-fade-in-up">
                {firstName
                  ? `${firstName}, Your ${builtPowerCut ? "POWER CUT\u2122" : "Research Stack"} Is Locked In.`
                  : `Your ${builtPowerCut ? "POWER CUT\u2122" : "Research Stack"} Is Locked In.`}
              </h1>

              <p className="mt-6 text-lg sm:text-xl text-[var(--primary)]/70 animate-fade-in-up stagger-1">
                You&rsquo;ve chosen precision over guesswork. Lab-tested,
                99%+ purity compounds
                {shipNote ? "." : " — leaving the lab within 24 hours."}
              </p>

              {shipNote && (
                <RetaShipNote className="mt-5 mx-auto w-fit max-w-full text-left">
                  {shipNote}
                </RetaShipNote>
              )}

              {/* The two emails to expect, and to check spam */}
              <InboxNotice email={order?.email} className="mt-6 animate-fade-in-up stagger-2" />
            </div>
          </Container>
        </Section>

        {/* Built a POWER CUT™ in the cart: same 24-hour add-on offer */}
        {powerCutOrder && (
          <PowerCutAddonOffer
            sessionId={powerCutOrder.sessionId}
            source={powerCutOrder.source}
            kits={powerCutOrder.kits}
            quizExtra={powerCutOrder.quizExtra}
            endsAtMs={addonEndsAtMs(powerCutOrder.paidAtMs)}
            serverNowMs={nowMs()}
          />
        )}

        {offers && (
          <SinglesOffers
            sessionId={offers.sessionId}
            upgrade={offers.upgrade}
            extras={offers.extras}
            extrasPct={offers.extrasPct}
            endsAtMs={offers.endsAtMs}
            serverNowMs={nowMs()}
          />
        )}

        {/* SMS support opt-in — only when Stripe has name, email and phone */}
        {isCompleteContact(smsContact) && (
          <SmsOptIn
            source="singles"
            sessionId={smsContact.sessionId}
            phoneLast4={phoneLast4(smsContact.phone)}
            copy="Get product instructions, check-ins, and support by text."
          />
        )}

        {/* Order Summary */}
        {order && (
          <Section className="bg-white">
            <Container>
              <div className="max-w-2xl mx-auto">
                <div className="text-center mb-8">
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Order Summary
                  </h2>
                </div>

                <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-6 sm:p-8 shadow-sm">
                  <ul className="divide-y divide-[var(--border)]">
                    {order.lines.map((line, i) => (
                      <li
                        key={`${line.name}-${i}`}
                        className="py-4 flex items-start justify-between gap-4"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-[var(--primary)]">
                            {line.name}
                          </p>
                          <p className="text-sm text-[var(--primary)]/60">
                            Qty {line.quantity}
                          </p>
                          {line.isReta && retaShipping !== "none" && (
                            <RetaPreorderBadge size="xs" className="mt-1" />
                          )}
                        </div>
                        <p className="font-bold text-[var(--primary)] whitespace-nowrap">
                          {formatUsd(line.amountCents, order.currency)}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 pt-4 border-t border-[var(--border)] space-y-2 text-sm">
                    <div className="flex items-center justify-between text-[var(--primary)]/70">
                      <span>Subtotal</span>
                      <span>
                        {formatUsd(order.subtotalCents, order.currency)}
                      </span>
                    </div>
                    {order.discountCents > 0 && (
                      <div className="flex items-center justify-between text-[var(--primary)]/70">
                        <span>
                          {order.discountLabel
                            ? `Discount (${order.discountLabel})`
                            : "Discount"}
                        </span>
                        <span>
                          &minus;{formatUsd(order.discountCents, order.currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[var(--primary)]/70">
                      <span>Shipping</span>
                      <span>
                        {order.shippingCents > 0
                          ? formatUsd(order.shippingCents, order.currency)
                          : "Free"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-base font-bold text-[var(--primary)]">
                      <span>Total</span>
                      <span>
                        {formatUsd(order.totalCents, order.currency)}
                      </span>
                    </div>
                  </div>

                  {(order.shippingLine1 || order.shippingCity) && (
                    <div className="mt-6 pt-6 border-t border-[var(--border)]">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]/50">
                        Shipping to
                      </p>
                      <address className="mt-2 not-italic text-sm text-[var(--primary)]/80 leading-relaxed">
                        {order.shippingName && (
                          <>
                            {order.shippingName}
                            <br />
                          </>
                        )}
                        {order.shippingLine1}
                        {order.shippingLine2 ? (
                          <>
                            <br />
                            {order.shippingLine2}
                          </>
                        ) : null}
                        <br />
                        {[
                          order.shippingCity,
                          order.shippingState,
                          order.shippingPostal,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                        {order.shippingCountry
                          ? ` · ${order.shippingCountry}`
                          : ""}
                      </address>
                    </div>
                  )}
                </div>
              </div>
            </Container>
          </Section>
        )}

        {/* What Happens Next */}
        <Section className={order ? "bg-[var(--muted)]" : "bg-white"}>
          <Container>
            <div className="max-w-3xl mx-auto">
              <div className="text-center mb-12">
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                  What Happens Next
                </h2>
              </div>

              <div className="space-y-6">
                {[
                  powerCutAddon || retaShipping === "all-reta"
                    ? {
                        title: `Your Order Ships ${RETA_SHIP_DATE}.`,
                        body: "Your vials are packed and dispatched with tracking. You'll receive a shipping notification the moment they leave the lab. International orders add standard customs transit on top of that.",
                      }
                    : retaShipping === "split"
                      ? {
                          title: "Your Order Ships in 2 Packages.",
                          body: `Everything except Retatrutide ships within 24 hours; your Retatrutide follows on ${RETA_SHIP_DATE}. Both ship free with tracking, and you'll get a shipping notification for each.`,
                        }
                      : {
                          title: "Your Compounds Ship Within 24 Hours.",
                          body: "Your vials are pulled, packed, and dispatched with tracking. You'll receive a shipping notification the moment they leave the lab. International orders add standard customs transit on top of that.",
                        },
                  {
                    title: "Run the Protocol With Precision.",
                    body: "The compound is one variable. Dose, timing, and sequence are the others. Treat them with the same rigor as the vial itself.",
                  },
                  ...(builtPowerCut
                    ? [
                        {
                          title: "Book Your Coaching Call.",
                          body: "Your POWER CUT\u2122 includes 1-on-1 coaching. Join the private community below, then book your first call from the community dashboard.",
                        },
                      ]
                    : []),
                ].map((item, index) => (
                  <div
                    key={item.title}
                    className={`p-6 sm:p-8 rounded-2xl bg-white border border-[var(--border)] shadow-sm card-hover animate-fade-in-up stagger-${
                      index + 1
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <span className="flex-shrink-0 inline-flex items-center justify-center w-12 h-12 rounded-full bg-[var(--accent)] text-[var(--primary)] font-bold text-lg">
                        {index + 1}
                      </span>
                      <div>
                        <h3 className="font-bold text-xl text-[var(--primary)]">
                          {item.title}
                        </h3>
                        <p className="mt-2 text-base text-[var(--primary)]/80 leading-relaxed">
                          {item.body}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Container>
        </Section>

        {/* Community */}
        <Section className="bg-[var(--primary)] text-white">
          <Container>
            <div className="max-w-3xl mx-auto text-center">
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                Run With People Who Know These Compounds.
              </h2>
              <p className="mt-6 text-lg text-white/80 leading-relaxed">
                Inside the private Peak State Labs community you&rsquo;ll
                find dosing wisdom, real protocols, and direct answers
                from operators running these same compounds — plus the
                team that ships them.
              </p>
              <a
                href="https://www.skool.com/peak-state-labs-7241/about"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-accent inline-flex h-14 items-center justify-center gap-2 rounded-2xl px-8 text-base sm:text-lg font-extrabold uppercase tracking-wide mt-10 shadow-2xl ring-4 ring-[var(--accent)]/30"
              >
                Join the Community
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={3}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M17 8l4 4m0 0l-4 4m4-4H3"
                  />
                </svg>
              </a>
            </div>
          </Container>
        </Section>

        {/* Soft cross-sell to POWER CUT — not for someone who just bought one, or has the
            upgrade offer above */}
        {!builtPowerCut && !offers?.upgrade && (
        <Section className="bg-white">
          <Container>
            <div className="max-w-3xl mx-auto text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-dark)]">
                Most Customers Don&rsquo;t Run These Alone
              </p>
              <h2 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight">
                A Single Compound Is a Tool. The System Is the Result.
              </h2>
              <p className="mt-6 text-lg text-[var(--primary)]/70 leading-relaxed">
                On its own, each compound plays a role. Combined and
                sequenced correctly — inside the POWER CUT
                <span className="text-[0.6em] align-super">™</span> system
                — the outcomes stack faster and more predictably.
              </p>

              <a
                href="/"
                className="mt-8 inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-[var(--primary)] px-8 text-base sm:text-lg font-semibold text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white transition-colors"
              >
                See the Full POWER CUT
                <span className="text-[0.7em] align-super">™</span> System
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M17 8l4 4m0 0l-4 4m4-4H3"
                  />
                </svg>
              </a>
            </div>
          </Container>
        </Section>
        )}

        {/* Support */}
        <Section className="bg-gradient-to-br from-[var(--muted)] to-[var(--accent)]/10">
          <Container>
            <div className="max-w-2xl mx-auto text-center">
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                Need support?
              </h2>
              <p className="mt-6 text-lg text-[var(--primary)]/80 leading-relaxed">
                Order questions, shipping questions, or anything else —
                we&rsquo;re here.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
                <a
                  href="tel:3135959239"
                  className="btn-primary inline-flex h-14 items-center justify-center rounded-2xl px-8 text-base sm:text-lg font-semibold whitespace-nowrap"
                >
                  Call: 313-595-9239
                </a>
                <a
                  href="mailto:drew@peakstate.shop"
                  className="inline-flex h-14 items-center justify-center rounded-2xl border-2 border-[var(--border)] bg-white px-8 text-base sm:text-lg font-semibold text-[var(--primary)] transition-all hover:border-[var(--accent)] hover:bg-[var(--muted)] whitespace-nowrap"
                >
                  Email Support
                </a>
              </div>
              <p className="mt-6 text-sm text-[var(--primary)]/60">
                drew@peakstate.shop
              </p>
            </div>
          </Container>
        </Section>
      </main>

      {/* Footer */}
      <footer className="bg-[var(--primary)] text-white">
        <Container className="py-12">
          <div className="text-center pb-8 border-b border-white/10">
            <p className="text-sm text-white/60">
              {siteCopy.footer.productDisclaimer}
            </p>
          </div>
          <div className="py-8 border-b border-white/10">
            <div className="flex items-center justify-center">
              <a href="/" className="flex items-center gap-2 font-bold text-lg">
                <img
                  src="/logo.png"
                  alt="Peak State Labs Logo"
                  className="h-7 w-7 rounded-lg"
                />
                <span>{siteCopy.brand.name}</span>
              </a>
            </div>
          </div>
          <div className="pt-8">
            <p className="text-xs text-white/50 leading-relaxed max-w-4xl mx-auto text-center">
              {siteCopy.footer.disclaimer}
            </p>
            <LegalLinks />
            <p className="text-xs text-white/40 text-center mt-6">
              &copy; {new Date().getFullYear()} {siteCopy.footer.copyrightName}.
              All rights reserved.
            </p>
          </div>
        </Container>
      </footer>
    </div>
  );
}
