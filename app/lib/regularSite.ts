// Remembers that this visitor made a choice (took the quiz, bought, or picked
// "continue to the regular site"), so on the everyday site "/" goes straight
// to the regular home page for 30 days instead of the quiz landing page.
import { REGULAR_SITE_COOKIE } from "./sale";

export function rememberRegularSite(): void {
  try {
    document.cookie = `${REGULAR_SITE_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
  } catch {
    // cookies blocked — they'll just see the quiz page again
  }
}
