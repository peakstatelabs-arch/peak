import type { Metadata } from "next";
import { StackPage } from "@/app/components/sale/StackPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "RADIANCE Stack — Black Friday & Cyber Monday Sale, Up To 60% Off Stacks | Peak State Labs",
  description: "The RADIANCE stack: GHK-Cu, KPV and BPC-157 + TB-500 skin and gut stack. Black Friday & Cyber Monday pricing — save up to 40% when you stack.",
  robots: { index: false },
};

export default function RadiancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StackPage slug="radiance" searchParams={searchParams} />;
}
