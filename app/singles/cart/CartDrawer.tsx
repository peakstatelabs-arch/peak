"use client";

import { useCallback, useEffect, useState } from "react";
import { formatUsd, useCart, type CartLine } from "./CartContext";
import { fourPayments } from "@/app/lib/money";
import {
  bulkTierForQty,
  maxSameProductQty,
  nextBulkTier,
} from "@/app/lib/bulkDiscount";
import { SALE_NAME, nextStepAction, priceCart, type NextStep } from "@/app/lib/sale";
import { SaleCountdown } from "@/app/components/SaleUrgency";
import { useSaleStatus } from "@/app/lib/useSaleStatus";
import posthog from "posthog-js";
import { CrossSellStrip } from "./CrossSellStrip";
import { createPortal } from "react-dom";
import { PowerCutKitNote, cartKitNudge } from "./PowerCutKitNote";
import { MemberCartOffer } from "./MemberCartOffer";
import { MemberSignupModal } from "@/app/components/member/MemberSignupModal";
import { useIsMember } from "@/app/components/member/memberState";
import { readClientContact } from "@/app/lib/clientContact";
import { CART_CROSSSELL_SLUGS } from "./crossSell";
import { isStackPriceId } from "./priceCatalog";
import { useOnPageRestore } from "@/app/lib/useOnPageRestore";
import { rememberRegularSite } from "@/app/lib/regularSite";
import { RETA_SHIP_DATE, isRetaPreorder, isRetaPriceId } from "@/app/lib/retaPreorder";

