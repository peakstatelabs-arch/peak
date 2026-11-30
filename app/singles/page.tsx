import type { Metadata } from "next";
import { Container } from "@/app/components/Container";
import { LogoMenu } from "@/app/components/sale/LogoMenu";
import { Section } from "@/app/components/Section";
import { siteCopy } from "@/content/siteCopy";
import { CartProvider } from "./cart/CartContext";
import { CartDrawer } from "./cart/CartDrawer";
import { ViewCartButton } from "./cart/ViewCartButton";
import { AddToCartButton } from "./cart/AddToCartButton";
import { SourceBackLink } from "@/app/components/SourceBackLink";
import { SINGLES_PRICE_IDS, type SinglesProductSlug } from "./cart/priceCatalog";
import { BULK_DISCOUNTS_LIVE, BULK_TIERS } from "@/app/lib/bulkDiscount";
import { RETA_SHIP_DATE, isRetaPreorder } from "@/app/lib/retaPreorder";
import { getSaleStatus } from "@/app/lib/salePhaseServer";
import { SALE_NAME } from "@/app/lib/sale";
import { RetaCardBuy } from "./cart/RetaCardBuy";
import { SaleBar } from "@/app/components/SaleUrgency";

const BULK_MAX_PCT = BULK_TIERS[BULK_TIERS.length - 1].pct;

export const metadata: Metadata = {
  title: `Singles Catalog — ${siteCopy.brand.name}`,
  description:
    "Individual research peptides from Peak State Labs — Retatrutide, CJC-1295 + Ipamorelin, BPC-157 + TB-500, GHK-Cu, KPV, and NAD+. Lab-tested 99%+ purity with single-vial options and protocol guidance.",
};

export const dynamic = "force-dynamic";

const STOCK_EPOCH_MS = Date.UTC(2026, 4, 1);

function currentStock(
  startStock: number,
  opts?: { step?: number; anchorMs?: number; minimum?: number },
): number {
  const step = opts?.step ?? 1;
  const anchorMs = opts?.anchorMs ?? STOCK_EPOCH_MS;
  const minimum = opts?.minimum ?? 1;
  const range = startStock - minimum;
  if (range <= 0 || step <= 0) return startStock;
  const stepsPerCycle = Math.floor(range / step) + 1;
  const days = Math.floor((Date.now() - anchorMs) / 86_400_000);
  const offset = ((days % stepsPerCycle) + stepsPerCycle) % stepsPerCycle;
  return startStock - offset * step;
}

type Product = {
  id: SinglesProductSlug;
  name: string;
  subtitle: string;
  dose: string;
  price: string;
  /** Unit price in cents, mirrors the Stripe Price. Used for cart subtotal display only. */
  priceCents: number;
  description: string;
  image?: string;
  startStock: number;
  stockStep?: number;
  stockAnchorMs?: number;
  stockMinimum?: number;
  preorder?: boolean;
  shipsBy?: string;
};

