"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import posthog from "posthog-js";
import { formatRemaining } from "@/app/components/SaleUrgency";
import { product, type ProductSlug } from "@/app/lib/bfStacks";
import { formatUsd } from "@/app/lib/money";
import { pctOff } from "@/app/lib/sale";
import { FIRST_ORDER_PCT, type SinglesOfferKind, type UpgradeOffer } from "@/app/lib/singlesOffer";
import { useOfferCountdown } from "@/app/lib/useOfferCountdown";
import { useOnPageRestore } from "@/app/lib/useOnPageRestore";

/** Why each product is worth adding. */
const WHY: Record<ProductSlug, string> = {
  retatrutide: "",
  "cjc-ipamorelin": "Build and keep lean muscle",
  "bpc-tb500": "Joint, tendon and tissue recovery",
  nad: "Energy and focus",
  "ghk-cu": "Radiant skin",
  kpv: "Gut health and recovery",
};

function track(event: string, props: Record<string, unknown>) {
  try {
    posthog.capture(event, props, { send_instantly: true });
  } catch {
    // never block the page
  }
}

/**
 * Singles thank-you page, for 24 hours from payment: finish the POWER CUT™ for
 * the difference, and/or add products they didn't buy at 30% off
 * (20% for returning customers). The server works
 * out the products and price again at checkout.
 */
