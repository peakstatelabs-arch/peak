import { phaseMetadata } from "@/app/lib/saleShareImage";
import { CartProvider } from "@/app/singles/cart/CartContext";
import { CartDrawer } from "@/app/singles/cart/CartDrawer";
import { SaleHeader } from "@/app/components/sale/SaleHeader";
import { SaleCountdown } from "@/app/components/SaleUrgency";
import { getSaleStatus } from "@/app/lib/salePhaseServer";
import { SALE_NAME } from "@/app/lib/sale";
import { BuildYourStack } from "./BuildYourStack";
import { OtherStacks } from "@/app/components/sale/OtherStacks";
import { LabProof } from "@/app/components/sale/LabProof";
import {
  TestimonialsSection,
  pickReviews,
} from "@/app/components/productPage/ProductPageParts";

const testimonials = pickReviews([
  "paige-amazed",
  "stephanie-wk1",
  "anon-great",
  "dougie-painkillers",
  "erin-wow",
  "noelle-wk6",
]);

export const dynamic = "force-dynamic";

export const generateMetadata = phaseMetadata(
  { title: "Build Your Own Stack — Cyber Monday Sale | Peak State Labs", description: "Pick any vials and save: 1 vial 20% off, 2 vials 30%, 3 vials 35%, 4+ vials 40%.", noindex: true },
  { title: "Shop Single Vials — Build Your Own Stack | Peak State Labs", description: "Pick any vials and save: 2 vials 10% off, 3 vials 15%, 4+ vials 20%." },
);

export default async function BuildYourStackPage() {
  const initialSale = await getSaleStatus();
  // The everyday site that follows the sale (preview mode=new until launch).
  const everyday = initialSale.phase === "new";
  return (
    <CartProvider>
      <div className="bf-dark min-h-screen bg-[var(--muted)] text-[var(--primary)]">
        <SaleHeader initialSale={initialSale} onSinglesPage />
        <section className="bg-[#0b0f1a] px-4 py-10 sm:py-14 text-center text-white">
          <p className="text-xs font-extrabold uppercase tracking-[0.25em] text-[var(--accent)]">
            {everyday ? "Shop single vials" : `${SALE_NAME[initialSale.phase]} sale`}
          </p>
          <h1 className="mt-3 text-4xl sm:text-6xl font-black tracking-tight">
            Build Your Own Stack
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-white/75">
            Pick any vials you want. The more you stack, the more you save —
            up to {everyday ? "20%" : "40%"} off your whole order.
          </p>
          {!everyday && (
            <p className="mt-4 text-sm font-semibold text-white/70">
              Ends in <SaleCountdown className="text-white" />
            </p>
          )}
        </section>
        <div className="pt-8">
          <BuildYourStack initialSale={initialSale} />
        </div>
        <LabProof slugs={["retatrutide", "cjc-ipamorelin", "bpc-tb500", "nad", "ghk-cu", "kpv"]} />
        <OtherStacks title="Explore Every Black Friday Stack" />
        <TestimonialsSection
          intro={<>Check-ins from Peak State clients. Names shown as first name + last initial for privacy.</>}
          testimonials={testimonials}
        />
        <div className="h-16" aria-hidden="true" />
        <CartDrawer />
      </div>
    </CartProvider>
  );
}