const products: Product[] = [
  {
    id: "retatrutide",
    name: "Retatrutide",
    subtitle: "The Engine",
    dose: "20mg",
    price: "$215",
    priceCents: 21500,
    description:
      "GLP-1 / GIP / Glucagon triple agonist. Reduces food noise, raises metabolic output, and stimulates stored fat oxidation.",
    image: "/reta-product-transparent-2.png",
    startStock: 13,
    stockStep: 3,
    stockMinimum: 3,
    stockAnchorMs: Date.UTC(2026, 6, 2),
    preorder: false,
  },
  {
    id: "cjc-ipamorelin",
    name: "CJC-1295 + Ipamorelin",
    subtitle: "The Architect",
    dose: "10mg blend",
    price: "$105",
    priceCents: 10500,
    description:
      "Growth hormone pulse amplification. Builds lean muscle, improves sleep depth, and supports recovery during deficit.",
    image: "/CJC%20Ipa%20Product%20Image%20Transparent%202.png",
    startStock: 17,
    stockStep: 2,
    stockMinimum: 3,
    stockAnchorMs: Date.UTC(2026, 6, 2),
    preorder: false,
  },
  {
    id: "bpc-tb500",
    name: "BPC-157 + TB-500",
    subtitle: "The Shield",
    dose: "20mg blend",
    price: "$145",
    priceCents: 14500,
    description:
      "Local + systemic repair. Accelerates connective tissue recovery, reduces inflammatory drag, supports tendon integrity.",
    image: "/BPC%20Tb%20Product%20Image%20Transparent%202.png",
    startStock: 9,
    stockStep: 2,
    stockMinimum: 3,
    // Anchored 2 days ahead of Reta/CJC so BPC's cycle is phase-shifted
    // out of alignment with CJC.
    stockAnchorMs: Date.UTC(2026, 6, 4),
    preorder: false,
  },
  {
    id: "ghk-cu",
    name: "GHK-Cu",
    subtitle: "The Restorer",
    dose: "50mg",
    price: "$85",
    priceCents: 8500,
    description:
      "Copper peptide signaling support. Helps with skin quality, tissue restoration, and hair vitality. Designed to support visible regeneration and biological renewal.",
    image: "/GHKCU.png",
    startStock: 17,
    stockStep: 2,
    stockMinimum: 3,
    stockAnchorMs: Date.UTC(2026, 4, 30),
    preorder: false,
  },
  {
    id: "kpv",
    name: "KPV",
    subtitle: "The Regulator",
    dose: "10mg",
    price: "$65",
    priceCents: 6500,
    description:
      "Anti-inflammatory peptide signaling support. Helps regulate inflammatory pathways, supports gut and skin health, and promotes a balanced immune response. Designed to support recovery and overall tissue resilience.",
    image: "/kpv-product-transparent.png",
    startStock: 16,
    stockStep: 2,
    stockMinimum: 3,
    stockAnchorMs: Date.UTC(2026, 8, 7),
    preorder: false,
  },
  {
    id: "nad",
    name: "NAD+",
    subtitle: "The Catalyst",
    dose: "500mg",
    price: "$135",
    priceCents: 13500,
    description:
      "Cellular energy and metabolic support. Helps fuel energy production, cellular repair, and healthy mitochondrial function. Designed to support energy, recovery, and healthy aging at the cellular level.",
    image: "/bf/nad-cutout.webp",
    startStock: 18,
    stockStep: 2,
    stockMinimum: 3,
    stockAnchorMs: Date.UTC(2026, 8, 5),
    preorder: false,
  },
];

function ProductImage({ product }: { product: Product }) {
  if (product.image) {
    return (
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white border border-[var(--border)] flex items-center justify-center">
        <img
          src={product.image}
          alt={`${product.name} ${product.dose} vial`}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }
  return <PlaceholderImage label={product.name} />;
}

function PlaceholderImage({ label }: { label: string }) {
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[var(--muted)] via-[var(--muted-dark)] to-[var(--accent-light)] border border-[var(--border)] flex items-center justify-center">
      <div className="absolute inset-0 opacity-30">
        <div className="absolute -top-10 -right-10 h-40 w-40 rounded-full bg-[var(--accent)]/40 blur-3xl" />
        <div className="absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-[var(--primary)]/20 blur-3xl" />
      </div>
      <div className="relative flex flex-col items-center text-center px-6">
        <svg
          className="w-16 h-16 text-[var(--primary)]/30 mb-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
          />
        </svg>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]/50">
          {label}
        </p>
      </div>
    </div>
  );
}

/** Retatrutide shows as a pre-order until it ships (app/lib/retaPreorder.ts). */
function withRetaPreorder(list: Product[]): Product[] {
  if (!isRetaPreorder()) return list;
  return list.map((p) =>
    p.id === "retatrutide" ? { ...p, preorder: true, shipsBy: RETA_SHIP_DATE } : p,
  );
}

