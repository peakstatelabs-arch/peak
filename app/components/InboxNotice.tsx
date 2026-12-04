/**
 * Thank-you pages: tell buyers which two emails to expect and to check spam.
 * Both emails come from "Peak State Labs" and sometimes land in junk.
 */
export function InboxNotice({ email, className = "" }: { email?: string | null; className?: string }) {
  return (
    <div
      className={`mx-auto max-w-md rounded-2xl border border-[var(--accent)]/45 bg-[var(--accent)]/10 px-5 py-4 text-left ${className}`}
    >
      <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--accent-dark)]">
        <svg className="h-4 w-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m3.5 7 8.5 6 8.5-6" />
        </svg>
        Watch your inbox for 2 emails
      </p>
      <ol className="mt-3 space-y-1.5 text-sm text-[var(--primary)]/85">
        <li>
          <span className="font-bold text-[var(--primary)]">1. Order confirmation:</span> sent now.
        </li>
        <li>
          <span className="font-bold text-[var(--primary)]">2. Tracking number:</span> within 24 hours.
        </li>
      </ol>
      <p className="mt-3 text-sm leading-relaxed text-[var(--primary)]/75">
        Look for emails from <span className="font-bold text-[var(--primary)]">Peak State Labs</span>
        {email ? (
          <>
            {" "}at <span className="font-semibold text-[var(--primary)]">{email}</span>
          </>
        ) : null}
        . Not seeing them?{" "}
        <span className="font-bold text-[var(--primary)]">Check your spam or junk folder</span> and
        mark us as &ldquo;Not spam&rdquo; so the next one lands in your inbox.
      </p>
    </div>
  );
}
