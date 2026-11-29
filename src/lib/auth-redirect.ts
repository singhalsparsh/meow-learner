/**
 * Single source of truth for where an authenticated user lands after auth
 * flows. Used by the proxy pass-through so the signed-in redirect does not
 * depend on Clerk's client-side JS.
 */
export const AFTER_AUTH_REDIRECT = "/learn";