export function CartDrawer() {
  const {
    lines: allLines,
    hydrated,
    isOpen,
    closeCart,
    setQuantity,
    removeItem,
    subtotalCents,
    itemCount,
  } = useCart();
  // Only render lines after client-side rehydration. Server rendered with
  // an empty cart; we must match that on the first client paint to avoid
  // hydration mismatches, then swap in the real state.
  // Retatrutide is on pre-order until it ships: mark it however it was added
  // (stack pages, build-your-own, old carts), so the split notice is right.
  const lines = (hydrated ? allLines : []).map((l) =>
    isRetaPreorder() && isRetaPriceId(l.priceId)
      ? { ...l, preorder: true, shipsBy: RETA_SHIP_DATE }
      : l,
  );
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [joining, setJoining] = useState(false);
  const closeJoin = useCallback(() => setJoining(false), [setJoining]);
  // Tapping Back from Stripe restores this page as it was left: unlock the
  // Checkout button so they can try again.
  useOnPageRestore(useCallback(() => setSubmitting(false), []));

  // When the cart mixes in-stock vials with pre-orders, the order ships in
  // two waves: in-stock now, pre-orders on their release date. Surface that
  // split explicitly so it's never a surprise after checkout.
  const inStockLines = lines.filter((l) => !l.preorder);
  const preorderLines = lines.filter((l) => l.preorder);
  const isSplitShipment = inStockLines.length > 0 && preorderLines.length > 0;

  // Cart pricing — the same priceCart() the checkout route's rules mirror, so
  // the preview and Stripe agree. During the sale every vial counts toward
  // the ladder; otherwise the normal bulk tier applies. Stacks stay outside.
  const sale = useSaleStatus();
  // Everyday site: the bulk tiers count total vials of any mix.
  const everyday = sale.phase === "new";
  const isMember = useIsMember();
  const member = everyday && isMember;
  const priced = priceCart(lines, sale.live, everyday, member);
  // What a free account changes on this exact cart (either way round).
  const otherPrice = everyday ? priceCart(lines, false, true, !member).totalCents : priced.totalCents;
  const memberSaves = Math.abs(otherPrice - priced.totalCents);
  const discountableLines = lines.filter((l) => !isStackPriceId(l.priceId));
  const bulkMaxQty = maxSameProductQty(discountableLines);
  const bulkActive = sale.live
    ? false
    : everyday
      ? priced.pct > 0
      : bulkTierForQty(bulkMaxQty) !== null;
  const tierUp = sale.live || everyday ? null : nextBulkTier(bulkMaxQty);
  const bulkNext: NextStep | null = tierUp
    ? { pct: tierUp.pct, addVials: tierUp.minQty - bulkMaxQty }
    : everyday
      ? priced.next
      : null;
  // POWER CUT™ built vial by vial: matched price, and a nudge to complete one.
  const kit = priced.kit;
  const kitNudge = everyday ? cartKitNudge(lines, member) : null;
  // With a kit the lines have different discounts, so show the overall one.
  const discountPct = kit
    ? Math.round((priced.discountCents / priced.subtotalCents) * 100)
    : priced.pct;
  const discountCents = priced.discountCents;
  const estimatedTotalCents = priced.totalCents;
  // The line closest to the next tier — the one we nudge them to add to.
  const topLine = discountableLines.reduce<CartLine | null>(
    (best, l) => (best && best.quantity >= l.quantity ? best : l),
    null,
  );
  const addForNext = bulkNext?.addVials ?? 0;

  useEffect(() => {
    // The join popup on top handles Escape and the scroll lock itself.
    if (!isOpen || joining) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, joining, closeCart]);

  async function handleCheckout() {
    setCheckoutError(null);
    if (lines.length === 0) return;
    setSubmitting(true);
    // Buying counts as a choice: next visit, "/" is the regular home page.
    if (everyday) rememberRegularSite();
    try {
      posthog.capture(
        "cart_checkout",
        {
          member,
          member_saves_cents: member ? memberSaves : 0,
          vials: priced.saleVials,
          kits: kit?.kits ?? 0,
          total_cents: priced.totalCents,
        },
        { send_instantly: true },
      );
    } catch {
      // never block checkout
    }
    if (kit) {
      try {
        posthog.capture(
          "powercut_built_checkout",
          { kits: kit.kits, extra_vials: kit.extraVials, total_cents: priced.totalCents },
          { send_instantly: true },
        );
      } catch {
        // never block checkout
      }
    }
    try {
      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((l) => ({
            priceId: l.priceId,
            quantity: l.quantity,
          })),
          // Member prices: the server applies the same rule from this.
          ...(member ? { memberEmail: readClientContact().email } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        setCheckoutError(
          data.error || "Something went wrong starting checkout. Please try again.",
        );
        setSubmitting(false);
        return;
      }
      window.location.assign(data.url);
    } catch {
      setCheckoutError(
        "Network error starting checkout. Please try again in a moment.",
      );
      setSubmitting(false);
    }
  }

  return (
    <div
      className={`fixed inset-0 z-[100] ${isOpen ? "" : "pointer-events-none"}`}
      aria-hidden={!isOpen}
    >
      <div
        className={`absolute inset-0 bg-black/50 transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "opacity-0"
        }`}
        onClick={closeCart}
      />

      <aside
        data-cart-panel
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className={`absolute right-0 top-0 h-full w-full sm:max-w-md bg-white shadow-2xl flex flex-col transition-transform duration-300 ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[var(--border)]">
          <div>
            <h2 className="text-lg font-bold text-[var(--primary)]">Your Cart</h2>
            <p className="text-xs text-[var(--primary)]/60">
              {itemCount === 0
                ? "No items yet"
                : `${itemCount} item${itemCount === 1 ? "" : "s"}`}
            </p>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close cart"
            className="p-2 rounded-lg hover:bg-[var(--muted)] transition-colors"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
          {lines.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-[var(--primary)]/60">
              <svg
                className="w-12 h-12 mb-3"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"
                />
              </svg>
              <p className="text-sm">Your cart is empty.</p>
              <button
                type="button"
                onClick={closeCart}
                className="mt-4 text-sm font-semibold text-[var(--primary)] underline underline-offset-4"
              >
                Continue browsing
              </button>
            </div>
          ) : (
            <>
              <ul className="flex flex-col gap-4">
                {lines.map((line, i) => (
                  <CartLineRow
                    key={line.priceId}
                    line={line}
                    saleCents={
                      discountPct > 0 && !isStackPriceId(line.priceId)
                        ? priced.lineCents[i]
                        : null
                    }
                    onQtyChange={(q) => setQuantity(line.priceId, q)}
                    onRemove={() => removeItem(line.priceId)}
                  />
                ))}
              </ul>
              <CrossSellStrip slugs={CART_CROSSSELL_SLUGS} variant="cart" />
            </>
          )}
        </div>

        {lines.length > 0 && (
          <footer className="border-t border-[var(--border)] px-4 sm:px-6 py-3 sm:py-5 space-y-2.5 sm:space-y-4 bg-[var(--muted)]">
            {isSplitShipment && (
              <SplitShipmentNotice
                inStockLines={inStockLines}
                preorderLines={preorderLines}
              />
            )}

            {sale.live && discountableLines.length > 0 && (
              <SaleCartNote
                saleName={SALE_NAME[sale.phase]}
                pct={discountPct}
                savingsCents={discountCents}
                next={priced.next}
              />
            )}

            <PowerCutKitNote kit={kit} nudge={kitNudge} totalCents={estimatedTotalCents} />

            {/* The POWER CUT™ note replaces the vial-count one: one message at a time. */}
            {!kit && !kitNudge && (bulkActive || bulkNext) && discountableLines.length > 0 && (
              <BulkNudge
                active={bulkActive}
                pct={discountPct}
                nextPct={bulkNext?.pct ?? 0}
                addForNext={addForNext}
                productName={everyday ? undefined : topLine?.name}
                anyMix={everyday}
                scope={priced.hasStackLines ? "your other vials" : "the whole cart"}
              />
            )}

            {everyday && !member && memberSaves > 0 && (
              <MemberCartOffer
                memberCents={otherPrice}
                saveCents={memberSaves}
                visible={isOpen}
                onJoin={() => setJoining(true)}
              />
            )}
            {member && memberSaves > 0 && (
              <p className="text-sm font-bold text-[var(--accent-dark)]">
                ✓ Member price applied. You save an extra {formatUsd(memberSaves)}.
              </p>
            )}

            {discountCents > 0 ? (
              <div className="space-y-1.5">
                {/* Phones: one compact total row */}
                <div className="flex items-center justify-between sm:hidden">
                  <span className="text-sm font-semibold text-[var(--primary)]/70">
                    Total{" "}
                    <span className="font-bold text-[var(--accent-dark)]">
                      ({discountPct}% off)
                    </span>
                  </span>
                  <span className="tabular-nums">
                    <span className="was-price mr-2 text-base font-bold line-through">
                      {formatUsd(subtotalCents)}
                    </span>
                    <span className="text-xl font-bold text-[var(--primary)]">
                      {formatUsd(estimatedTotalCents)}
                    </span>
                  </span>
                </div>
                <div className="hidden sm:flex items-center justify-between text-sm">
                  <span className="font-semibold text-[var(--primary)]/70">
                    Subtotal
                  </span>
                  <span className="font-semibold text-[var(--primary)]/70">
                    {formatUsd(subtotalCents)}
                  </span>
                </div>
                <div className="hidden sm:flex items-center justify-between text-sm">
                  <span className="font-semibold text-[var(--accent-dark)]">
                    {sale.live
                      ? `${SALE_NAME[sale.phase]} sale (${discountPct}% off)`
                      : kit
                        ? `POWER CUT\u2122 price (${discountPct}% off)`
                      : member
                        ? `Member price (${discountPct}% off)`
                      : everyday
                        ? `Stack discount (${discountPct}% off)`
                        : `Bulk discount (${discountPct}% off)`}
                  </span>
                  <span className="font-bold text-[var(--accent-dark)]">
                    −{formatUsd(discountCents)}
                  </span>
                </div>
                <div className="hidden sm:flex items-center justify-between pt-1">
                  <span className="text-sm font-semibold text-[var(--primary)]/70">
                    Estimated total
                  </span>
                  <span className="text-2xl font-bold text-[var(--primary)]">
                    {formatUsd(estimatedTotalCents)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--primary)]/70">
                  Subtotal
                </span>
                <span className="text-2xl font-bold text-[var(--primary)]">
                  {formatUsd(subtotalCents)}
                </span>
              </div>
            )}
            <p className="-mt-1 text-right text-xs text-[var(--primary)]/65">
              or 4 interest-free payments of{" "}
              <span className="font-bold text-[var(--primary)]">
                {fourPayments(estimatedTotalCents)}
              </span>{" "}
              with Klarna or Afterpay
            </p>
            <p className="hidden sm:block text-xs text-[var(--primary)]/55">
              {sale.live && discountCents > 0
                ? "Free shipping. Sale pricing applies automatically and can\u2019t be combined with other codes."
                : priced.hasStackLines
                  ? "Free shipping. Stack pricing is already discounted and can\u2019t be combined with codes."
                  : kit
                    ? "Free shipping. POWER CUT\u2122 price applied automatically and can\u2019t be combined with codes."
                    : bulkActive
                      ? "Free shipping. Discount applied automatically at checkout."
                      : "Free shipping."}
            </p>
            {checkoutError && (
              <p className="text-sm text-red-600 font-medium">{checkoutError}</p>
            )}
            <button
              type="button"
              onClick={handleCheckout}
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[var(--primary)] text-base font-bold py-3 sm:py-3.5 px-6 hover:bg-[var(--accent-dark)] hover:text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <svg
                    className="w-5 h-5 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="3"
                      opacity="0.25"
                    />
                    <path
                      d="M22 12a10 10 0 00-10-10"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                  Redirecting…
                </>
              ) : (
                <>
                  Checkout
                  <svg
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
                </>
              )}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[var(--primary)]/55">
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
              Secure checkout by Stripe
              <span className="sm:hidden">· Free shipping</span>
            </p>
          </footer>
        )}
      </aside>
      {/* On <body>, above the cart. Joining drops the prices right here. */}
      {joining &&
        createPortal(
          <MemberSignupModal open onClose={closeJoin} onJoined={closeJoin} page="cart" />,
          document.body,
        )}
    </div>
  );
}

function lineLabel(line: CartLine): string {
  return line.quantity > 1 ? `${line.name} ×${line.quantity}` : line.name;
}

/** Sale savings, deadline, and a nudge to the next ladder step. */
function SaleCartNote({
  saleName,
  pct,
  savingsCents,
  next,
}: {
  saleName: string;
  pct: number;
  savingsCents: number;
  next: NextStep | null;
}) {
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 sm:px-4 sm:py-3">
      {pct > 0 ? (
        <p className="flex items-center gap-2 text-sm font-bold text-emerald-700">
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={3}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          {pct}% off unlocked — you&rsquo;re saving {formatUsd(savingsCents)}
        </p>
      ) : (
        <p className="text-sm font-bold text-[var(--primary)]">
          {saleName} sale: 1 vial 20% off, up to 40% off with 4+ vials
        </p>
      )}
      {next && (
        <p className="mt-0.5 sm:mt-1 text-xs font-semibold text-[var(--primary)]/80">
          {nextStepAction(next)} to unlock{" "}
          <span className="font-extrabold text-emerald-700">{next.pct}% off</span>{" "}
          your whole cart.
        </p>
      )}
      <p className="hidden sm:block mt-1 text-xs text-[var(--primary)]/65">
        {saleName} pricing ends in{" "}
        <SaleCountdown className="text-[var(--primary)]" />
      </p>
    </div>
  );
}

function BulkNudge({
  active,
  pct,
  nextPct,
  addForNext,
  productName,
  scope,
  anyMix = false,
}: {
  /** Everyday site: any vials count toward the tier. */
  anyMix?: boolean;
  active: boolean;
  pct: number;
  nextPct: number;
  addForNext: number;
  productName?: string;
  /** What the discount covers — stacks are excluded from it. */
  scope: string;
}) {
  const hasNext = nextPct > 0 && addForNext > 0;
  const moreLabel = anyMix
    ? nextStepAction({ pct: nextPct, addVials: addForNext })
    : productName && addForNext === 1
      ? `Add 1 more ${productName}`
      : `Add ${addForNext} more of one product`;

  return (
    <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-3">
      {active ? (
        <p className="flex items-center gap-2 text-sm font-bold text-[var(--accent-dark)]">
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={3}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          {pct}% off unlocked
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm font-bold text-[var(--primary)]">
          <svg
            className="w-4 h-4 flex-shrink-0 text-[var(--accent-dark)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13 10V3L4 14h7v7l9-11h-7z"
            />
          </svg>
          {anyMix ? "Stack more vials, save more" : "Buy more of one product, save more"}
        </p>
      )}
      {hasNext ? (
        <p className="mt-1 text-xs text-[var(--primary)]/70">
          {moreLabel} to {active ? "reach" : "unlock"}{" "}
          <span className="font-bold text-[var(--accent-dark)]">
            {nextPct}% off
          </span>{" "}
          {scope}.
        </p>
      ) : (
        <p className="mt-1 text-xs text-[var(--primary)]/70">
          That&rsquo;s the biggest discount — applied to {scope}.
        </p>
      )}
    </div>
  );
}

function SplitShipmentNotice({
  inStockLines,
  preorderLines,
}: {
  inStockLines: CartLine[];
  preorderLines: CartLine[];
}) {
  // Group pre-orders by ship date so each wave lists the right vials, even if
  // future pre-orders carry different release dates.
  const byDate = new Map<string, CartLine[]>();
  for (const line of preorderLines) {
    const key = line.shipsBy ?? "when ready";
    const group = byDate.get(key);
    if (group) group.push(line);
    else byDate.set(key, [line]);
  }

  return (
    <div className="reta-preorder rounded-xl px-3.5 py-2.5">
      <p className="text-xs font-bold uppercase tracking-wider">
        Ships in 2 packages · both free
      </p>
      <ul className="mt-1.5 space-y-1">
        <li className="flex gap-2 text-xs">
          <span className="font-bold whitespace-nowrap">Now:</span>
          <span className="opacity-90">{inStockLines.map(lineLabel).join(", ")}</span>
        </li>
        {Array.from(byDate.entries()).map(([date, group]) => (
          <li key={date} className="flex gap-2 text-xs">
            <span className="font-bold whitespace-nowrap">{date}:</span>
            <span className="opacity-90">{group.map(lineLabel).join(", ")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CartLineRow({
  line,
  saleCents,
  onQtyChange,
  onRemove,
}: {
  line: CartLine;
  /** Fixed sale total for this line, or null when it's at list price. */
  saleCents: number | null;
  onQtyChange: (q: number) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex gap-4 items-start rounded-2xl border border-[var(--border)] bg-white p-3">
      <div className="w-20 h-20 rounded-xl bg-[var(--muted)] border border-[var(--border)] flex items-center justify-center overflow-hidden flex-shrink-0">
        {line.image ? (
          <img
            src={line.image}
            alt={line.name}
            className="w-full h-full object-contain"
          />
        ) : (
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary)]/40 px-2 text-center">
            {line.name}
          </span>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-[var(--primary)] truncate">
              {line.name}
            </p>
            <p className="text-xs text-[var(--primary)]/60">{line.dose}</p>
            {line.preorder && (
              <span className="reta-preorder mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                Pre-order
                {line.shipsBy ? ` · Ships ${line.shipsBy}` : ""}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${line.name}`}
            className="text-[var(--primary)]/40 hover:text-red-600 transition-colors p-1 -m-1"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
              />
            </svg>
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-white">
            <button
              type="button"
              onClick={() => onQtyChange(line.quantity - 1)}
              aria-label={`Decrease quantity of ${line.name}`}
              className="w-8 h-8 flex items-center justify-center text-[var(--primary)] hover:bg-[var(--muted)] transition-colors rounded-l-lg"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 12h-15"
                />
              </svg>
            </button>
            <span
              aria-live="polite"
              className="w-8 text-center text-sm font-semibold text-[var(--primary)]"
            >
              {line.quantity}
            </span>
            <button
              type="button"
              onClick={() => onQtyChange(line.quantity + 1)}
              aria-label={`Increase quantity of ${line.name}`}
              className="w-8 h-8 flex items-center justify-center text-[var(--primary)] hover:bg-[var(--muted)] transition-colors rounded-r-lg"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 4.5v15m7.5-7.5h-15"
                />
              </svg>
            </button>
          </div>
          {saleCents !== null ? (
            <div className="text-right">
              <p className="font-bold text-[var(--primary)]">
                <span className="was-price mr-1.5 text-sm font-bold line-through">
                  {formatUsd(line.unitPriceCents * line.quantity)}
                </span>
                {formatUsd(saleCents)}
              </p>
              <p className="text-[11px] font-bold text-emerald-700">
                {Math.round((1 - saleCents / (line.unitPriceCents * line.quantity)) * 100)}% off · Save{" "}
                {formatUsd(line.unitPriceCents * line.quantity - saleCents)}
              </p>
            </div>
          ) : (
            <p className="font-bold text-[var(--primary)]">
              {formatUsd(line.unitPriceCents * line.quantity)}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}
