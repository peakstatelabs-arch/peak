import { Container } from "@/app/components/Container";
import { SaleBar } from "@/app/components/SaleUrgency";
import { ViewCartButton } from "@/app/singles/cart/ViewCartButton";
import type { SaleStatus } from "@/app/lib/useSaleStatus";
import { LogoMenu } from "./LogoMenu";
import { MemberBanner } from "@/app/components/member/MemberBanner";

/** Sticky header for the sale pages: sale bar, logo, build-your-own, cart. */
export function SaleHeader({
  initialSale,
  showCart = true,
  onSinglesPage = false,
}: {
  initialSale: SaleStatus;
  showCart?: boolean;
  /** On the single-vials page the button points to the stacks instead. */
  onSinglesPage?: boolean;
}) {
  const everyday = initialSale.phase === "new";
  const cta = !everyday
    ? { href: "/buildyourstack", label: "Build your own stack →" }
    : onSinglesPage
      ? { href: "/stacks", label: "Shop Stacks →" }
      : { href: "/buildyourstack", label: "Shop Single Vials →" };
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0b0f1a]/90 text-white backdrop-blur-md">
      <SaleBar initial={initialSale} />
      <Container className="flex h-16 items-center justify-between">
        <LogoMenu href={everyday ? "/" : "/blackfriday"}>
          <img src="/logo.png" alt="Peak State Labs Logo" className="h-7 w-7 rounded-lg" />
          <span className="hidden sm:inline">Peak State Labs</span>
        </LogoMenu>
        <div className="flex items-center gap-4 sm:gap-6">
          <a
            href={cta.href}
            className="inline-flex h-10 items-center whitespace-nowrap rounded-xl border border-[var(--accent)]/70 bg-white/5 px-3 sm:px-4 text-[13px] sm:text-sm font-extrabold text-[var(--accent)] shadow-[0_0_18px_rgba(120,220,229,0.18)] backdrop-blur transition-colors hover:bg-[var(--accent)]/10"
          >
            {cta.label}
          </a>
          {showCart ? <ViewCartButton variant="header" /> : null}
        </div>
      </Container>
      {/* Members save 10% — everyday site, non-members only */}
      {everyday && <MemberBanner page="stack_pages" />}
    </header>
  );
}
