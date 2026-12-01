import { phaseMetadata } from "@/app/lib/saleShareImage";
import { StackPage } from "@/app/components/sale/StackPage";

export const dynamic = "force-dynamic";

export const generateMetadata = phaseMetadata(
  { title: "LIMITLESS Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs", description: "The LIMITLESS stack: NAD+ and BPC-157 + TB-500 energy and focus stack. Cyber Monday pricing — save up to 40% when you stack.", noindex: true },
  { title: "LIMITLESS Stack — Energy & Focus | Peak State Labs", description: "The LIMITLESS stack: NAD+ and BPC-157 + TB-500. Save up to 20% when you stack." },
);

export default function LimitlessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StackPage slug="limitless" searchParams={searchParams} />;
}
