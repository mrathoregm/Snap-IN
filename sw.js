const CACHE_NAME = "snapin-shell-2026-12-24-29";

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


/* Web Push: notifications can arrive while Snap IN is closed or in background. */
self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data?.text?.() || "You have a new notification." };
  }

  const title = payload.title || "Snap IN";
  const options = {
    body: payload.body || "You have a new notification.",
    icon: payload.icon || "./snapin-logo.png?v=2026122429",
    badge: payload.badge || "./snapin-logo.png?v=2026122429",
    tag: payload.tag || "snapin-push-" + (payload.notificationId || Date.now()),
    renotify: Boolean(payload.renotify),
    data: { url: payload.url || "./index.html", notificationId: payload.notificationId || null },
    vibrate: [180, 80, 180]
  };
  event.waitUntil((async () => {
    await self.registration.showNotification(title, options);
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    windows.forEach(client => {
      if (client.url.startsWith(self.registration.scope)) client.postMessage({ type: "SNAPIN_PUSH_RECEIVED", notificationType: payload.type || "general" });
    });
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || "./index.html", self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.registration.scope) && "focus" in client) {
        await client.focus();
        if ("navigate" in client && client.url !== targetUrl) await client.navigate(targetUrl);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});
