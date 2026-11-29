import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { resolveAuthPageRedirect } from "@/lib/auth-pass-through";

/**
 * Clerk gate for the app area. Next.js 16 renamed Middleware → Proxy;
 * the file is `src/proxy.ts` (amendment 5 substitution, logged in the report).
 *
 * - `/learn*` is protected — the gate is never weakened.
 * - `/sign-in*` and `/sign-up*`: when the request is already authenticated,
 *   redirect server-side to AFTER_AUTH_REDIRECT (302) before any page renders.
 *   This deterministically kills the "authenticated user sits on /sign-in"
 *   loop without relying on Clerk's client JS, and keeps the marketing CTA a
 *   plain link to /sign-in.
 * - `/api/sync/*` is matched so clerkMiddleware populates request data (the
 *   sync route handlers call `auth()` and enforce 401 themselves); the webhook
 *   route is intentionally excluded — it verifies via svix instead.
 */
/**
 * Dev-only e2e bypass (B5.4): when `MEOW_E2E_MODE=true` (set by the Playwright
 * webServer) and the request carries `x-meow-e2e: 1`, /learn gates are skipped
 * so the test can exercise the real page without a Clerk session. This is
 * strictly opt-in — production never sets the env, so the gate is unchanged.
 */
const E2E_MODE = process.env.MEOW_E2E_MODE === "true";

export default clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl;

  if (pathname === "/learn" || pathname.startsWith("/learn/")) {
    if (E2E_MODE && req.headers.get("x-meow-e2e") === "1") {
      return;
    }
    await auth.protect();
    return;
  }

  // `auth` is callable in the middleware handler (v7) — resolve it to read the
  // session before redirecting authenticated users off the auth pages.
  const { userId } = await auth();
  const redirectTarget = resolveAuthPageRedirect(pathname, userId);
  if (redirectTarget) {
    return NextResponse.redirect(new URL(redirectTarget, req.url), 302);
  }
});

export const config = {
  matcher: [
    "/learn/:path*",
    "/sign-in/:path*",
    "/sign-up/:path*",
    "/api/sync/:path*",
  ],
};
