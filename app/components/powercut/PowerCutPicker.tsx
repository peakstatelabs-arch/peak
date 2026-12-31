"use client";

import { useCallback, useState } from "react";
import posthog from "posthog-js";
import { formatUsd, fourPayments } from "@/app/lib/money";
import {
  POWERCUT_SALE,
  SALE_NAME,
  withPromoCode,
} from "@/app/lib/sale";
import { useSaleStatus, type SaleStatus } from "@/app/lib/useSaleStatus";
import { ADDONS, PRODUCT_CUTOUT, SHORT_NAME, product, type AddonKey } from "@/app/lib/bfStacks";
import { ADDON_PCT } from "@/app/lib/powerCutAddon";
import { powerCutPrice } from "@/app/lib/powerCutPricing";
import {
  BUNDLE_EXTRA_PCT,
  bundleExtra,
  bundleExtraVials,
  bundlePrice,
  type BundleExtra,
  type BundleTier,
} from "@/app/lib/powerCutBundle";
import { useOnPageRestore } from "@/app/lib/useOnPageRestore";
import { pingCartEvent } from "@/app/lib/trackAddToCart";
import { RetaPreorderBadge } from "@/app/components/reta/RetaPreorderBadge";
import { RETA_SHIP_DATE, isRetaPreorder } from "@/app/lib/retaPreorder";

export type PcTier = {
  id: string;
  name: string;
  subtitle: string;
  features: string[];
  stripeUrl: string;
};

const IDS = ["single", "double", "triple"] as const;
const COUNT = ["One", "Two", "Three"];
const PEPTIDES = ["retatrutide", "cjc-ipamorelin", "bpc-tb500"] as const;
// Each name on at most two lines in the narrow tiles.
const NAME_LINES: Record<(typeof PEPTIDES)[number], string[]> = {
  retatrutide: ["Retatrutide"],
  "cjc-ipamorelin": ["CJC-1295/", "Ipamorelin Blend"],
  "bpc-tb500": ["BPC-157/", "TB-500 Blend"],
};
const DOSE: Record<(typeof PEPTIDES)[number], string> = {
  retatrutide: "20mg",
  "cjc-ipamorelin": "10mg",
  "bpc-tb500": "20mg",
};

function track(event: string, props?: Record<string, unknown>) {
  try {
    posthog.capture(event, props);
  } catch {
    // never block the page
  }
}

/** "Two POWER CUT™ Cycles (20 weeks)" */
export function cyclesLabel(n: number): string {
  return `${COUNT[n - 1]} POWER CUT™ Cycle${n === 1 ? "" : "s"} (${n * 10} weeks)`;
}

