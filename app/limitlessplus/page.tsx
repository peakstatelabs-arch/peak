import type { Metadata } from "next";
import { saleShareMeta } from "@/app/lib/saleShareImage";
import { StackPage } from "@/app/components/sale/StackPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LIMITLESS+ Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs",
  description: "The LIMITLESS+ stack: NAD+, BPC-157 + TB-500 and KPV energy and gut stack. Cyber Monday pricing — save up to 40% when you stack.",
  robots: { index: false },
  ...saleShareMeta("LIMITLESS+ Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs", "The LIMITLESS+ stack: NAD+, BPC-157 + TB-500 and KPV energy and gut stack. Cyber Monday pricing — save up to 40% when you stack."),
};

export default function LimitlessplusPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StackPage slug="limitlessplus" searchParams={searchParams} />;
}
