"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import posthog from "posthog-js";
import { formatRemaining } from "@/app/components/SaleUrgency";
import { formatUsd } from "@/app/lib/money";
import {
  ADDON_LATE_PCT,
  ADDON_PCT,
  ADDON_SLUGS,
  addonLimit,
  type PowerCutSource,
} from "@/app/lib/powerCutAddon";
import { pctOff } from "@/app/lib/sale";
import { useOfferCountdown } from "@/app/lib/useOfferCountdown";
import { useOnPageRestore } from "@/app/lib/useOnPageRestore";
import {
  ADDONS,
  PC_ADDON_PICKS,
  PC_ADDON_STORAGE_KEY,
  SHORT_NAME,
  isAddonKey,
  product,
  supplyFor,
  type ProductSlug,
} from "@/app/lib/bfStacks";
import { RETA_SHIP_DATE, isRetaPreorder } from "@/app/lib/retaPreorder";

type Qty = Partial<Record<ProductSlug, number>>;
type Choice = "all_three" | "full_cycle" | "custom";

function track(event: string, props: Record<string, unknown>) {
  try {
    posthog.capture(event, props, { send_instantly: true });
  } catch {
    // never block the page
  }
}

const everyProduct = (slugs: readonly ProductSlug[], n: number): Qty =>
  Object.fromEntries(slugs.map((s) => [s, n]));

function totals(qty: Qty, pct: number) {
  const list = ADDON_SLUGS.map((s) => ({ slug: s, n: qty[s] ?? 0 })).filter((l) => l.n > 0);
  const full = list.reduce((sum, l) => sum + product(l.slug).priceCents * l.n, 0);
  const price = pctOff(full, pct);
  return { list, full, price, saves: full - price, vials: list.reduce((sum, l) => sum + l.n, 0) };
}

/**
 * POWER CUT™ thank-you pages: 40% off the three products that aren't in the
 * kit, for 24 hours from payment (then 20%). Paid through the singles
 * checkout, which re-verifies the order, the clock, the products and the
 * per-cycle limit before discounting anything.
 */
