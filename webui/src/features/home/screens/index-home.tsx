import { useAppStore } from "@/store"
import { isSignedIn } from "@/lib/auth"
import { LandingPage } from "./landing-page"
import { HomePage } from "./home"


/**
 * Root route (`/`) — signed-out web visitors get the product landing page;
 * signed-in users keep the full workspace and chat home.
 */
export function IndexHome() {
  const userId = useAppStore((s) => s.userId)
  return isSignedIn(userId) ? (
    <HomePage />
  ) : (
    <LandingPage />
  )
}
