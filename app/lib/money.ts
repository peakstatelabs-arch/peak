/** "$1,019" / "$172.50" — safe to call from server and client components. */
export function formatUsd(cents: number): string {
  const whole = Math.round(cents) % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

/**
 * One of 4 interest-free payments (Klarna / Afterpay at Stripe checkout),
 * rounded up to the cent so 4 payments always cover the total.
 */
export function fourPayments(cents: number): string {
  const each = Math.ceil(cents / 4);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(each / 100);
}
