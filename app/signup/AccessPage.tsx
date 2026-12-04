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
 * code is revealed only after signing up. Review badge without quotes.
 *
 * /research-access also lets visitors continue to the shop without an account.
 */
export async function AccessPage({ variant }: { variant: "signup" | "research" }) {
  const initialSale = await getSaleStatus();
  const isResearch = variant === "research";

  const logo = (
    <>
      <img src="/logo.png" alt="Peak State Labs Logo" className="h-7 w-7 rounded-lg" />
      <span className="hidden sm:inline">{siteCopy.brand.name}</span>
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

              {/* Review badge — rating only, no quotes, no link */}
              <div className="mt-5 flex justify-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white/70 px-4 py-2 text-sm shadow-sm">
                  <span className="tracking-[0.1em] text-amber-400" aria-hidden="true">
                    ★★★★★
                  </span>
                  <span className="font-bold text-[var(--primary)]">4.9</span>
                  <span className="text-[var(--primary)]/40" aria-hidden="true">·</span>
                  <span className="font-semibold text-[var(--primary)]/75">70+ verified reviews</span>
                  <span className="sr-only">Rated 4.9 out of 5 from 70+ verified reviews</span>
                </div>
              </div>
            </div>

            {/* The form, right away */}
            <div id={SIGNUP_FORM_ID} className="max-w-md mx-auto mt-7 scroll-mt-20 rounded-3xl text-left">
              <SignupForm
                initialSale={initialSale}
                events={isResearch ? "research_access" : "signup_page"}
                allowSkip={isResearch}
              />
            </div>

            {/* Why an account is needed */}
            <p className="max-w-md mx-auto mt-6 text-center text-sm text-[var(--primary)]/65 leading-relaxed">
              Due to regulatory changes in this industry, we require an account
              to access product information.
            </p>
            <p className="max-w-md mx-auto mt-3 text-center text-xs text-[var(--primary)]/45 leading-relaxed">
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
