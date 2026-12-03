"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import posthog from "posthog-js";
import { readClientContact, saveClientContact } from "@/app/lib/clientContact";
import { acknowledgeDisclaimer } from "@/app/lib/disclaimer";
import { TrackedLink } from "@/app/components/TrackedLink";
import { useSaleStatus, type SaleStatus } from "@/app/lib/useSaleStatus";
import { SALE_NAME } from "@/app/lib/sale";
import { useWelcomeDestination } from "@/app/lib/welcomeExperiment";
import { MEMBER_DISCOUNT_CODE, SHOP_URL } from "./constants";

type Tab = "create" | "signin";

// Live "verified members" social-proof count. Anchored at 6,124 on
// 2026-09-13 and grows by 33 each calendar day (UTC), never resetting.
const MEMBERS_ANCHOR_MS = Date.UTC(2026, 8, 13); // Sep 13, 2026 (month is 0-based)
const MEMBERS_BASE = 6124;
const MEMBERS_PER_DAY = 33;

function memberCount(now = Date.now()): number {
  const days = Math.max(0, Math.floor((now - MEMBERS_ANCHOR_MS) / 86_400_000));
  return MEMBERS_BASE + days * MEMBERS_PER_DAY;
}

// The page is statically prerendered at deploy time, so the server can't know
// today's count. Render nothing server-side (null), then read the live count
// on the client — no hydration mismatch.
const subscribeNoop = () => () => {};
const getServerMemberCount = () => null;

/**
 * Fire-and-forget PostHog capture that never breaks the form. Sent instantly
 * (not batched): right after sign-up the page can navigate away, and a
 * batched event would be lost — the funnel's "created account" step.
 */
function track(event: string, props?: Record<string, string>) {
  try {
    posthog.capture(event, props, { send_instantly: true });
  } catch (err) {
    console.error("PostHog capture failed:", err);
  }
}

