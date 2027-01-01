"use client";

import { useState } from "react";
import { useCart } from "@/app/singles/cart/CartContext";
import { CrossSellStrip } from "@/app/singles/cart/CrossSellStrip";
import { formatUsd, fourPayments } from "@/app/lib/money";
import { everydayNextStep, nextSaleStep, nextStepAction, pctOff, SALE_NAME } from "@/app/lib/sale";
import { useSaleStatus, type SaleStatus } from "@/app/lib/useSaleStatus";
import { pingCartEvent, trackAddToCartInPostHog } from "@/app/lib/trackAddToCart";
import { RetaPreorderBadge } from "@/app/components/reta/RetaPreorderBadge";
import { RETA_SHIP_DATE, isRetaPreorder } from "@/app/lib/retaPreorder";
import {
  ADDONS,
  SHORT_NAME,
  STACKS,
  addonProducts,
  linesFor,
  priceLines,
  supplyFor,
  product,
  type AddonKey,
  type Line,
  type StackSlug,
} from "@/app/lib/bfStacks";
import { useIsMember } from "@/app/components/member/memberState";
import { useMembersGate } from "./MembersGate";

/** Short product names for the "Add SHRED + …" button (real product names). */
const CTA_NAME: Record<string, string> = {
  retatrutide: "Retatrutide",
  "cjc-ipamorelin": "CJC/IPA",
  "bpc-tb500": "BPC/TB",
  "ghk-cu": "GHK-Cu",
  kpv: "KPV",
  nad: "NAD+",
};

