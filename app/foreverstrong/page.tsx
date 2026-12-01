import { phaseMetadata } from "@/app/lib/saleShareImage";
import { StackPage } from "@/app/components/sale/StackPage";

export const dynamic = "force-dynamic";

export const generateMetadata = phaseMetadata(
  { title: "FOREVER STRONG Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs", description: "The FOREVER STRONG stack: BPC-157 + TB-500, CJC-1295 + Ipamorelin and KPV stack. Cyber Monday pricing — save up to 40% when you stack.", noindex: true },
  { title: "FOREVER STRONG Stack | Peak State Labs", description: "The FOREVER STRONG stack: BPC-157 + TB-500, CJC-1295 + Ipamorelin and KPV. Save up to 20% when you stack." },
);

export default function ForeverstrongPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StackPage slug="foreverstrong" searchParams={searchParams} />;
}
