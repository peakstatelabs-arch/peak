import type { Metadata } from "next";
import { AccessPage } from "./AccessPage";

export const metadata: Metadata = {
  title: `Peak State Labs — Research Access`,
  description:
    "Create your free account to view live pricing, third-party COAs, and 99%+ purity docs. Materials are supplied strictly for laboratory research and non-human use.",
  // Campaign landing page (ads, email, SMS) — keep it out of search results.
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// No way to skip: creating an account (or signing in) is the only path.
export default function SignupPage() {
  return <AccessPage variant="signup" />;
}
