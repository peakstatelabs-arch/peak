import { Container } from "@/app/components/Container";
import { Section } from "@/app/components/Section";
import { formatUsd } from "@/app/lib/money";
import { SALE_NAME } from "@/app/lib/sale";
import { powerCutPrice } from "@/app/lib/powerCutPricing";
import { getSalePhase } from "@/app/lib/salePhaseServer";
import { RetaPreorderBadge } from "@/app/components/reta/RetaPreorderBadge";
import {
  STACKS,
  STACK_ORDER,
  stackFromPrice,
  priceLines,
  linesFor,
  type StackSlug,
} from "@/app/lib/bfStacks";

/** "Explore the other stacks" grid + POWER CUT™ + build-your-own. */
export async function OtherStacks({
  current,
  title = "Explore Every Black Friday Stack",
  hidePowerCut = false,
}: {
  current?: StackSlug;
  title?: string;
  hidePowerCut?: boolean;
}) {
  const phase = await getSalePhase();
  // The everyday site that follows the sale: regular prices, savings vs.
  // buying the vials separately.
  const everyday = phase === "new";
  // Titles are written with "Black Friday"; show the current sale's name
  // (none on the everyday site: "Explore Every Stack").
  title = everyday
    ? title.replace("Black Friday ", "")
    : title.replace("Black Friday", SALE_NAME[phase]);
  const pc = powerCutPrice("single", !everyday);
  const pcBest = powerCutPrice("triple", !everyday);
  const pcPct = everyday ? pcBest.pct : pc.pct;
  const pcCard = [
    {
      key: "powercut",
      name: "POWER CUT™",
      tagline: "Burn fat and build lean muscle — the full recomposition.",
      href: everyday ? "/getpowercut?tier=1" : "/powercutsale?tier=1",
      image: "/power-cut-stack-v2.webp",
      from: pc.price,
      pct: pcPct,
      reta: true,
    },
  ];
  const cards = [
    ...(hidePowerCut ? [] : pcCard),
    ...STACK_ORDER.filter((s) => s !== current).map((s) => {
      const st = STACKS[s];
      const p = stackFromPrice(st, phase === "new" ? phase : true);
      // Everyday: badge the biggest saving (largest size), "Save up to N%".
      const best = everyday
        ? priceLines(linesFor(st.items, st.sizes[st.sizes.length - 1].sets), phase)
        : p;
      return {
        key: s,
        name: st.name,
        tagline: st.tagline,
        href: st.path,
        // See-through photo of a 1× stack (works on light and dark pages).
        image: st.heroBySets?.[st.defaultHeroSets ?? 1] ?? st.hero,
        from: p.price,
        pct: best.pct,
        reta: st.items.includes("retatrutide"),
      };
    }),
  ];

  return (
    <Section className="bg-white">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-sm font-bold uppercase tracking-wider text-[var(--accent-dark)]">
            Mix &amp; match — every vial counts toward your discount
          </p>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight">{title}</h2>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <a
              key={c.key}
              href={c.href}
              className="group flex items-center gap-4 rounded-3xl border border-[var(--border)] bg-[var(--muted)] p-4 transition-colors hover:border-[var(--accent)]"
            >
              <img
                src={c.image}
                alt=""
                aria-hidden="true"
                className="h-20 w-20 flex-shrink-0 rounded-2xl bg-white object-contain"
                loading="lazy"
              />
              <div className="min-w-0">
                <p className="text-lg font-extrabold text-[var(--primary)]">{c.name}</p>
                {c.reta && <RetaPreorderBadge size="xs" className="mb-1" />}
                <p className="text-sm text-[var(--primary)]/70 leading-snug">{c.tagline}</p>
                <p className="mt-1.5 text-sm font-bold text-[var(--primary)]">
                  From {formatUsd(c.from)}{" "}
                  {c.pct > 0 && (
                    <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      {everyday ? `Save up to ${c.pct}%` : `${c.pct}% off`}
                    </span>
                  )}
                </p>
              </div>
            </a>
          ))}
          <a
            href="/buildyourstack"
            className="flex items-center justify-center rounded-3xl border-2 border-dashed border-[var(--accent)] p-6 text-center transition-colors hover:bg-[var(--accent)]/10"
          >
            <span>
              <span className="block text-lg font-extrabold text-[var(--primary)]">
                Build your own stack
              </span>
              <span className="mt-1 block text-sm text-[var(--primary)]/70">
                {everyday
                  ? "Pick any vials. 2 = 10% off · 3 = 15% · 4+ = 20%"
                  : "Pick any vials. 1 = 20% off · 2 = 30% · 3 = 35% · 4+ = 40%"}
              </span>
            </span>
          </a>
        </div>
      </Container>
    </Section>
  );
}
