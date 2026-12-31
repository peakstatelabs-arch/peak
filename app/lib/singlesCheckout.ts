import type { NextRequest } from "next/server";
import type Stripe from "stripe";

// Shared by every route that opens a singles checkout.

export function siteOrigin(req: NextRequest): string {
  const envOrigin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (envOrigin) return envOrigin;
  const forwardedHost = req.headers.get("x-forwarded-host");
  const host = forwardedHost || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  if (host) return `${proto}://${host}`;
  return new URL(req.url).origin;
}

/** What every singles checkout collects. */
export const CHECKOUT_DEFAULTS = {
  mode: "payment",
  shipping_address_collection: {
    allowed_countries: ["US", "CA", "MX", "GB", "IE", "FR", "PT", "SE", "TT"],
  },
  phone_number_collection: { enabled: true },
  billing_address_collection: "auto",
  automatic_tax: { enabled: false },
} satisfies Stripe.Checkout.SessionCreateParams;
