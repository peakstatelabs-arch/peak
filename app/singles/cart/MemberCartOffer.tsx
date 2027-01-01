"use client";

import { useEffect, useRef } from "react";
import posthog from "posthog-js";
import { formatUsd } from "./CartContext";

/** Non-members: what this exact cart would cost with member prices. */
export function MemberCartOffer({
  memberCents,
  saveCents,
  visible,
  onJoin,
}: {
  memberCents: number;
  saveCents: number;
  /** The cart is open (it stays mounted while closed). */
  visible: boolean;
  onJoin: () => void;
}) {
  const seen = useRef(false);
  useEffect(() => {
    if (!visible || seen.current) return;
    seen.current = true;
    try {
      posthog.capture("member_cart_offer_view", { member_cents: memberCents, save_cents: saveCents });
    } catch {
      // never block the cart
    }
  }, [visible, memberCents, saveCents]);

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent)]/10 px-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-extrabold text-[var(--primary)]">
          You could be paying{" "}
          <span className="tabular-nums text-[var(--accent-dark)]">{formatUsd(memberCents)}</span>
        </p>
        <p className="mt-0.5 text-xs text-[var(--primary)]/75">
          Join free and save {formatUsd(saveCents)} right now.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          try {
            posthog.capture("member_cart_offer_click", { member_cents: memberCents, save_cents: saveCents });
          } catch {
            // never block the cart
          }
          onJoin();
        }}
        className="flex-shrink-0 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-sm font-extrabold text-[#0b0f1a] hover:opacity-90"
      >
        Join free
      </button>
    </div>
  );
}
