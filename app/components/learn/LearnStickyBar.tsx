"use client";

// Phone-only sticky buy bar for the Learn More pages. Appears once the hero
// buttons scroll away, and hides again over the dosing section and the final
// CTA so it never sits on top of dosing content or doubles the bottom buttons.

import { useEffect, useState } from "react";
import { TrackedLink } from "@/app/components/TrackedLink";
import { learnProductInfo, POWERCUT_HREF, type LearnProduct } from "./LearnBuyCtas";

export function LearnStickyBar({ product }: { product: LearnProduct }) {
  const [show, setShow] = useState(false);
  const info = learnProductInfo(product);

  useEffect(() => {
    const blockers = new Set<Element>();
    const hero = document.getElementById("learn-hero-ctas");
    let pastHero = false;

    const update = () => setShow(pastHero && blockers.size === 0);

    const heroObs = new IntersectionObserver(([e]) => {
      pastHero = !e.isIntersecting && e.boundingClientRect.top < 0;
      update();
    });
    if (hero) heroObs.observe(hero);

    const blockObs = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) blockers.add(e.target);
        else blockers.delete(e.target);
      }
      update();
    });
    for (const id of ["dosing", "learn-bottom-ctas"]) {
      const el = document.getElementById(id);
      if (el) blockObs.observe(el);
    }

    return () => {
      document.documentElement.style.removeProperty("--sticky-cta-offset");
      heroObs.disconnect();
      blockObs.disconnect();
    };
  }, []);

  // Lift the floating "Talk to an Expert" button above the bar (phones only).
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 639px)").matches;
    document.documentElement.style.setProperty("--sticky-cta-offset", show && phone ? "68px" : "0px");
  }, [show]);

  return (
    <div
      aria-hidden={!show}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-white/95 px-3 py-2.5 backdrop-blur sm:hidden transition-transform duration-300 ${
        show ? "translate-y-0" : "translate-y-full pointer-events-none"
      }`}
      style={{ paddingBottom: "calc(0.625rem + env(safe-area-inset-bottom))" }}
    >
      <div className="flex gap-2">
        <TrackedLink
          href={info.href}
          tabIndex={show ? 0 : -1}
          event="learn_page_buy_click"
          eventProperties={{ product, button: "single", placement: "sticky" }}
          className="btn-primary inline-flex h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm font-semibold"
        >
          {info.short} →
        </TrackedLink>
        <TrackedLink
          href={POWERCUT_HREF}
          tabIndex={show ? 0 : -1}
          event="learn_page_buy_click"
          eventProperties={{ product, button: "powercut", placement: "sticky" }}
          className="btn-accent inline-flex h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm font-semibold"
        >
          Full POWER CUT<span className="text-[0.6em] align-super">™</span>&nbsp;→
        </TrackedLink>
      </div>
    </div>
  );
}
