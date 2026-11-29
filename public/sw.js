/* Meow-learn service worker (production only — registered by
 * ServiceWorkerRegister). Purpose: make the client-side judge work offline
 * once the toolchain has been downloaded, and keep last-seen navigations
 * available. Network-first so online behaviour is unchanged; the runtime
 * assets (/clang/, /pyodide/) and _next build assets are cached as they are
 * fetched, and served from cache if the network drops.
 */
const CACHE = "mow-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function isCacheablePath(pathname) {
  return (
    pathname.startsWith("/clang/") ||
    pathname.startsWith("/wasm/") ||
    pathname.startsWith("/pyodide/") ||
    pathname.startsWith("/_next/")
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            return caches.match(new Request("/learn/two-sum"));
          }),
        ),
    );
    return;
  }

  if (isCacheablePath(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});
