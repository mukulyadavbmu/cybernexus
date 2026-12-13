/* CyberNexus Service Worker (Roadmap Phase 11 — Offline Support)
 * Security rules:
 * - Caches only public same-origin app shell & static assets cleanly in versioned caches.
 * - Strictly bypasses non-GET requests, cross-origin URLs, Authorization headers,
 *   and Supabase API/auth/storage/function endpoints so no private/draft/admin data is cached.
 */

const CACHE_VERSION = "v1";
const STATIC_CACHE = `cybernexus-static-${CACHE_VERSION}`;
const RUNTIME_ASSET_CACHE = `cybernexus-assets-${CACHE_VERSION}`;

const PRECACHE_SHELL_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/offline-fallback.html",
  "/icons/cybernexus.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

function isSensitiveOrApiRequest(requestUrl, request) {
  if (request.headers && request.headers.has("authorization")) {
    return true;
  }
  const path = requestUrl.pathname;
  if (
    path.startsWith("/rest/v1/") ||
    path.startsWith("/auth/v1/") ||
    path.startsWith("/storage/v1/") ||
    path.startsWith("/functions/v1/") ||
    path === "/sw.js"
  ) {
    return true;
  }
  return false;
}

function isStaticAssetPath(pathname) {
  return (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/manifest.webmanifest" ||
    /\.(?:js|mjs|css|woff2?|ttf|svg|png|jpg|jpeg|webp|ico)$/i.test(pathname)
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_SHELL_URLS.map((url) => cache.add(new Request(url, { cache: "reload" })))
      );
    })
  );
});

self.addEventListener("activate", (event) => {
  const expected = new Set([STATIC_CACHE, RUNTIME_ASSET_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !expected.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== "object") return;

  if (payload.type === "SKIP_WAITING") {
    void self.skipWaiting();
    return;
  }

  if (payload.type === "CLEAR_RUNTIME_CACHES") {
    event.waitUntil(caches.delete(RUNTIME_ASSET_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) {
    return;
  }

  if (isSensitiveOrApiRequest(url, request)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && url.pathname !== "/admin") {
            const clone = response.clone();
            void caches.open(STATIC_CACHE).then((cache) => cache.put("/index.html", clone));
          }
          return response;
        })
        .catch(async () => {
          const shell = await caches.match("/index.html");
          if (shell) return shell;
          const fallback = await caches.match("/offline-fallback.html");
          return (
            fallback ||
            new Response("Offline — CyberNexus shell unavailable.", {
              status: 503,
              headers: { "Content-Type": "text/plain" },
            })
          );
        })
    );
    return;
  }

  if (isStaticAssetPath(url.pathname)) {
    event.respondWith(
      caches.match(request).then(async (cached) => {
        if (cached) return cached;
        try {
          const networkResp = await fetch(request);
          if (networkResp && networkResp.ok && networkResp.type === "basic") {
            const cache = await caches.open(RUNTIME_ASSET_CACHE);
            void cache.put(request, networkResp.clone());
          }
          return networkResp;
        } catch {
          return new Response("", { status: 504 });
        }
      })
    );
  }
});
