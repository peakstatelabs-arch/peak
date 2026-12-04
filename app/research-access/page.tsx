import type { Metadata } from "next";
import { AccessPage } from "@/app/signup/AccessPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Peak State Labs — Research Access`,
  description:
    "Create your free account to view live pricing, third-party COAs, and 99%+ purity docs. Materials are supplied strictly for laboratory research and non-human use.",
};

// Same page as /signup, plus "Continue to the shop" for visitors who skip.
export default function ResearchAccessPage() {
  return <AccessPage variant="research" />;
}