export function SinglesOffers({
  sessionId,
  upgrade,
  extras,
  extrasPct,
  endsAtMs,
  serverNowMs,
}: {
  sessionId: string;
  upgrade: UpgradeOffer | null;
  extras: ProductSlug[];
  extrasPct: number;
  endsAtMs: number;
  serverNowMs: number;
}) {
  const msLeft = useOfferCountdown(endsAtMs, serverNowMs);
  const [submitting, setSubmitting] = useState<SinglesOfferKind | null>(null);
  // Start with the best match ticked; nothing is bought until they tap.
  const [picked, setPicked] = useState<ProductSlug[]>(extras.slice(0, 1));
  const [error, setError] = useState<string | null>(null);
  // Tapping Back from Stripe restores this page as it was left.
  useOnPageRestore(useCallback(() => setSubmitting(null), []));

  const upgradeCents = upgrade?.priceCents ?? null;
  const firstOrder = extrasPct === FIRST_ORDER_PCT;
  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current) return;
    viewed.current = true;
    track("singles_offer_view", {
      upgrade_cents: upgradeCents,
      extras_pct: extrasPct,
      first_order: firstOrder,
    });
  }, [upgradeCents, extrasPct, firstOrder]);

  if (msLeft <= 0) return null;

  const upgradeList = (upgrade?.add ?? []).reduce(
    (n, a) => n + product(a.slug).priceCents * a.quantity,
    0,
  );
  const extrasList = picked.reduce((n, s) => n + product(s).priceCents, 0);
  const extrasCents = pctOff(extrasList, extrasPct);

  async function checkout(kind: SinglesOfferKind) {
    setError(null);
    setSubmitting(kind);
    track("singles_offer_checkout", {
      kind,
      products: kind === "extras" ? picked : null,
      extras_pct: kind === "extras" ? extrasPct : null,
      total_cents: kind === "upgrade" ? upgradeCents : extrasCents,
    });
    try {
      const res = await fetch("/api/singles-offer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          kind,
          ...(kind === "extras" ? { slugs: picked, expectedPct: extrasPct } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "Something went wrong. Please try again.");
        setSubmitting(null);
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError("Network error. Please try again in a moment.");
      setSubmitting(null);
    }
  }

  const timer = (
    <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/50 bg-[var(--accent)]/10 px-4 py-2 text-sm font-bold">
      Ends in{" "}
      <span className="tabular-nums text-[var(--accent)]" suppressHydrationWarning>
        {formatRemaining(msLeft)}
      </span>
    </p>
  );

  return (
    <section className="bg-[#0b0f1a] px-4 py-12 text-white">
      <div className="mx-auto max-w-2xl">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--accent)]">
          One-time offer for this order
        </p>

        {upgrade && (
          <>
            <h2 className="mt-2 text-balance text-3xl sm:text-4xl font-black tracking-tight">
              Turn your order into the full POWER CUT&trade; for {formatUsd(upgrade.priceCents)}
            </h2>
            <p className="mt-2 text-white/70">
              What you just bought counts toward it. We&rsquo;ll send the rest of the kit: burn
              fat and build lean muscle over 10 weeks, with 1-on-1 coaching included.
            </p>
            {timer}
            <div className="mt-6 rounded-3xl border-2 border-[var(--accent)] bg-white/5 p-5 sm:p-6">
              <p className="text-center text-xs font-extrabold uppercase tracking-[0.2em] text-white/60">
                You&rsquo;ll get
              </p>
              <div className="mt-3 flex justify-center gap-3 sm:gap-8 text-center">
                {upgrade.add.map((a) => (
                  <div key={a.slug} className="min-w-0 flex-1 sm:flex-none sm:w-36">
                    <img
                      src={product(a.slug).image}
                      alt=""
                      aria-hidden="true"
                      className="mx-auto h-20 w-20 rounded-xl bg-white object-contain"
                    />
                    <p className="mt-2 text-sm font-black text-[var(--accent)]">
                      {a.quantity} vial{a.quantity === 1 ? "" : "s"}
                    </p>
                    <p className="text-xs font-bold leading-tight">{product(a.slug).name}</p>
                  </div>
                ))}
              </div>
              <dl className="mt-5 space-y-1.5 border-t border-white/10 pt-4 text-sm tabular-nums">
                <div className="flex justify-between text-white/70">
                  <dt>POWER CUT&trade; price</dt>
                  <dd>{formatUsd(upgrade.priceCents + upgrade.creditCents)}</dd>
                </div>
                <div className="flex justify-between font-bold text-[var(--accent)]">
                  <dt>Already covered by your order</dt>
                  <dd>&minus;{formatUsd(upgrade.creditCents)}</dd>
                </div>
                <div className="flex justify-between text-lg font-black">
                  <dt>You pay today</dt>
                  <dd>{formatUsd(upgrade.priceCents)}</dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => checkout("upgrade")}
                disabled={submitting !== null}
                className="mt-4 w-full rounded-2xl bg-[var(--accent)] px-4 py-4 text-lg font-black leading-tight text-[#0b0f1a] hover:opacity-90 disabled:opacity-60"
              >
                {submitting === "upgrade" ? (
                  "Redirecting…"
                ) : (
                  <>
                    Complete my POWER CUT&trade; for {formatUsd(upgrade.priceCents)}
                    <span className="block text-sm font-bold opacity-80">
                      Normally {formatUsd(upgradeList)} · you save{" "}
                      {formatUsd(upgradeList - upgrade.priceCents)}
                    </span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {extras.length > 0 && (
          <>
            {upgrade ? (
              <p className="mt-8 text-center text-xs font-extrabold uppercase tracking-[0.2em] text-white/60">
                Or add any of these at {extrasPct}% off
              </p>
            ) : (
              <>
                <h2 className="mt-2 text-balance text-3xl sm:text-4xl font-black tracking-tight">
                  Complete your stack at {extrasPct}% off
                </h2>
                <p className="mt-2 text-white/70">Add any of these to what you just ordered.</p>
                {timer}
              </>
            )}
            {firstOrder && (
              <p className={`mt-2 text-xs font-bold text-[var(--accent)] ${upgrade ? "text-center" : ""}`}>
                New customer offer. First order only.
              </p>
            )}
            <div className="mt-3 space-y-2.5">
              {extras.map((slug) => {
                const p = product(slug);
                const on = picked.includes(slug);
                return (
                  <label
                    key={slug}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 ${
                      on ? "border-[var(--accent)] bg-white/10" : "border-white/15 bg-white/5"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        setPicked((all) => (on ? all.filter((s) => s !== slug) : [...all, slug]))
                      }
                      className="h-5 w-5 flex-shrink-0 accent-[var(--accent)]"
                    />
                    <img
                      src={p.image}
                      alt=""
                      aria-hidden="true"
                      className="h-14 w-14 flex-shrink-0 rounded-xl bg-white object-contain"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold leading-tight">{p.name}</span>
                      <span className="block text-xs text-white/60">
                        {p.dose} · {WHY[slug]}
                      </span>
                    </span>
                    <span className="flex-shrink-0 text-right tabular-nums">
                      <span className="block text-xs text-white/40 line-through">{p.price}</span>
                      <span className="block font-black">
                        {formatUsd(pctOff(p.priceCents, extrasPct))}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => checkout("extras")}
              disabled={submitting !== null || picked.length === 0}
              className={`mt-4 w-full rounded-2xl py-3.5 text-base font-black disabled:opacity-50 ${
                upgrade
                  ? "border-2 border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)]/10"
                  : "bg-[var(--accent)] text-[#0b0f1a] hover:opacity-90"
              }`}
            >
              {submitting === "extras"
                ? "Redirecting…"
                : picked.length === 0
                  ? "Choose a product above"
                  : `Add ${picked.length} vial${picked.length === 1 ? "" : "s"} for ${formatUsd(extrasCents)} (save ${formatUsd(extrasList - extrasCents)})`}
            </button>
          </>
        )}

        {error && (
          <p role="alert" className="mt-4 text-center text-sm font-semibold text-red-400">
            {error}
          </p>
        )}
        <p className="mt-3 text-center text-xs text-white/50">
          Free shipping. Secure checkout by Stripe. Your email is filled in for you.
        </p>
      </div>
    </section>
  );
}