function Check() {
  return (
    <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--accent)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

/** Sale price, or the everyday price (no code) on the everyday site. */
function priceOf({ id, live, everyday = false }: { id: string; live: boolean; everyday?: boolean }) {
  return { ...powerCutPrice(id, !everyday), live };
}

function ClaimButton({
  tier,
  live,
  big,
  everyday = false,
}: {
  tier: PcTier;
  live: boolean;
  big?: boolean;
  everyday?: boolean;
}) {
  const ps = POWERCUT_SALE[tier.id];
  const href = live ? withPromoCode(tier.stripeUrl, ps.code) : tier.stripeUrl;
  const price = powerCutPrice(tier.id, !everyday).price;
  return (
    <>
      <a
        href={href}
        data-rewardful
        onClick={() => {
          track("bf_powercut_checkout", { tier: tier.id });
          // Zapier abandoned-cart ping — same payload as the home page's
          // POWER CUT™ buttons.
          pingCartEvent({
            funnel: "powercut",
            product: "POWER CUT™ Stack",
            tier: tier.name,
            tier_id: tier.id,
            price: formatUsd(price),
            sale_code: live ? ps.code : undefined,
            source: "powercut_page",
          });
        }}
        className={`flex items-center justify-center whitespace-nowrap rounded-2xl bg-[var(--accent)] px-4 font-black text-[#0b0f1a] hover:opacity-90 ${big ? "h-16 text-lg sm:text-xl" : "h-14 text-base sm:text-lg"}`}
      >
        Claim my POWER CUT&trade; →
      </a>
      {live && (
        <p className="mt-2 text-center text-xs text-white/50">
          Code {ps.code} is applied for you at checkout.
        </p>
      )}
      {isRetaPreorder() && (
        <p className="mt-1 text-center text-xs font-semibold text-white/75">
          Pre-order: your full kit ships {RETA_SHIP_DATE}.
        </p>
      )}
    </>
  );
}

/** The affiliate referral Rewardful remembers for this visitor, if any. */
function rewardfulReferral(): string | undefined {
  const w = window as unknown as { Rewardful?: { referral?: unknown } };
  return typeof w.Rewardful?.referral === "string" ? w.Rewardful.referral : undefined;
}

type Bundle = { addon: AddonKey; extra: BundleExtra; tier: BundleTier };

/**
 * Quiz bundle: the POWER CUT™ and the product for their extra goal in one
 * checkout, or just the POWER CUT™ through its usual Payment Link.
 */
function BundleButtons({ tier, bundle, big }: { tier: PcTier; bundle: Bundle; big?: boolean }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Tapping Back from Stripe restores this page as it was left.
  useOnPageRestore(useCallback(() => setSubmitting(false), []));
  const price = bundlePrice(bundle.tier, bundle.extra.slug);
  const name = SHORT_NAME[bundle.extra.slug];

  function report(choice: "with_extra" | "powercut_only") {
    const withExtra = choice === "with_extra";
    const cents = withExtra ? price.price : price.kitCents;
    track("bf_powercut_checkout", {
      tier: tier.id,
      choice,
      extra: bundle.extra.slug,
      total_cents: cents,
    });
    pingCartEvent({
      funnel: "powercut",
      product: withExtra ? `POWER CUT™ Stack + ${name}` : "POWER CUT™ Stack",
      tier: tier.name,
      tier_id: tier.id,
      price: formatUsd(cents),
      source: "powercut_page",
    });
  }

  async function checkout() {
    setError(null);
    setSubmitting(true);
    report("with_extra");
    try {
      const res = await fetch("/api/powercut-bundle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier: bundle.tier,
          addon: bundle.addon,
          referral: rewardfulReferral(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(data.error || "Something went wrong. Please try again.");
    } catch {
      setError("Network error. Please try again in a moment.");
    }
    setSubmitting(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={checkout}
        disabled={submitting}
        className={`flex w-full items-center justify-center whitespace-nowrap rounded-2xl bg-[var(--accent)] px-4 font-black text-[#0b0f1a] hover:opacity-90 disabled:opacity-60 ${big ? "h-16 text-lg sm:text-xl" : "h-14 text-base sm:text-lg"}`}
      >
        {submitting ? "Redirecting…" : "Claim my full stack →"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-center text-sm font-semibold text-red-400">
          {error}
        </p>
      )}
      <a
        href={tier.stripeUrl}
        data-rewardful
        onClick={() => report("powercut_only")}
        className="mt-3 block py-1 text-center text-sm font-semibold text-white/70 underline underline-offset-4 hover:text-white"
      >
        Just the POWER CUT&trade; for {formatUsd(price.kitCents)}
      </a>
      {isRetaPreorder() && (
        <p className="mt-1 text-center text-xs font-semibold text-white/75">
          Pre-order: your full kit ships {RETA_SHIP_DATE}.
        </p>
      )}
    </>
  );
}

/** How a bundle price splits: the kit, then the discounted extra. */
function BundleSplit({ bundle }: { bundle: Bundle }) {
  const b = bundlePrice(bundle.tier, bundle.extra.slug);
  return (
    <dl className="mt-3 space-y-1 text-sm tabular-nums text-white/80">
      <div className="flex justify-between gap-3">
        <dt>POWER CUT&trade; ({bundle.tier * 6} vials)</dt>
        <dd className="font-bold text-white">{formatUsd(b.kitCents)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt>
          {b.extraVials} vials of {SHORT_NAME[bundle.extra.slug]}{" "}
          <span className="font-bold text-[var(--accent)]">{BUNDLE_EXTRA_PCT}% off</span>
        </dt>
        <dd className="font-bold text-white">
          <span className="mr-1.5 font-normal text-white/40 line-through">{formatUsd(b.extraList)}</span>
          {formatUsd(b.extraCents)}
        </dd>
      </div>
    </dl>
  );
}

/**
 * The BF POWER CUT™ offer: the recommended tier (what's inside, price, claim
 * button), then the other two tiers, each expandable to its full breakdown.
 */
export function PowerCutPicker({
  tiers,
  tier,
  fromQuiz,
  addon,
  initialSale,
}: {
  tiers: PcTier[];
  tier: 1 | 2 | 3;
  fromQuiz: boolean;
  addon: AddonKey | null;
  initialSale: SaleStatus;
}) {
  const sale = useSaleStatus(initialSale);
  const [open, setOpen] = useState<string | null>(null);
  const main = tiers.find((t) => t.id === IDS[tier - 1]) ?? tiers[1];
  // The everyday site that follows the sale: regular prices, no promo code.
  const everyday = sale.phase === "new";
  // Their extra goal's product goes in the same checkout (everyday site only:
  // during a sale the POWER CUT™ is sold on its own, with its promo code).
  const extra = everyday ? bundleExtra(addon) : null;
  const bundleFor = (n: BundleTier): Bundle | null =>
    extra && addon ? { addon, extra, tier: n } : null;
  const bundle = bundleFor(tier);
  const p = extra
    ? bundlePrice(tier, extra.slug)
    : priceOf({ id: main.id, live: sale.live, everyday });
  const others = tiers.filter((t) => t.id !== main.id);

  return (
    <div id="pricing" className="mx-auto w-full max-w-2xl px-4 py-10 sm:py-14 scroll-mt-28">
      {fromQuiz && (
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--accent)]">
          ✓ Built from your answers
        </p>
      )}
      <RetaPreorderBadge size="md" className={fromQuiz ? "mt-3" : ""} />
      <h1 className="mt-3 text-3xl sm:text-5xl font-black tracking-tight leading-tight">
        {fromQuiz ? "Your Stack: " : ""}
        {extra
          ? `${tier === 1 ? "POWER CUT™" : `${COUNT[tier - 1]} POWER CUT™ Cycles`} + ${extra.title} (${tier * 10} weeks)`
          : cyclesLabel(tier)}
      </h1>
      <p className="mt-3 text-base sm:text-lg text-white/75">
        {extra
          ? `Burn fat and build lean muscle at the same time, with ${SHORT_NAME[extra.slug]} added for ${extra.why}. 1-on-1 coaching included.`
          : "Burn fat and build lean muscle at the same time — three peptides in one structured 10-week system, with 1-on-1 coaching included."}
      </p>

      {/* What's inside: the peptides, how many vials, how long */}
      <div className={`mt-6 grid gap-2 sm:gap-3 ${extra ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
        {PEPTIDES.map((slug) => (
          <div key={slug} className="rounded-2xl border border-white/10 bg-white/5 px-1.5 py-3 text-center">
            <img src={PRODUCT_CUTOUT[slug]} alt="" aria-hidden="true" className="mx-auto h-16 sm:h-20 w-auto object-contain" />
            <p className="mt-2 text-lg font-black text-[var(--accent)]">
              {tier * 2} vials
            </p>
            <p className="text-[10.5px] sm:text-xs font-bold leading-tight tracking-tight text-white">
              {NAME_LINES[slug].map((line) => (
                <span key={line} className="block whitespace-nowrap">
                  {line}
                </span>
              ))}
            </p>
            <p className="text-[11px] text-white/50">{DOSE[slug]}</p>
          </div>
        ))}
        {extra && (
          <div className="relative rounded-2xl border-2 border-[var(--accent)] bg-[var(--accent)]/10 px-1.5 py-3 text-center">
            <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-[#0b0f1a]">
              Added for you
            </span>
            <img src={PRODUCT_CUTOUT[extra.slug]} alt="" aria-hidden="true" className="mx-auto h-16 sm:h-20 w-auto object-contain" />
            <p className="mt-2 text-lg font-black text-[var(--accent)]">
              {bundleExtraVials(tier)} vials
            </p>
            <p className="text-[10.5px] sm:text-xs font-bold leading-tight tracking-tight text-white">
              {SHORT_NAME[extra.slug]}
            </p>
            <p className="text-[11px] text-white/50">{product(extra.slug).dose}</p>
            <p className="text-[11px] font-semibold text-[var(--accent)]">{extra.title}</p>
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-sm font-semibold text-white/70">
        {tier * 6 + (extra ? bundleExtraVials(tier) : 0)} vials total · lasts {tier * 10} weeks
      </p>

      {/* Recommended card */}
      <div className="mt-6 rounded-3xl border-2 border-[var(--accent)] bg-white/5 p-5 sm:p-6">
        <p className="text-sm font-bold uppercase tracking-wider text-white/60">{main.name}</p>
        <p className="mt-1 text-base text-white/80">{main.subtitle}</p>
        <ul className="mt-4 space-y-2">
          {extra && (
            <li className="flex items-start gap-2.5 text-sm font-bold text-white">
              <Check />
              {bundleExtraVials(tier)} vials of {SHORT_NAME[extra.slug]} for {extra.why}
            </li>
          )}
          {main.features.map((f) => (
            <li key={f} className="flex items-start gap-2.5 text-sm text-white/90">
              <Check />
              {f}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-baseline gap-x-3 border-t border-white/10 pt-5">
          <span className="text-5xl font-black tabular-nums">{formatUsd(p.price)}</span>
          <span className="text-lg font-semibold text-white/40 line-through tabular-nums">
            {formatUsd(p.value)}
          </span>
        </div>
        <p className="mt-2 inline-flex rounded-full bg-emerald-400/20 px-3 py-1 text-sm font-extrabold text-emerald-300">
          {everyday
            ? `You save ${formatUsd(p.saved)} (${p.pct}%) vs. buying separately`
            : `You save ${formatUsd(p.saved)} (${p.pct}% off) · ${SALE_NAME[sale.phase]} price`}
        </p>
        <p className="mt-2 text-sm text-white/70">
          or 4 interest-free payments of{" "}
          <span className="font-bold text-white">{fourPayments(p.price)}</span>
        </p>
        {bundle && <BundleSplit bundle={bundle} />}
        <div className="mt-5">
          {bundle ? (
            <BundleButtons tier={main} bundle={bundle} big />
          ) : (
            <ClaimButton tier={main} live={sale.live} everyday={everyday} big />
          )}
        </div>
        {addon && !everyday && (
          <p className="mt-4 rounded-xl bg-white/5 px-4 py-3 text-sm text-white/80">
            {ADDONS[addon].emoji} Want {ADDONS[addon].label.toLowerCase()} too?
            Right after checkout you can add{" "}
            <strong className="text-white">
              {ADDONS[addon].products
                .filter((p) => !(PEPTIDES as readonly string[]).includes(p))
                .map((p) => SHORT_NAME[p])
                .join(" + ")}
            </strong>{" "}
            to your stack at{" "}
            <strong className="text-[var(--accent)]">{ADDON_PCT}% off</strong> for 24 hours.
          </p>
        )}
      </div>

      {/* The other two options */}
      <p className="mt-10 text-center text-xs font-extrabold uppercase tracking-[0.2em] text-white/60">
        Other POWER CUT&trade; options
      </p>
      <div className="mt-3 space-y-3">
        {others.map((t) => {
          const n = (IDS.indexOf(t.id as (typeof IDS)[number]) + 1) as BundleTier;
          const b = bundleFor(n);
          const op = b
            ? bundlePrice(n, b.extra.slug)
            : priceOf({ id: t.id, live: sale.live, everyday });
          const isOpen = open === t.id;
          return (
            <div key={t.id} className="rounded-2xl border border-white/15 bg-white/5">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => {
                  setOpen(isOpen ? null : t.id);
                  if (!isOpen) track("bf_powercut_option_open", { tier: t.id });
                }}
                className="flex w-full items-center justify-between gap-3 p-4 text-left"
              >
                <span>
                  <span className="block text-base font-extrabold">{cyclesLabel(n)}</span>
                  <span className="block text-xs text-white/60">
                    {t.name} · {n * 6 + (b ? bundleExtraVials(n) : 0)} vials
                    {b ? `, ${SHORT_NAME[b.extra.slug]} included` : ""}
                  </span>
                  <RetaPreorderBadge size="xs" className="mt-1" />
                </span>
                <span className="flex items-center gap-3">
                  <span className="flex-shrink-0 text-right tabular-nums">
                    <span className="block text-xl font-black">{formatUsd(op.price)}</span>
                    <span className="block whitespace-nowrap text-[11px] font-bold text-emerald-300">
                      Save {op.pct}%
                    </span>
                  </span>
                  <span className={`text-xl text-white/60 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true">
                    ⌄
                  </span>
                </span>
              </button>
              {isOpen && (
                <div className="border-t border-white/10 p-4">
                  <p className="text-sm text-white/80">{t.subtitle}</p>
                  <ul className="mt-3 space-y-2">
                    {t.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-sm text-white/90">
                        <Check />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm">
                    <span className="mr-2 text-white/40 line-through">{formatUsd(op.value)}</span>
                    <span className="font-extrabold text-emerald-300">
                      You save {formatUsd(op.saved)} ({op.pct}% off)
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-white/70">
                    or 4 interest-free payments of{" "}
                    <span className="font-bold text-white">{fourPayments(op.price)}</span>
                  </p>
                  {b && <BundleSplit bundle={b} />}
                  <div className="mt-4">
                    {b ? (
                      <BundleButtons tier={t} bundle={b} />
                    ) : (
                      <ClaimButton tier={t} live={sale.live} everyday={everyday} />
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
