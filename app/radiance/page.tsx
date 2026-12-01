import { phaseMetadata } from "@/app/lib/saleShareImage";
import { StackPage } from "@/app/components/sale/StackPage";

export const dynamic = "force-dynamic";

export const generateMetadata = phaseMetadata(
  { title: "RADIANCE Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs", description: "The RADIANCE stack: GHK-Cu, KPV and BPC-157 + TB-500 skin and gut stack. Cyber Monday pricing — save up to 40% when you stack.", noindex: true },
  { title: "RADIANCE Stack — Skin & Gut | Peak State Labs", description: "The RADIANCE stack: GHK-Cu, KPV and BPC-157 + TB-500. Save up to 20% when you stack." },
);

export default function RadiancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StackPage slug="radiance" searchParams={searchParams} />;
}