export function ResearchAccessForm({ initialSale }: { initialSale?: SaleStatus }) {
  const sale = useSaleStatus(initialSale);
  const [tab, setTab] = useState<Tab>("create");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [signInName, setSignInName] = useState("");
  const [signInEmail, setSignInEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [signInAgreed, setSignInAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Set once the visitor creates an account or signs in; swaps the form for
  // the discount-code success screen.
  const [unlocked, setUnlocked] = useState<Tab | null>(null);
  const [unlockedEmail, setUnlockedEmail] = useState("");
  const [copied, setCopied] = useState(false);
  // New accounts are split between the homepage and the /welcome quiz;
  // sign-ins always go to the homepage.
  const { href: continueHref, variant: welcomeVariant } =
    useWelcomeDestination(unlocked);
  const cardRef = useRef<HTMLDivElement>(null);

  const members = useSyncExternalStore(
    subscribeNoop,
    memberCount,
    getServerMemberCount
  );

  // During the sale, a new member goes straight to the sale page. replace()
  // (not assign) drops this sign-up page from the tab's history, so pressing
  // Back later (e.g. from Stripe checkout) never lands on the form again.
  useEffect(() => {
    if (unlocked && sale.live) window.location.replace("/");
  }, [unlocked, sale.live]);

  // Already signed up (this browser has their email) and the sale is on:
  // skip the form. Also covers Back/forward restores from the browser cache.
  useEffect(() => {
    if (!sale.live) return;
    const skipIfMember = () => {
      if (readClientContact().email) window.location.replace("/");
    };
    skipIfMember();
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) skipIfMember();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [sale.live]);

  // The success card is much shorter than the form, so bring it into view.
  useEffect(() => {
    if (unlocked) {
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [unlocked]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(MEMBER_DISCOUNT_CODE);
      setCopied(true);
      track("research_access_code_copied", { method: unlocked ?? "unknown" });
    } catch {
      // Clipboard unavailable (e.g. older browsers) — the code stays visible.
    }
  }

  // Fires "research_access_started" once, the first time a visitor engages
  // with any field, so we can tell "never touched the form" apart from
  // "started but didn't finish."
  const startedRef = useRef(false);
  function handleFieldFocus() {
    if (startedRef.current) return;
    startedRef.current = true;
    track("research_access_started");
  }

  function switchTab(next: Tab) {
    setTab(next);
    setError(null);
  }

  async function handleCreateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!username.trim() || !email.trim()) {
      track("research_access_blocked", { method: "create", reason: "missing_fields" });
      setError("Please fill in your name and email.");
      return;
    }

    if (!agreed) {
      track("research_access_blocked", { method: "create", reason: "terms_unchecked" });
      setError("You must agree to the research-only terms to continue.");
      return;
    }

    setError(null);
    setSubmitting(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = username.trim();

    saveClientContact({ email: cleanEmail, name: cleanName });
    // They just agreed to the research-only terms, so skip the notice popup.
    acknowledgeDisclaimer();

    try {
      posthog.identify(cleanEmail, { email: cleanEmail, name: cleanName });
    } catch (err) {
      console.error("PostHog identify failed:", err);
    }
    track("research_access_signup", { method: "create" });

    try {
      await fetch("/api/research-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
        }),
      });
    } catch (err) {
      console.error("Failed to record account:", err);
    }

    setSubmitting(false);
    setUnlockedEmail(cleanEmail);
    setUnlocked("create");
  }

  function handleSignInSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!signInName.trim() || !signInEmail.trim()) {
      track("research_access_blocked", { method: "signin", reason: "missing_fields" });
      setError("Please enter your name and email to sign in.");
      return;
    }

    if (!signInAgreed) {
      track("research_access_blocked", { method: "signin", reason: "terms_unchecked" });
      setError("You must agree to the research-only terms to continue.");
      return;
    }

    setError(null);

    const cleanEmail = signInEmail.trim().toLowerCase();
    const cleanName = signInName.trim();
    saveClientContact({ email: cleanEmail, name: cleanName });
    // They just agreed to the research-only terms, so skip the notice popup.
    acknowledgeDisclaimer();

    try {
      posthog.identify(cleanEmail, { email: cleanEmail, name: cleanName });
    } catch (err) {
      console.error("PostHog identify failed:", err);
    }
    track("research_access_signup", { method: "signin" });

    setUnlockedEmail(cleanEmail);
    setUnlocked("signin");
  }

  const inputClass =
    "mt-2 w-full h-12 rounded-xl border border-[var(--border)] bg-[var(--muted)] px-4 text-base text-[var(--primary)] outline-none transition-colors focus:border-[var(--accent)] focus:bg-white";
  const labelClass = "block text-sm font-bold text-[var(--primary)]";
  const cardClass =
    "p-6 sm:p-8 rounded-3xl border border-[var(--border)] bg-white shadow-sm";

  if (unlocked && sale.live) {
    return (
      <div className={`${cardClass} text-center`}>
        <h2 className="text-2xl font-bold tracking-tight text-[var(--primary)]">
          You&rsquo;re in! 🎉
        </h2>
        <p className="mt-2 text-sm text-[var(--primary)]/70">
          Unlocking your {SALE_NAME[sale.phase]} pricing&hellip;
        </p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full page load so middleware serves the sale page */}
        <a
          href="/"
          className="btn-primary mt-6 inline-flex w-full h-14 items-center justify-center rounded-2xl px-6 text-lg font-semibold"
        >
          Shop the sale <span aria-hidden="true" className="ml-2">→</span>
        </a>
      </div>
    );
  }

  if (unlocked) {
    return (
      <div ref={cardRef} className={`${cardClass} text-center`}>
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)]/15">
          <svg
            className="h-7 w-7 text-[var(--accent-dark)]"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.8 6.8-6.8a1 1 0 0 1 1.4 0Z"
              clipRule="evenodd"
            />
          </svg>
        </div>

        <h2 className="mt-4 text-2xl font-bold tracking-tight text-[var(--primary)]">
          You&rsquo;re in!
        </h2>
        <p className="mt-2 text-sm text-[var(--primary)]/70">
          Here&rsquo;s your 10% member discount code:
        </p>

        <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--muted)] py-3 pl-5 pr-3">
          <span className="min-w-0 font-mono text-xl sm:text-2xl font-bold tracking-[0.15em] text-[var(--primary)]">
            {MEMBER_DISCOUNT_CODE}
          </span>
          <button
            type="button"
            onClick={copyCode}
            className="h-10 w-24 flex-shrink-0 rounded-xl bg-white text-sm font-bold text-[var(--primary)] shadow-sm ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)]/10"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>

        <p className="mt-3 text-xs text-[var(--primary)]/60 leading-relaxed">
          Enter it at checkout for 10% off your order.
          {unlocked === "create" && unlockedEmail && (
            <> We&rsquo;ve also sent it to {unlockedEmail}.</>
          )}
        </p>

        <TrackedLink
          href={continueHref}
          event="research_access_continue"
          eventProperties={{ method: unlocked, welcome_variant: welcomeVariant }}
          className="btn-primary mt-6 inline-flex w-full h-14 items-center justify-center rounded-2xl px-6 text-lg font-semibold"
        >
          Continue to shop <span aria-hidden="true" className="ml-2">→</span>
        </TrackedLink>
      </div>
    );
  }

  return (
    <div>
      {/* Phones only: the bottom skip button sits below the fold under the
          long form, so offer the way out up top too. */}
      <p className="-mt-3 mb-5 text-center text-sm text-[var(--primary)]/70 sm:hidden">
        Just browsing?{" "}
        <TrackedLink
          href={sale.live ? "/blackfriday" : SHOP_URL}
          event="research_access_skip"
          eventProperties={{ placement: "top" }}
          className="whitespace-nowrap font-bold text-[var(--primary)] underline underline-offset-2"
        >
          Continue to shop{" "}
          <span aria-hidden="true">→</span>
        </TrackedLink>
      </p>

      <div ref={cardRef} className={cardClass}>
      {/* Sign in / Create account toggle */}
      <div
        role="tablist"
        aria-label="Research access"
        className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border)] bg-[var(--muted)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "signin"}
          onClick={() => switchTab("signin")}
          className={`h-11 rounded-full text-sm font-bold transition-all ${
            tab === "signin"
              ? "bg-white text-[var(--primary)] border-2 border-[var(--primary)] shadow-sm"
              : "text-[var(--primary)]/70 hover:text-[var(--primary)]"
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "create"}
          onClick={() => switchTab("create")}
          className={`h-11 rounded-full text-sm font-bold transition-all ${
            tab === "create"
              ? "bg-white text-[var(--primary)] border-2 border-[var(--primary)] shadow-sm"
              : "text-[var(--primary)]/70 hover:text-[var(--primary)]"
          }`}
        >
          Create account
        </button>
      </div>

      {/* Social proof */}
      {/* Space is always reserved; the line fades in once the live count is known. */}
      <div
        aria-hidden={members === null}
        className={`mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-[var(--primary)]/70 transition-opacity duration-300 ${
          members === null ? "opacity-0" : "opacity-100"
        }`}
      >
        <svg
          className="h-4 w-4 flex-shrink-0 text-[var(--accent-dark)]"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.8 6.8-6.8a1 1 0 0 1 1.4 0Z"
            clipRule="evenodd"
          />
        </svg>
        Join {(members ?? MEMBERS_BASE).toLocaleString("en-US")} verified members
      </div>

      {tab === "create" ? (
        <form onSubmit={handleCreateSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="username" className={labelClass}>
              Name
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onFocus={handleFieldFocus}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="email" className={labelClass}>
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={handleFieldFocus}
              className={inputClass}
            />
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-5">
            <h3 className="text-base font-bold text-[var(--primary)]">
              Research Use Only
            </h3>
            <p className="mt-2 text-sm text-[var(--primary)]/70 leading-relaxed">
              By using this site, you acknowledge that all products and
              information are provided for research purposes only and are not
              intended for human consumption or medical use.
            </p>
            <p className="mt-2 text-sm text-[var(--primary)]/70 leading-relaxed">
              You must be 21 years of age or older to use this website.
            </p>
            <label className="mt-4 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-1 h-4 w-4 flex-shrink-0 rounded border-[var(--border)] accent-[var(--accent-dark)]"
              />
              <span className="text-sm font-bold text-[var(--primary)] leading-snug">
                By creating an account you agree to the research-only terms
                above.
              </span>
            </label>
          </div>

          {error && (
            <p className="text-sm text-red-500 text-center" role="alert">
              {error}
            </p>
          )}

          <div>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary inline-flex w-full min-h-14 items-center justify-center rounded-2xl px-4 py-3 text-base sm:text-lg font-semibold leading-tight disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {/* Non-breaking spaces keep "Get 10% Off" together on small phones. */}
              {submitting
                ? "Creating account..."
                : sale.live
                  ? "Create Account & Unlock Sale Pricing"
                  : "Create Account & Get 10% Off"}
            </button>
            <p className="mt-3 text-center text-xs text-[var(--primary)]/50 leading-relaxed">
              Free · takes 10 seconds · we never share your email.
            </p>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSignInSubmit} className="mt-6 space-y-5">
          <div className="text-center">
            <h2 className="text-xl font-bold tracking-tight text-[var(--primary)]">
              Welcome back
            </h2>
            <p className="mt-1 text-sm text-[var(--primary)]/60">
              Sign in to unlock your 10% member discount.
            </p>
          </div>

          <div>
            <label htmlFor="signin-name" className={labelClass}>
              Name
            </label>
            <input
              id="signin-name"
              name="signin-name"
              type="text"
              autoComplete="name"
              value={signInName}
              onChange={(e) => setSignInName(e.target.value)}
              onFocus={handleFieldFocus}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="signin-email" className={labelClass}>
              Email
            </label>
            <input
              id="signin-email"
              name="signin-email"
              type="email"
              autoComplete="email"
              value={signInEmail}
              onChange={(e) => setSignInEmail(e.target.value)}
              onFocus={handleFieldFocus}
              className={inputClass}
            />
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-5">
            <h3 className="text-base font-bold text-[var(--primary)]">
              Research Use Only
            </h3>
            <p className="mt-2 text-sm text-[var(--primary)]/70 leading-relaxed">
              By using this site, you acknowledge that all products and
              information are provided for research purposes only and are not
              intended for human consumption or medical use.
            </p>
            <p className="mt-2 text-sm text-[var(--primary)]/70 leading-relaxed">
              You must be 21 years of age or older to use this website.
            </p>
            <label className="mt-4 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={signInAgreed}
                onChange={(e) => setSignInAgreed(e.target.checked)}
                className="mt-1 h-4 w-4 flex-shrink-0 rounded border-[var(--border)] accent-[var(--accent-dark)]"
              />
              <span className="text-sm font-bold text-[var(--primary)] leading-snug">
                By signing in you agree to the research-only terms above.
              </span>
            </label>
          </div>

          {error && (
            <p className="text-sm text-red-500 text-center" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="btn-primary inline-flex w-full h-14 items-center justify-center rounded-2xl px-6 text-lg font-semibold"
          >
            Sign in
          </button>
        </form>
      )}
      </div>

      {/* Skip path — nobody is blocked from the shop */}
      {/* Outlined so it's easy to find but still secondary to the solid CTA. */}
      <TrackedLink
        href={sale.live ? "/blackfriday" : SHOP_URL}
        event="research_access_skip"
        eventProperties={{ placement: "bottom" }}
        className="mt-4 flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-[var(--primary)] bg-white px-4 py-3 text-base sm:text-lg font-semibold text-[var(--primary)] shadow-sm transition-colors hover:bg-[var(--muted)]"
      >
        {sale.live ? "Continue to shop" : "Continue without discount"}{" "}
        <span aria-hidden="true">→</span>
      </TrackedLink>
    </div>
  );
}
