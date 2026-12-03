import posthog from "posthog-js";
import { readClientContact } from "./clientContact";

/**
 * Report a cart add to PostHog as `add_to_cart_click` — the same event name
 * the POWER CUT stack buy buttons already send — so PostHog funnels see
 * singles, /getreta, and cross-sell adds too.
 *
 * This is in addition to (not instead of) the Zapier ping each button sends
 * via /api/cart-event, which stays unchanged. Never throws.
 *
 * Sent instantly (not batched): shoppers often add to cart and head straight
 * to checkout, and a batched event can be lost when the page changes.
 */
export function trackAddToCartInPostHog(props: {
  /** Where the add happened: "singles", "getreta", "cross_sell_…". */
  funnel: string;
  product_slug: string;
  product_name: string;
  price_id: string;
  dose: string;
  unit_price_cents: number;
  quantity: number;
}): void {
  try {
    posthog.capture("add_to_cart_click", props, { send_instantly: true });
  } catch (err) {
    console.error("PostHog add_to_cart_click failed:", err);
  }
}

/**
 * The Zapier abandoned-cart ping (/api/cart-event): the same payload every
 * add-to-cart button sends, with the visitor's saved name/email when known.
 * Fire-and-forget; never throws.
 */
export function pingCartEvent(props: Record<string, unknown>): void {
  try {
    const { email, name, sessionId } = readClientContact();
    fetch("/api/cart-event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        event: "add_to_cart_click",
        email: email ?? null,
        name: name ?? null,
        user_id: email ?? null,
        session_id: sessionId ?? null,
        url: typeof window !== "undefined" ? window.location.href : null,
        ...props,
      }),
    }).catch(() => {});
  } catch {
    // Never let analytics failures block the cart.
  }
}
