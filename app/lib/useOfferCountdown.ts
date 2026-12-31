"use client";

import { useEffect, useState } from "react";

/** Milliseconds left until `endsAtMs`, on the server's clock. */
export function useOfferCountdown(endsAtMs: number, serverNowMs: number): number {
  const [msLeft, setMsLeft] = useState(endsAtMs - serverNowMs);
  useEffect(() => {
    const skew = serverNowMs - Date.now();
    const tick = () => setMsLeft(endsAtMs - (Date.now() + skew));
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [endsAtMs, serverNowMs]);
  return msLeft;
}
