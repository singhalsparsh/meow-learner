"use client";

import { useEffect } from "react";

/**
 * Registers the offline service worker. Production-only: in development the
 * dev server is the source of truth and a service worker would fight HMR.
 * Only needed for the judge's offline toolchain cache (B7).
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // SW registration is best-effort; the app works without it.
    });
  }, []);
  return null;
}