export function PowerCutAddonOffer({
  sessionId,
  source,
  kits,
  quizExtra,
  endsAtMs,
  serverNowMs,
}: {
  sessionId: string;
  source: PowerCutSource;
  kits: number;
  /** Already bought with the POWER CUT™ (quiz bundle): not offered again. */
  quizExtra?: string;
  /** When the 40% ends, and the server's clock when this page was built. */
  endsAtMs: number;
  serverNowMs: number;
}) {
  // Counts down on the server's clock, not the visitor's.
  const msLeft = useOfferCountdown(endsAtMs, serverNowMs);
  // The server said it's over: final, whatever this page's timer says.
  const [ended, setEnded] = useState(false);
  const [picks, setPicks] = useState<{ slug: ProductSlug; label: string }[]>(PC_ADDON_PICKS);
  const [qty, setQty] = useState<Qty>({});
  const [submitting, setSubmitting] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Tapping Back from Stripe restores this page as it was left.
  useOnPageRestore(useCallback(() => setSubmitting(null), []));

  const open = msLeft > 0 && !ended;
  const pct = open ? ADDON_PCT : ADDON_LATE_PCT;
  const limit = addonLimit(kits);
  const offered = ADDON_SLUGS.filter((s) => s !== quizExtra);
  const count = offered.length === 2 ? "two" : "three";

  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current) return;
    viewed.current = true;
    track("powercut_addon_view", { pct, kits, source });
  }, [pct, kits, source]);

  // Lead with what they picked in the quiz ("I'd also love to improve…").
  useEffect(() => {
    let key: string | null = null;
    try {
      key = window.localStorage.getItem(PC_ADDON_STORAGE_KEY);
    } catch {
      // ignore
    }
    // Already in their order: nothing to lead with.
    if (!isAddonKey(key) || quizExtra) return;
    const quiz = ADDONS[key].products
      .filter((p) => ADDON_SLUGS.includes(p))
      .map((p) => ({ slug: p, label: `Your pick: ${ADDONS[key].label.toLowerCase()}` }));
    if (quiz.length === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot read of the quiz pick from localStorage after mount
    setPicks([...quiz, ...PC_ADDON_PICKS.filter((p) => !quiz.some((q) => q.slug === p.slug))]);
    setQty(Object.fromEntries(quiz.map((q) => [q.slug, 1])));
  }, [quizExtra]);

  const three = totals(everyProduct(offered, 1), pct);
  const cover = totals(everyProduct(offered, limit), pct);
  const custom = totals(qty, pct);

  async function checkout(choice: Choice, t: ReturnType<typeof totals>) {
    setError(null);
    setSubmitting(choice);
    track("powercut_addon_checkout", {
      choice,
      pct,
      kits,
      source,
      vials: t.vials,
      total_cents: t.price,
      products: t.list.map((l) => l.slug),
    });
    try {
      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          powerCutSessionId: sessionId,
          powerCutSource: source,
          // The discount on screen: the server refuses rather than charge more.
          expectedPct: pct,
          items: t.list.map((l) => ({ priceId: product(l.slug).priceId, quantity: l.n })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
        offerEnded?: boolean;
      };
      if (!res.ok || !data.url) {
        if (data.offerEnded) setEnded(true);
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

  return (
    <section className="bg-[#0b0f1a] px-4 py-12 text-white">
      <div className="mx-auto max-w-2xl">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--accent)]">
          New POWER CUT&trade; customers only
        </p>
        <h2 className="mt-2 text-balance text-3xl sm:text-4xl font-black tracking-tight">
          {open ? `You just unlocked ${pct}% off` : `Complete your stack at ${pct}% off`}
        </h2>
        <p className="mt-2 text-white/70">
          {open
            ? `Round out your results with the ${count} products that aren\u2019t in your order. Ships free`
            : `Your ${ADDON_PCT}% offer has ended, but you can still add these at ${pct}% off. Ships free`}
          {isRetaPreorder() ? ` with your kit on ${RETA_SHIP_DATE}.` : "."}
        </p>
        {open && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/50 bg-[var(--accent)]/10 px-4 py-2 text-sm font-bold">
            Your {pct}% off ends in{" "}
            <span className="tabular-nums text-[var(--accent)]" suppressHydrationWarning>
              {formatRemaining(msLeft)}
            </span>
          </p>
        )}

        {/* The easy yes: one of each */}
        <div className="mt-6 rounded-3xl border-2 border-[var(--accent)] bg-white/5 p-5 sm:p-6">
          <div className={`grid gap-2 text-center ${offered.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
            {offered.map((s) => (
              <div key={s}>
                <img
                  src={product(s).image}
                  alt=""
                  aria-hidden="true"
                  className="mx-auto h-20 w-20 rounded-xl bg-white object-contain"
                />
                <p className="mt-2 text-sm font-extrabold">{SHORT_NAME[s]}</p>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => checkout("all_three", three)}
            disabled={submitting !== null}
            className="mt-5 w-full rounded-2xl bg-[var(--accent)] px-4 py-4 text-lg font-black leading-tight text-[#0b0f1a] hover:opacity-90 disabled:opacity-60"
          >
            {submitting === "all_three" ? (
              "Redirecting…"
            ) : (
              <>
                Add {offered.length === 2 ? "both" : "all three"} for {formatUsd(three.price)}
                <span className="block text-sm font-bold opacity-80">
                  Normally {formatUsd(three.full)} · you save {formatUsd(three.saves)}
                </span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => checkout("full_cycle", cover)}
            disabled={submitting !== null}
            className="mt-3 w-full rounded-2xl border-2 border-white/25 px-4 py-3 text-sm font-bold leading-snug hover:bg-white/10 disabled:opacity-60"
          >
            {submitting === "full_cycle" ? (
              "Redirecting…"
            ) : (
              <>
                Get {limit} of each to cover your full {kits * 10} weeks
                <span className="block text-[var(--accent)]">
                  {formatUsd(cover.price)} · you save {formatUsd(cover.saves)}
                </span>
              </>
            )}
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-center text-sm font-semibold text-red-400">
            {error}
          </p>
        )}

        <p className="mt-8 text-center text-xs font-extrabold uppercase tracking-[0.2em] text-white/60">
          Or pick your own
        </p>
        <div className="mt-3 space-y-3">
          {picks.filter((p) => p.slug !== quizExtra).map((p) => {
            const prod = product(p.slug);
            const q = qty[p.slug] ?? 0;
            return (
              <div
                key={p.slug}
                className={`flex items-center gap-3 sm:gap-4 rounded-2xl border-2 p-3.5 ${q > 0 ? "border-[var(--accent)] bg-white/10" : "border-white/15 bg-white/5"}`}
              >
                <img
                  src={prod.image}
                  alt=""
                  aria-hidden="true"
                  className="h-16 w-16 flex-shrink-0 rounded-xl bg-white object-contain"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">{p.label}</p>
                  <p className="font-extrabold">
                    {SHORT_NAME[p.slug]} <span className="font-medium text-white/60">{prod.dose} · {supplyFor(p.slug, 1)} per vial</span>
                  </p>
                  <p className="text-sm tabular-nums">
                    <span className="mr-1.5 text-white/40 line-through">{prod.price}</span>
                    <span className="font-bold">{formatUsd(pctOff(prod.priceCents, pct))}</span>
                  </p>
                </div>
                <div className="inline-flex flex-shrink-0 items-center rounded-xl border border-white/20">
                  <button
                    type="button"
                    aria-label={`Fewer ${SHORT_NAME[p.slug]}`}
                    onClick={() => setQty((s) => ({ ...s, [p.slug]: Math.max(0, q - 1) }))}
                    className="h-10 w-10 text-lg font-bold disabled:opacity-30"
                    disabled={q === 0}
                  >
                    −
                  </button>
                  <span className="w-6 text-center font-extrabold tabular-nums">{q}</span>
                  <button
                    type="button"
                    aria-label={`More ${SHORT_NAME[p.slug]}`}
                    onClick={() => setQty((s) => ({ ...s, [p.slug]: Math.min(limit, q + 1) }))}
                    className="h-10 w-10 text-lg font-bold disabled:opacity-30"
                    disabled={q >= limit}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {custom.vials > 0 && (
          <button
            type="button"
            onClick={() => checkout("custom", custom)}
            disabled={submitting !== null}
            className="mt-4 w-full rounded-2xl border-2 border-[var(--accent)] py-3.5 text-base font-black text-[var(--accent)] hover:bg-[var(--accent)]/10 disabled:opacity-60"
          >
            {submitting === "custom"
              ? "Redirecting…"
              : `Add my ${custom.vials === 1 ? "pick" : "picks"} for ${formatUsd(custom.price)} (save ${formatUsd(custom.saves)})`}
          </button>
        )}
        <p className="mt-3 text-center text-xs text-white/50">
          Up to {limit} of each. Secure checkout by Stripe. Your email is filled in for you.
        </p>
      </div>
    </section>
  );
}
