// Buy CTAs for the research "Learn More" pages (/reta, /cjcblend, /bpcblend).
// Two choices everywhere: the single product, or the full POWER CUT™ stack.
// Every click fires `learn_page_buy_click` with { product, button, placement }.

import { TrackedLink } from "@/app/components/TrackedLink";
import { product } from "@/app/lib/bfStacks";
import { POWERCUT_REGULAR_CENTS } from "@/app/lib/powerCutPricing";
import { formatUsd } from "@/app/lib/money";

export type LearnProduct = "reta" | "cjc" | "bpc";
export type LearnPlacement = "hero" | "mid" | "bottom" | "sticky";

const PRODUCTS: Record<
  LearnProduct,
  { label: string; short: string; href: string; fromCents: number }
> = {
  reta: {
    label: "Get Retatrutide",
    short: "Get Reta",
    href: "/getreta",
    fromCents: product("retatrutide").priceCents,
  },
  cjc: {
    label: "Get CJC-1295 + Ipamorelin",
    short: "Get CJC + Ipa",
    href: "/getcjc",
    fromCents: product("cjc-ipamorelin").priceCents,
  },
  bpc: {
    label: "Get BPC-157 + TB-500",
    short: "Get BPC + TB",
    href: "/buildyourstack#vial-bpc-tb500",
    fromCents: product("bpc-tb500").priceCents,
  },
};

export const POWERCUT_HREF = "/getpowercut";
const POWERCUT_FROM = formatUsd(POWERCUT_REGULAR_CENTS.single);
const POWERCUT_SUB = "Reta + CJC + BPC · save up to 55%";
const EVENT = "learn_page_buy_click";

export function learnProductInfo(p: LearnProduct) {
  return PRODUCTS[p];
}

function props(p: LearnProduct, button: "single" | "powercut", placement: LearnPlacement) {
  return { product: p, button, placement };
}

/** Hero + bottom: two buttons side by side (stacked on phones). */
export function LearnBuyButtons({
  product: p,
  placement,
  dark = false,
  className = "",
}: {
  product: LearnProduct;
  placement: "hero" | "bottom";
  dark?: boolean;
  className?: string;
}) {
  const info = PRODUCTS[p];
  return (
    <div className={`flex flex-col sm:flex-row gap-3 ${className}`}>
      <TrackedLink
        href={info.href}
        event={EVENT}
        eventProperties={props(p, "single", placement)}
        className={`${dark ? "btn-accent" : "btn-primary"} inline-flex min-h-14 items-center justify-center rounded-2xl px-6 py-3 text-base font-semibold`}
      >
        {info.label} →
      </TrackedLink>
      <TrackedLink
        href={POWERCUT_HREF}
        event={EVENT}
        eventProperties={props(p, "powercut", placement)}
        className={`inline-flex min-h-14 flex-col items-center justify-center rounded-2xl border-2 px-6 py-2 text-base font-semibold leading-tight transition-all ${
          dark
            ? "border-white/30 bg-white/5 text-white hover:bg-white/10"
            : "border-[var(--accent)] bg-white text-[var(--primary)] hover:bg-[var(--muted)]"
        }`}
      >
        <span>
          Get the full POWER CUT<span className="text-[0.6em] align-super">™</span> →
        </span>
        <span className={`mt-0.5 text-xs font-medium ${dark ? "text-white/70" : "text-[var(--primary)]/60"}`}>
          {POWERCUT_SUB}
        </span>
      </TrackedLink>
    </div>
  );
}

/** Midway "Ready to start?" card with both options and from-prices. */
export function LearnBuyCard({ product: p }: { product: LearnProduct }) {
  const info = PRODUCTS[p];
  const name = info.label.replace(/^Get /, "");
  return (
    <div className="mx-auto max-w-3xl rounded-3xl border-2 border-[var(--border)] bg-white p-6 sm:p-8">
      <h2 className="text-center text-2xl sm:text-3xl font-bold tracking-tight text-[var(--primary)]">
        Ready to start?
      </h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent-dark)]">
            Just this one
          </p>
          <p className="mt-1 text-lg font-bold text-[var(--primary)] leading-tight">{name}</p>
          <p className="mt-1 flex-1 text-sm text-[var(--primary)]/60">From {formatUsd(info.fromCents)}</p>
          <TrackedLink
            href={info.href}
            event={EVENT}
            eventProperties={props(p, "single", "mid")}
            className="btn-primary mt-4 inline-flex h-12 items-center justify-center rounded-2xl px-5 text-base font-semibold"
          >
            {info.label} →
          </TrackedLink>
        </div>
        <div className="flex flex-col rounded-2xl border-2 border-[var(--accent)] bg-[var(--muted)] p-5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent-dark)]">
            Full stack · best value
          </p>
          <p className="mt-1 text-lg font-bold text-[var(--primary)] leading-tight">
            POWER CUT<span className="text-[0.6em] align-super">™</span>
          </p>
          <p className="mt-1 flex-1 text-sm text-[var(--primary)]/60">
            {POWERCUT_SUB} · from {POWERCUT_FROM}
          </p>
          <TrackedLink
            href={POWERCUT_HREF}
            event={EVENT}
            eventProperties={props(p, "powercut", "mid")}
            className="btn-accent mt-4 inline-flex h-12 items-center justify-center rounded-2xl px-5 text-base font-semibold"
          >
            Get the full POWER CUT<span className="text-[0.6em] align-super">™</span>&nbsp;→
          </TrackedLink>
        </div>
      </div>
    </div>
  );
}
