import type { Metadata } from "next";
import { saleShareMeta } from "@/app/lib/saleShareImage";
import { StackPage } from "@/app/components/sale/StackPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SHRED Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs",
  description: "The SHRED stack: Retatrutide fat-loss stack. Cyber Monday pricing — save up to 40% when you stack.",
  robots: { index: false },
  ...saleShareMeta("SHRED Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs", "The SHRED stack: Retatrutide fat-loss stack. Cyber Monday pricing — save up to 40% when you stack."),
};

export default function ShredPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StackPage slug="shred" searchParams={searchParams} />;
}
