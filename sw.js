const CACHE_NAME = "snapin-shell-2026-12-24-38";

self.addEventListener("install", event => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("snapin-shell-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      // Unique query prevents an old installed start_url or browser HTTP cache
      // from repeatedly serving yesterday's index.html or app assets.
      const freshUrl = new URL(url.href);
      freshUrl.searchParams.set("__snapin_network", String(Date.now()));
      const freshRequest = new Request(freshUrl.href, {
        method: "GET",
        headers: request.headers,
        credentials: "same-origin",
        redirect: "follow",
        cache: "no-store"
      });
      const response = await fetch(freshRequest);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === "navigate") {
        const fallback = await caches.match("./index.html");
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