export default async function SinglesCatalog() {
  const initialSale = await getSaleStatus();
  return (
    <CartProvider>
      <div
        id="top"
        className={`min-h-screen bg-white text-[var(--primary)] ${initialSale.live ? "bf-dark" : ""}`}
      >
        {/* Header */}
        <header className="sticky top-0 z-50 border-b border-[var(--border)] glass">
          {/* Limited-time sale bar — pinned with the header */}
          <SaleBar href="/buildyourstack" initial={initialSale} />
          <Container className="flex h-16 items-center justify-between">
            <LogoMenu href="/">
              <img
                src="/logo.png"
                alt="Peak State Labs Logo"
                className="h-7 w-7 rounded-lg"
              />
              <span className="hidden sm:inline">{siteCopy.brand.name}</span>
            </LogoMenu>
            <div className="flex items-center gap-4 sm:gap-6">
              <SourceBackLink />
              <ViewCartButton variant="header" />
            </div>
          </Container>
        </header>

        <main>
          {/* Hero */}
          <Section className="relative overflow-hidden gradient-hero !pb-8 sm:!pb-12">
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute -top-40 right-[-10%] h-96 w-96 rounded-full bg-[var(--accent)]/10 blur-3xl" />
              <div className="absolute top-1/2 left-[-10%] h-80 w-80 rounded-full bg-[var(--accent)]/5 blur-3xl" />
            </div>

            <Container className="relative">
              <div className="max-w-3xl mx-auto text-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/15 px-4 py-2 text-sm font-bold tracking-wider text-[var(--accent-dark)] animate-fade-in">
                  <span className="h-2 w-2 rounded-full bg-[var(--accent)] animate-pulse-slow" />
                  <span>SINGLES CATALOG</span>
                </div>

                <h1 className="mt-8 text-balance text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight animate-fade-in-up">
                  Individual Research Compounds
                </h1>

                <p className="mt-6 text-lg sm:text-xl text-[var(--primary)]/70 animate-fade-in-up stagger-1">
                  The lab-tested peptides that power the POWER CUT
                  <span className="text-[0.6em] align-super">™</span> system —
                  plus targeted standalone compounds for recovery, energy, and
                  renewal — available as single vials for research use.
                </p>


                {/* Included-with-every-order strip */}
                <div className="mt-7 inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-4 py-3 animate-fade-in-up stagger-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-dark)]">
                    Included with every order
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)]/80">
                    <svg className="w-4 h-4 text-[var(--accent-dark)] flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    1-on-1 coaching
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)]/80">
                    <svg className="w-4 h-4 text-[var(--accent-dark)] flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Custom dosing
                  </span>
                </div>

                <p className="mt-4 text-sm text-[var(--primary)]/60 animate-fade-in-up stagger-2">
                  Even a single vial comes with ongoing 1-on-1 coaching and
                  custom dosing guidance — the same support as the full system.
                </p>
              </div>
            </Container>
          </Section>

          {/* Product Grid */}
          <Section className="bg-white !pt-8 sm:!pt-12">
            <Container>
              {initialSale.live ? (
                <div className="mb-8 rounded-2xl border-2 border-[var(--accent)] bg-[#0b0f1a] px-5 py-5 text-center text-white">
                  <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--accent)]">
                    {SALE_NAME[initialSale.phase]} sale — mix &amp; match any vials
                  </p>
                  <p className="mt-2 text-lg sm:text-xl font-extrabold">
                    1 vial 20% · 2 vials 30% · 3 vials 35% · 4+ vials 40%
                  </p>
                  <p className="mt-1 text-sm text-white/70">
                    Every vial in your cart counts, any mix of products. Applied
                    automatically at checkout.
                  </p>
                  <a
                    href="/buildyourstack"
                    className="mt-4 inline-flex items-center justify-center rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-extrabold text-[var(--primary)] hover:opacity-90"
                  >
                    Build your own stack &amp; save →
                  </a>
                </div>
              ) : BULK_DISCOUNTS_LIVE ? (
                <div className="mb-8 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-5 py-4 text-center">
                  <p className="text-sm font-bold text-[var(--primary)]">
                    Buy more of the same product, save more —{" "}
                    {BULK_TIERS.map(
                      (t) =>
                        `${t.minQty}${t.minQty >= 4 ? "+" : ""} for ${t.pct}% off`,
                    ).join(" · ")}
                  </p>
                  <p className="mt-1 text-xs text-[var(--primary)]/60">
                    Discount applies to your whole cart, automatically at
                    checkout.
                  </p>
                </div>
              ) : null}
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                {withRetaPreorder(products).map((product) => (
                  <div
                    key={product.id}
                    id={product.id}
                    className="group flex flex-col rounded-3xl border border-[var(--border)] bg-[var(--muted)] p-5 sm:p-6 card-hover"
                  >
                    <ProductImage product={product} />

                    <div className="mt-5 flex-1 flex flex-col">
                      <span className="self-start inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-4 py-1.5 text-sm font-extrabold uppercase tracking-widest text-[var(--accent)] shadow-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                        {product.subtitle}
                      </span>
                      <h2 className="mt-3 text-2xl font-bold text-[var(--primary)] tracking-tight">
                        {product.name}
                      </h2>
                      <p className="mt-1 text-sm font-semibold text-[var(--primary)]/70">
                        {product.dose}
                      </p>

                      <p className="mt-4 text-[var(--primary)]/70 text-sm leading-relaxed">
                        {product.description}
                      </p>

                      {product.preorder ? (
                        <>
                        <div className="mt-5 flex items-center gap-2 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/40 px-3 py-2.5">
                          <span className="relative flex h-2.5 w-2.5 shrink-0">
                            <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75 animate-ping" />
                            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--accent-dark)]" />
                          </span>
                          <p className="text-sm font-bold text-[var(--accent-dark)]">
                            Pre-Order{" "}
                            <span className="text-[var(--accent-dark)]/50">•</span>{" "}
                            Only{" "}
                            <span className="font-extrabold">
                              {currentStock(product.startStock, {
                                step: product.stockStep,
                                anchorMs: product.stockAnchorMs,
                                minimum: product.stockMinimum,
                              })}
                            </span>{" "}
                            vials remaining
                            {product.shipsBy ? (
                              <>
                                {" "}
                                <span className="text-[var(--accent-dark)]/50">
                                  •
                                </span>{" "}
                                Ships{" "}
                                <span className="font-extrabold">
                                  {product.shipsBy}
                                </span>
                              </>
                            ) : null}
                          </p>
                        </div>
                        <p className="mt-2 flex items-start gap-1.5 text-xs text-[var(--primary)]/60 leading-relaxed">
                          <svg
                            className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-[var(--accent-dark)]"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M9 17a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0z"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 001 1h1m-2-8h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01.052.316V16a1 1 0 01-1 1h-1"
                            />
                          </svg>
                          <span>
                            Ships separately on{" "}
                            <span className="font-semibold text-[var(--primary)]/75">
                              {product.shipsBy ?? "its release date"}
                            </span>
                            . Add it alongside any in-stock vials and those go out
                            right away — your pre-order follows when it&rsquo;s
                            ready, with{" "}
                            <span className="font-semibold text-[var(--primary)]/75">
                              free shipping
                            </span>{" "}
                            on both.
                          </span>
                        </p>
                        </>
                      ) : (
                        <div className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5">
                          <span className="relative flex h-2.5 w-2.5 shrink-0">
                            <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
                            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                          </span>
                          <p className="text-sm font-bold text-emerald-700">
                            In Stock{" "}
                            <span className="text-emerald-700/50">•</span> Only{" "}
                            <span className="font-extrabold">
                              {currentStock(product.startStock, {
                                step: product.stockStep,
                                anchorMs: product.stockAnchorMs,
                                minimum: product.stockMinimum,
                              })}
                            </span>{" "}
                            left{" "}
                            <span className="text-emerald-700/50">•</span> Ships
                            within 24 hrs
                          </p>
                        </div>
                      )}

                      <div className="mt-5 pt-5 border-t border-[var(--border)]">
                        {product.id === "retatrutide" ? (
                          <RetaCardBuy
                            initial={initialSale}
                            slug={product.id}
                            priceId={SINGLES_PRICE_IDS[product.id]}
                            name={product.name}
                            dose={product.dose}
                            unitPriceCents={product.priceCents}
                            image={product.image}
                            fallback={
                              <>
                                <div className="flex items-end justify-between gap-4 mb-4">
                                  <div>
                                    <p className="text-xs font-medium uppercase tracking-wider text-[var(--primary)]/50">
                                      Price
                                    </p>
                                    <p className="text-3xl font-bold text-[var(--primary)]">
                                      {product.price}
                                    </p>
                                  </div>
                                  {(initialSale.live || BULK_DISCOUNTS_LIVE) && (
                                    <span className="inline-flex items-center rounded-full bg-[var(--accent)]/15 px-2.5 py-1 text-[11px] font-bold text-[var(--accent-dark)]">
                                      {initialSale.live
                                        ? "Stack 2+ vials, save up to 40%"
                                        : `Buy 2+, save up to ${BULK_MAX_PCT}%`}
                                    </span>
                                  )}
                                </div>
                                <AddToCartButton
                                  slug={product.id}
                                  priceId={SINGLES_PRICE_IDS[product.id]}
                                  name={product.name}
                                  dose={product.dose}
                                  unitPriceCents={product.priceCents}
                                  image={product.image}
                                  preorder={product.preorder}
                                  shipsBy={product.shipsBy}
                                />
                              </>
                            }
                          />
                        ) : (
                          <>
                        <div className="flex items-end justify-between gap-4 mb-4">
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wider text-[var(--primary)]/50">
                              Price
                            </p>
                            <p className="text-3xl font-bold text-[var(--primary)]">
                              {product.price}
                            </p>
                          </div>
                          {(initialSale.live || BULK_DISCOUNTS_LIVE) && (
                            <span className="inline-flex items-center rounded-full bg-[var(--accent)]/15 px-2.5 py-1 text-[11px] font-bold text-[var(--accent-dark)]">
                              {initialSale.live
                                ? "Stack 2+ vials, save up to 40%"
                                : `Buy 2+, save up to ${BULK_MAX_PCT}%`}
                            </span>
                          )}
                        </div>
                        <AddToCartButton
                          slug={product.id}
                          priceId={SINGLES_PRICE_IDS[product.id]}
                          name={product.name}
                          dose={product.dose}
                          unitPriceCents={product.priceCents}
                          image={product.image}
                          preorder={product.preorder}
                          shipsBy={product.shipsBy}
                        />
                          </>
                        )}

                        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-[var(--accent-dark)]">
                          <svg
                            className="w-3.5 h-3.5 flex-shrink-0"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={3}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                          1-on-1 coaching + custom dosing included
                        </p>

                        {product.preorder ? (
                          <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-xs text-[var(--primary)]/55 leading-relaxed">
                            <svg
                              className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-[var(--primary)]/45"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Orders are guaranteed. Cancel anytime before shipment
                            for a full refund.
                          </p>
                        ) : (
                          <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-xs text-[var(--primary)]/55 leading-relaxed">
                            <svg
                              className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-[var(--primary)]/45"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Lab-tested 99%+ purity. Batch documentation included.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-10 flex flex-col items-center gap-4">
                <ViewCartButton variant="inline" />
                <p className="text-center text-sm text-[var(--primary)]/50">
                  For laboratory research only. Not for human consumption.
                </p>
              </div>
            </Container>
          </Section>

          {/* System CTA */}
          <Section className="bg-gradient-to-br from-[var(--primary)] to-[var(--primary-light)] text-white">
            <Container>
              <div className="max-w-3xl mx-auto text-center">
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                  Most people don&rsquo;t run this alone.
                </h2>

                <div className="mt-8 space-y-4 text-lg text-white/80">
                  <p>
                    Ordering a single vial doesn&rsquo;t mean going it alone.
                  </p>
                  <p>
                    Every order — even one vial — comes with ongoing 1-on-1
                    coaching for your nutrition and training, plus custom dosing
                    guidance dialed in for you with our calculator and a coach.
                  </p>
                </div>

                {/* Coaching + custom dosing included */}
                <div className="mt-10 grid sm:grid-cols-2 gap-4 text-left">
                  <div className="p-6 rounded-3xl bg-white/10 backdrop-blur border border-white/10">
                    <h3 className="text-lg font-bold text-[var(--accent)]">
                      Ongoing 1-on-1 Coaching
                    </h3>
                    <p className="mt-2 text-white/80 leading-relaxed">
                      A real coach in your corner for nutrition and training —
                      not a forum, not a bot.
                    </p>
                  </div>
                  <div className="p-6 rounded-3xl bg-white/10 backdrop-blur border border-white/10">
                    <h3 className="text-lg font-bold text-[var(--accent)]">
                      Custom Dosing Guidance
                    </h3>
                    <p className="mt-2 text-white/80 leading-relaxed">
                      Your dose tailored to you with our calculator and a coach
                      to review it — never a generic chart.
                    </p>
                  </div>
                </div>

                <div className="mt-6 p-6 sm:p-8 rounded-3xl bg-white/10 backdrop-blur border border-white/10">
                  <p className="text-white/90 text-lg leading-relaxed">
                    The full{" "}
                    <span className="font-bold text-[var(--accent)]">
                      POWER CUT
                      <span className="text-[0.6em] align-super">™</span>
                    </span>{" "}
                    system includes this plus the complementary components,
                    already structured together.
                  </p>
                </div>

                <a
                  href="/"
                  className="btn-accent inline-flex h-auto sm:h-20 items-center justify-center gap-2 sm:gap-3 rounded-2xl px-5 sm:px-14 py-4 sm:py-0 text-sm sm:text-2xl font-extrabold uppercase tracking-normal sm:tracking-wide leading-tight mt-10 shadow-2xl ring-4 ring-[var(--accent)]/30 animate-pulse-slow text-center max-w-full"
                >
                  View Full System
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 sm:w-6 sm:h-6 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={3}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M17 8l4 4m0 0l-4 4m4-4H3"
                    />
                  </svg>
                </a>
              </div>
            </Container>
          </Section>
        </main>

        {/* Footer */}
        <footer className="bg-[var(--primary)] text-white">
          <Container className="py-12">
            <div className="text-center pb-8 border-b border-white/10">
              <p className="text-sm text-white/60">
                {siteCopy.footer.productDisclaimer}
              </p>
            </div>
            <div className="py-8 border-b border-white/10">
              <div className="flex items-center justify-center">
                <a href="/" className="flex items-center gap-2 font-bold text-lg">
                  <img
                    src="/logo.png"
                    alt="Peak State Labs Logo"
                    className="h-7 w-7 rounded-lg"
                  />
                  <span>{siteCopy.brand.name}</span>
                </a>
              </div>
            </div>
            <div className="pt-8">
              <p className="text-xs text-white/50 leading-relaxed max-w-4xl mx-auto text-center">
                {siteCopy.footer.disclaimer}
              </p>
              <p className="text-xs text-white/40 text-center mt-6">
                &copy; {new Date().getFullYear()} {siteCopy.footer.copyrightName}.
                All rights reserved.
              </p>
            </div>
          </Container>
        </footer>

        <CartDrawer />
      </div>
    </CartProvider>
  );
}
