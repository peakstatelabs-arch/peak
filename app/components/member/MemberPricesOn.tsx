import { MEMBER_TOP_PCT } from "@/app/lib/bulkDiscount";

/**
 * Body of the "You're in!" screens. New accounts also get a welcome email:
 * nudge them to rescue it from junk (that teaches inboxes it's wanted).
 */
export function MemberPricesOn({ newEmail }: { newEmail?: string }) {
  return (
    <>
      <p className="mt-2 text-base font-bold text-[var(--primary)]">
        Your member prices are on.
      </p>
      <p className="mt-1 text-sm text-[var(--primary)]/70">
        Up to {MEMBER_TOP_PCT}% off vials, applied automatically in your cart. No code needed.
      </p>
      {newEmail && (
        <p className="mt-3 text-xs text-[var(--primary)]/60 leading-relaxed">
          Your welcome email is on its way to{" "}
          <span className="font-semibold text-[var(--primary)]/85">{newEmail}</span>. Not in your
          inbox? <span className="font-semibold text-[var(--primary)]/85">Check Junk</span> and mark
          us <span className="font-semibold text-[var(--primary)]/85">Not spam</span>.
        </p>
      )}
    </>
  );
}