export function StackBuyBox({
  slug,
  initialSets,
  addon,
  fromQuiz,
  initialSale,
}: {
  slug: StackSlug;
  initialSets: number | null;
  addon: AddonKey | null;
  fromQuiz: boolean;
  initialSale: SaleStatus;
}) {
  const stack = STACKS[slug];
  const sale = useSaleStatus(initialSale);
  // Everyday site: regular prices with the everyday 10/15/20% stack discount.
  const everyday = sale.phase === "new";
  const pricing = everyday ? sale.phase : sale.live;
  const isMember = useIsMember();
  const member = everyday && isMember;
  const { addItem, openCart } = useCart();
  const { guard, modal } = useMembersGate(`stack_${slug}`);

  const recommended =
    initialSets && stack.sizes.some((s) => s.sets === initialSets)
      ? initialSets
      : null;
  const [sets, setSets] = useState(recommended ?? stack.defaultSets);
  const extra = addon ? addonProducts(addon, stack.items) : [];
  const [withAddon, setWithAddon] = useState(extra.length > 0);

  const size = stack.sizes.find((s) => s.sets === sets) ?? stack.sizes[0];
  const lines: Line[] = linesFor(stack.items, sets, withAddon ? extra : []);
  const total = priceLines(lines, pricing, member);
  const next = sale.live
    ? nextSaleStep(lines.map((l) => ({ priceId: product(l.slug).priceId, quantity: l.quantity })))
    : everyday
      ? everydayNextStep(total.vials, member)
      : null;
  // What the add-on really costs: the order with it minus the order without
  // it (adding vials can also raise the discount on the rest of the stack).
  const without = priceLines(linesFor(stack.items, sets), pricing, member);
  const withExtra = priceLines(linesFor(stack.items, sets, extra), pricing, member);
  const addonFull = priceLines(linesFor([], sets, extra), false).full;
  const addsCents = withExtra.price - without.price;
  const isSingleProduct = stack.items.length === 1;

  function addToCart() {
    for (const l of lines) {
      const p = product(l.slug);
      addItem(
        {
          slug: p.slug,
          priceId: p.priceId,
          name: p.name,
          dose: p.dose,
          unitPriceCents: p.priceCents,
          image: p.image,
        },
        l.quantity,
      );
      trackAddToCartInPostHog({
        funnel: `bf_${slug}`,
        product_slug: p.slug,
        product_name: p.name,
        price_id: p.priceId,
        dose: p.dose,
        unit_price_cents: p.priceCents,
        quantity: l.quantity,
      });
    }
    // Zapier abandoned-cart ping: one per click, for the whole stack.
    pingCartEvent({
      // "singles" = the Zap's Singles abandoned-cart path (same email).
      funnel: "singles",
      source: `stack_${slug}`,
      product: `${stack.name} stack`,
      product_slug: slug,
      product_name: `${stack.name} stack (${sets}×)`,
      items: lines.map((l) => `${l.quantity}× ${product(l.slug).name}`).join(", "),
      quantity: total.vials,
      unit_price_cents: total.price,
      price: formatUsd(total.price),
    });
    openCart();
  }

  return (
    <div className="grid gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-10 lg:items-start">
      {modal}
      <div className="order-1 lg:col-start-1 lg:row-start-1">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/15 px-4 py-2 text-sm font-bold tracking-wider text-[var(--accent-dark)]">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)] animate-pulse-slow" />
          <span>{everyday ? "STACK & SAVE" : `${SALE_NAME[sale.phase].toUpperCase()} PRICING`}</span>
        </div>
        {stack.items.includes("retatrutide") && (
          <RetaPreorderBadge size="md" className="ml-2 align-middle" />
        )}
        <h2 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight">
          {fromQuiz ? `Your ${stack.name} Stack` : `The ${stack.name} Stack`}
        </h2>
        <p className="mt-3 text-base sm:text-lg text-[var(--primary)]/75 leading-relaxed">
          {stack.items.map((i) => SHORT_NAME[i]).join(" + ")}. Every vial in
          your cart counts toward your discount:{" "}
          {everyday
            ? member
              ? "1 vial 10% off, 2 vials 15%, 3 vials 20%, 4+ vials 25% with your member prices."
              : "2 vials 10% off, 3 vials 15%, 4+ vials 20%."
            : "1 vial 20% off, 2 vials 30%, 3 vials 35%, 4+ vials 40%."}
        </p>
      </div>

      <div className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-[calc(6rem+var(--sale-bar-h,0px))]">
        <div className="rounded-3xl border border-[var(--border)] bg-white p-5 sm:p-6 shadow-sm">
          {fromQuiz && (
            <div className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm font-bold text-emerald-700">
              <span aria-hidden="true">✓</span> Built from your answers
            </div>
          )}

          <div className={`grid gap-3 ${stack.sizes.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            {stack.sizes.map((s) => {
              const p = priceLines(linesFor(stack.items, s.sets), pricing, member);
              const active = s.sets === sets;
              const badge =
                recommended === s.sets
                  ? "Your stack"
                  : !recommended && s.sets === stack.defaultSets
                    ? "Most popular"
                    : null;
              return (
                <button
                  key={s.sets}
                  type="button"
                  onClick={() => setSets(s.sets)}
                  aria-pressed={active}
                  className={`relative flex items-center justify-between gap-3 rounded-2xl border-2 p-3 text-left transition-all sm:flex-col sm:items-stretch sm:justify-start sm:gap-0 sm:p-3.5 ${
                    active
                      ? "border-[var(--primary)] bg-[var(--muted)] shadow-sm"
                      : "border-[var(--border)] bg-white hover:border-[var(--accent)]"
                  }`}
                >
                  {badge ? (
                    <span className="absolute -top-2.5 left-3 rounded-full border border-[var(--accent)] bg-[#0b0f1a] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent)] shadow">
                      {badge}
                    </span>
                  ) : null}
                  <img
                    src={s.image}
                    alt=""
                    aria-hidden="true"
                    className="h-14 w-14 flex-shrink-0 object-contain sm:hidden"
                    loading="lazy"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-[var(--primary)]">
                      {s.label}
                    </span>
                    <span className="mt-0.5 block text-xs font-medium text-[var(--primary)]/55">
                      {isSingleProduct
                        ? `${s.sets} vial${s.sets === 1 ? "" : "s"}`
                        : `${s.sets} vial${s.sets === 1 ? "" : "s"} of each`}{" "}
                      · lasts {s.supply}
                    </span>
                  </div>
                  <div className="flex flex-shrink-0 flex-col items-end text-right sm:mt-3 sm:items-start sm:text-left">
                    <span className="flex flex-wrap items-baseline justify-end gap-x-1.5 tabular-nums sm:justify-start">
                      <span className="text-lg font-extrabold text-[var(--primary)] sm:text-xl">
                        {formatUsd(p.price)}
                      </span>
                      {p.saves > 0 && (
                        <span className="text-xs font-semibold text-[var(--primary)]/40 line-through">
                          {formatUsd(p.full)}
                        </span>
                      )}
                    </span>
                    {p.saves > 0 && (
                      <span className="mt-1 inline-flex items-center whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        Save {formatUsd(p.saves)} · {p.pct}%
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {extra.length > 0 && addon && (
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/10 p-3.5">
              <input
                type="checkbox"
                checked={withAddon}
                onChange={(e) => setWithAddon(e.target.checked)}
                className="mt-1 h-5 w-5 accent-[var(--primary)]"
              />
              <span className="flex-1">
                <span className="block text-sm font-extrabold text-[var(--primary)]">
                  {ADDONS[addon].emoji} Add for {ADDONS[addon].label.toLowerCase()}
                </span>
                <span className="block text-xs font-bold text-[var(--accent-dark)]">
                  Lasts {supplyFor(extra[0], sets)}
                  {extra.length > 1 ? ` · ${sets} vial${sets === 1 ? "" : "s"} of each` : ""}
                </span>
                <span className="mt-2 block space-y-1.5">
                  {extra.map((e) => {
                    const full = product(e).priceCents * sets;
                    return (
                      <span key={e} className="flex items-baseline justify-between gap-2 text-sm text-[var(--primary)]">
                        <span>
                          <span className="mr-1.5 inline-block rounded-md bg-[var(--primary)] px-1.5 py-0.5 text-xs font-extrabold text-white">
                            {sets} vial{sets === 1 ? "" : "s"}
                          </span>
                          <span className="font-bold">{SHORT_NAME[e]}</span>{" "}
                          <span className="text-[var(--primary)]/60">
                            ({product(e).dose.replace(/ blend$/i, "")})
                          </span>
                        </span>
                        <span className="whitespace-nowrap tabular-nums">
                          {withExtra.pct > 0 && (
                            <span className="mr-1 text-xs text-[var(--primary)]/40 line-through">
                              {formatUsd(full)}
                            </span>
                          )}
                          <span className="font-extrabold">
                            {formatUsd(
                              withExtra.kits > 0 && extra.length === 1
                                ? addsCents
                                : pctOff(full, withExtra.pct),
                            )}
                          </span>
                        </span>
                      </span>
                    );
                  })}
                </span>
                <span className="mt-2.5 block rounded-xl bg-white px-3 py-2 text-sm text-[var(--primary)]">
                  Normally <span className="line-through">{formatUsd(addonFull)}</span> — adds just{" "}
                  <span className="font-extrabold text-[var(--accent)]">{formatUsd(addsCents)}</span> to your stack
                  {withExtra.kits > 0 && (
                    <span className="block text-xs font-semibold text-[var(--accent)]">
                      It completes the POWER CUT&trade;, so you get the POWER CUT&trade; price.
                    </span>
                  )}
                  {withExtra.kits === 0 && withExtra.pct > without.pct && (
                    <span className="block text-xs font-semibold text-[var(--accent)]">
                      {without.pct === 0
                        ? `It also unlocks ${withExtra.pct}% off your whole order.`
                        : `It also bumps your whole order from ${without.pct}% to ${withExtra.pct}% off.`}
                    </span>
                  )}
                </span>
              </span>
            </label>
          )}

          <div className="mt-5 rounded-2xl bg-[#0b0f1a] px-4 py-3.5 text-white">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold text-white/70">
                {total.vials} vial{total.vials === 1 ? "" : "s"}
                {total.pct > 0 ? ` · ${total.pct}% off` : ""}
              </span>
              <span className="tabular-nums">
                {total.saves > 0 && (
                  <span className="mr-2 text-sm font-semibold text-white/40 line-through">
                    {formatUsd(total.full)}
                  </span>
                )}
                <span className="text-2xl font-extrabold">{formatUsd(total.price)}</span>
              </span>
            </div>
            {total.saves > 0 && (
              <p className="mt-1 text-sm font-extrabold text-[var(--accent)]">
                You save {formatUsd(total.saves)}
              </p>
            )}
            {next && (
              <p className="mt-1 text-xs text-white/70">
                {nextStepAction(next)} to unlock {next.pct}% off your whole cart.
              </p>
            )}
            {/* The payment option as its own note at the bottom, brand teal divider */}
            <p className="mt-3 border-t border-[var(--accent)]/60 pt-3 text-xs text-white/70">
              or 4 interest-free payments of{" "}
              <span className="font-bold text-white">{fourPayments(total.price)}</span>{" "}
              with Klarna or Afterpay
            </p>
          </div>

          <button
            type="button"
            onClick={() => guard(addToCart)}
            className="mt-4 w-full buy-cta inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-white text-base font-bold py-4 px-6 hover:bg-[var(--primary)]/90 transition-colors"
          >
            Add {stack.name}
            {withAddon && extra.length > 0 ? ` + ${extra.map((e) => CTA_NAME[e]).join(" + ")}` : ""} ·{" "}
            {total.vials} vial{total.vials === 1 ? "" : "s"} — {formatUsd(total.price)}
          </button>
          <p className="mt-2 text-center text-xs font-semibold text-[var(--accent-dark)]">
            {everyday
              ? total.pct > 0
                ? member
                  ? "Member price applied automatically at checkout."
                  : "Stack discount applied automatically at checkout."
                : "Free shipping · 1-on-1 coaching included."
              : "Sale price applied automatically at checkout. No code needed."}
          </p>
          {isRetaPreorder() && lines.some((l) => l.slug === "retatrutide") && (
            <p className="mt-1.5 text-center text-xs font-semibold text-[var(--primary)]/70">
              {lines.every((l) => l.slug === "retatrutide")
                ? `Pre-order: Retatrutide ships ${RETA_SHIP_DATE}.`
                : `Ships in 2 packages: Retatrutide on ${RETA_SHIP_DATE}, the rest now.`}
            </p>
          )}
        </div>
        <CrossSellStrip
          slugs={["retatrutide", "cjc-ipamorelin", "bpc-tb500", "nad", "kpv", "ghk-cu"].filter(
            (s) => !lines.some((l) => l.slug === s),
          )}
          variant="buybox"
          heading="Stack more, save more"
        />
      </div>

      <div className="order-3 hidden lg:col-start-1 lg:row-start-2 lg:block">
        <div className="rounded-3xl border border-[var(--border)] bg-white p-4 sm:p-6">
          <img
            src={size.image}
            alt={`${stack.name} stack — ${size.label}`}
            className="mx-auto h-72 w-auto object-contain"
          />
          <p className="mt-4 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-3 py-2.5 text-center text-sm font-semibold text-[var(--primary)]/80">
            {stack.items.map((i) => `${sets}× ${SHORT_NAME[i]}`).join(" · ")} —{" "}
            <span className="font-extrabold text-[var(--accent-dark)]">
              lasts ~{size.supply}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
