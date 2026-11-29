import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Clerk gate for the app area. Next.js 16 renamed Middleware → Proxy;
 * the file is `src/proxy.ts` (amendment 5 substitution, logged in the report).
 *
 * We match the `/learn` prefix manually instead of the deprecated
 * `createRouteMatcher` (Clerk 7.10 marks it for removal). The gate is never
 * weakened: every `/learn*` request must pass `auth.protect()`.
 *
 * `/api/sync/*` is also matched so clerkMiddleware populates the request data
 * (the sync route handlers call `auth()` and enforce 401 themselves); the
 * webhook route is intentionally excluded — it verifies via svix instead.
 */
export default clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl;
  if (pathname === "/learn" || pathname.startsWith("/learn/")) {
    await auth.protect();
  }
});

export const config = {
  matcher: ["/learn/:path*", "/api/sync/:path*"],
};
