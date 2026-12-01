import { phaseMetadata } from "@/app/lib/saleShareImage";
import { StackPage } from "@/app/components/sale/StackPage";

export const dynamic = "force-dynamic";

export const generateMetadata = phaseMetadata(
  { title: "SHRED Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs", description: "The SHRED stack: Retatrutide fat-loss stack. Cyber Monday pricing — save up to 40% when you stack.", noindex: true },
  { title: "SHRED Stack — Retatrutide | Peak State Labs", description: "The SHRED stack: Retatrutide fat-loss stack. Save up to 20% when you stack." },
);

export default function ShredPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StackPage slug="shred" searchParams={searchParams} />;
}
