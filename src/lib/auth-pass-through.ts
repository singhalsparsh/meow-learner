import { AFTER_AUTH_REDIRECT } from "@/lib/auth-redirect";

/**
 * Pure decision helper for the proxy pass-through (kept separate so the
 * signed-in redirect logic is unit-testable without a Clerk session).
 *
 * Returns a redirect target when a request to an auth page is already
 * authenticated; otherwise `null` (let the page render).
 */
export function resolveAuthPageRedirect(
  pathname: string,
  userId: string | null | undefined,
): string | null {
  const isAuthPage =
    pathname === "/sign-in" ||
    pathname.startsWith("/sign-in/") ||
    pathname === "/sign-up" ||
    pathname.startsWith("/sign-up/");

  if (isAuthPage && userId) {
    return AFTER_AUTH_REDIRECT;
  }
  return null;
}
