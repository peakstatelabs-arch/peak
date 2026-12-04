import { Container } from "@/app/components/Container";
import { Section } from "@/app/components/Section";
import { siteCopy } from "@/content/siteCopy";
import { getSaleStatus } from "@/app/lib/salePhaseServer";
import { SALE_NAME } from "@/app/lib/sale";
import { SignupForm } from "./SignupForm";
import { SIGNUP_FORM_ID, ScrollToForm } from "./ScrollToForm";

/**
 * The account page shared by /signup and /research-access ("design A"):
 * the Sep 13 "research access required" pitch with April's simplicity.
 * Sells ACCESS (pricing, COAs, purity docs), not a discount; the 10% member
 * code is revealed only after signing up.
 *
 * /research-access also lets visitors continue to the shop without an account.
 */
export async function AccessPage({ variant }: { variant: "signup" | "research" }) {
  const initialSale = await getSaleStatus();
  const isResearch = variant === "research";

  const logo = (
    <>
      <img src="/logo.png" alt="Peak State Labs Logo" className="h-7 w-7 rounded-lg" />
      <span>{siteCopy.brand.name}</span>
    </>
  );

  return (
    <div className="min-h-screen bg-white text-[var(--primary)]">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-[var(--border)] glass">
        <Container className="flex h-16 items-center justify-between">
          {isResearch ? (
            <div className="flex items-center gap-2 font-bold text-lg">{logo}</div>
          ) : (
            // Visitors tap the logo looking for a way in: bring the form up.
            <ScrollToForm placement="header_logo" className="flex items-center gap-2 font-bold text-lg">
              {logo}
            </ScrollToForm>
          )}
        </Container>
      </header>

      <main>
        <Section className="relative overflow-clip gradient-hero !pt-10 !pb-12 sm:!pt-14 sm:!pb-16">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -top-40 right-[-10%] h-96 w-96 rounded-full bg-[var(--accent)]/10 blur-3xl" />
            <div className="absolute top-1/2 left-[-10%] h-80 w-80 rounded-full bg-[var(--accent)]/5 blur-3xl" />
          </div>

          <Container className="relative">
            <div className="max-w-2xl mx-auto text-center">
              {initialSale.live ? (
                <>
                  <div className="flex justify-center">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#0b0f1a] px-4 py-2 text-xs sm:text-sm font-bold tracking-[0.18em] text-[var(--accent)]">
                      <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                      <span>{SALE_NAME[initialSale.phase].toUpperCase()} IS LIVE</span>
                    </div>
                  </div>
                  <h1 className="mt-5 text-5xl sm:text-6xl lg:text-7xl font-black tracking-tight leading-[1.0] animate-fade-in-up">
                    Up To 60% Off.
                  </h1>
                  <p className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-[var(--accent-dark)]">
                    Create your free account to unlock sale pricing.
                  </p>
                </>
              ) : (
                <>
                  {/* Eyebrow */}
                  <div className="flex justify-center">
                    <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/15 px-4 py-2 text-xs sm:text-sm font-bold tracking-[0.18em] text-[var(--accent-dark)]">
                      <span className="h-2 w-2 rounded-full bg-[var(--accent)] animate-pulse-slow" />
                      <span>RESEARCH ACCESS REQUIRED</span>
                    </div>
                  </div>

                  <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05] text-balance animate-fade-in-up">
                    Access {siteCopy.brand.name}
                  </h1>
                  <p className="mt-4 text-base sm:text-lg text-[var(--primary)]/70 leading-relaxed text-balance">
                    Create your free account to view live pricing, third-party
                    COAs, and 99%+ purity docs.
                  </p>
                </>
              )}
            </div>

            {/* WHY we ask — above the form, where the decision is made.
                /signup only: /research-access lets visitors skip the account. */}
            {!initialSale.live && !isResearch && (
              <div className="max-w-md mx-auto mt-6 flex items-start gap-3 rounded-2xl border border-[var(--accent)]/45 bg-[var(--accent)]/10 px-4 py-3.5 text-left">
                <svg
                  className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--accent)]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2 2 4-4" />
                </svg>
                <p className="text-sm leading-relaxed text-[var(--primary)]/85">
                  <span className="block text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--accent)]">
                    Why we ask
                  </span>
                  Due to regulatory changes in this industry, we require an
                  account to access product information, including pricing
                  and lab results.
                </p>
              </div>
            )}

            {/* The form */}
            <div id={SIGNUP_FORM_ID} className="max-w-md mx-auto mt-5 scroll-mt-20 rounded-3xl text-left">
              <SignupForm
                initialSale={initialSale}
                events={isResearch ? "research_access" : "signup_page"}
                allowSkip={isResearch}
              />
            </div>

            <p className="max-w-md mx-auto mt-6 text-center text-xs text-[var(--primary)]/45 leading-relaxed">
              Materials are supplied strictly for laboratory research and
              non-human use. You must be 21 or older to create an account.
            </p>
          </Container>
        </Section>
      </main>

      {/* Footer */}
      <footer className="bg-[var(--primary)] text-white">
        <Container className="py-12">
          <div className="text-center pb-8 border-b border-white/10">
            <p className="text-sm text-white/60">{siteCopy.footer.productDisclaimer}</p>
          </div>
          <div className="py-8 border-b border-white/10">
            <div className="flex items-center justify-center">
              <div className="flex items-center gap-2 font-bold text-lg">
                <img src="/logo.png" alt="Peak State Labs Logo" className="h-7 w-7 rounded-lg" />
                <span>{siteCopy.brand.name}</span>
              </div>
            </div>
          </div>
          <div className="pt-8">
            <p className="text-xs text-white/50 leading-relaxed max-w-4xl mx-auto text-center">
              {siteCopy.footer.disclaimer}
            </p>
            <p className="text-xs text-white/40 text-center mt-6">
              &copy; {new Date().getFullYear()} {siteCopy.footer.copyrightName}. All rights reserved.
            </p>
          </div>
        </Container>
      </footer>
    </div>
  );
}
