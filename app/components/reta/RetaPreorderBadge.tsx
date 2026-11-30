import { RETA_PREORDER_BADGE, RETA_SHIP_DATE, isRetaPreorder } from "@/app/lib/retaPreorder";

/** Small "Pre-order · Ships Dec 7" pill. Renders nothing once Reta ships. */
export function RetaPreorderBadge({
  className = "",
  size = "sm",
  wrap = false,
}: {
  className?: string;
  size?: "xs" | "sm" | "md";
  /** Allow two lines in very narrow spots. */
  wrap?: boolean;
}) {
  if (!isRetaPreorder()) return null;
  const sz =
    size === "xs"
      ? "px-2 py-0.5 text-[10px]"
      : size === "md"
        ? "px-3 py-1 text-xs"
        : "px-2.5 py-0.5 text-[11px]";
  return (
    <span
      className={`reta-preorder inline-flex max-w-full items-center justify-center gap-1 ${wrap ? "text-center" : "whitespace-nowrap"} rounded-full font-bold uppercase tracking-wider ${sz} ${className}`}
    >
      <svg aria-hidden viewBox="0 0 20 20" className="h-3 w-3 shrink-0" fill="currentColor">
        <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5V6h1.6a1.5 1.5 0 0 1 1.2.6l1.9 2.5c.2.3.3.6.3.9v3.5a1.5 1.5 0 0 1-1.5 1.5h-.6a2.25 2.25 0 0 1-4.3 0H8.4a2.25 2.25 0 0 1-4.3 0h-.6A1.5 1.5 0 0 1 2 13.5v-9Z" />
      </svg>
      {RETA_PREORDER_BADGE}
      <span className="sr-only"> — Retatrutide ships {RETA_SHIP_DATE}</span>
    </span>
  );
}

/** A one-line notice box (cart, thank-you pages). */
export function RetaShipNote({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="note"
      className={`reta-preorder flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-semibold leading-snug ${className}`}
    >
      <svg aria-hidden viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="currentColor">
        <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5V6h1.6a1.5 1.5 0 0 1 1.2.6l1.9 2.5c.2.3.3.6.3.9v3.5a1.5 1.5 0 0 1-1.5 1.5h-.6a2.25 2.25 0 0 1-4.3 0H8.4a2.25 2.25 0 0 1-4.3 0h-.6A1.5 1.5 0 0 1 2 13.5v-9Z" />
      </svg>
      <span>{children}</span>
    </div>
  );
}
