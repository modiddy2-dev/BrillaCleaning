const CACHE = "brilla-shell-v2";
const SHELL = ["/", "/owner/login", "/cleaner/login", "/manifest.webmanifest", "/owner.webmanifest", "/cleaner.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  // Schedule pages are read fresh. Do not keep a copy for later.
  if (url.pathname.startsWith("/owner") || url.pathname.startsWith("/cleaner")) {
    event.respondWith(fetch(request));
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && request.mode === "navigate") {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode !== "navigate") return Response.error();
        if (url.pathname.startsWith("/owner")) return (await caches.match("/owner/login")) || Response.error();
        if (url.pathname.startsWith("/cleaner")) return (await caches.match("/cleaner/login")) || Response.error();
        return (await caches.match("/")) || Response.error();
      }),
  );
});
