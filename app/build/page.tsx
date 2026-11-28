import type { Metadata } from "next";
import { saleShareMeta } from "@/app/lib/saleShareImage";
import { StackPage } from "@/app/components/sale/StackPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "BUILD Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs",
  description: "The BUILD stack: BPC-157 + TB-500 and CJC-1295 + Ipamorelin lean muscle stack. Cyber Monday pricing — save up to 40% when you stack.",
  robots: { index: false },
  ...saleShareMeta("BUILD Stack — Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs", "The BUILD stack: BPC-157 + TB-500 and CJC-1295 + Ipamorelin lean muscle stack. Cyber Monday pricing — save up to 40% when you stack."),
};

export default function BuildPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StackPage slug="build" searchParams={searchParams} />;
}
