const CACHE_NAME = "snapin-shell-2026-12-26-56";
const SHELL_FILES = [
  "./",
  "./index.html",
  "./style.css?v=2026.12.26.56",
  "./app.js?v=2026.12.26.56",
  "./manifest.json?v=2026122656",
  "./snapin-logo.png?v=2026122656"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(SHELL_FILES.map(async path => {
      const request = new Request(new URL(path, self.registration.scope).href, { cache: "reload" });
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response);
    }));
    await self.skipWaiting();
  })());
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

  // Explicit version checks and manual update URLs must always reach GitHub Pages.
  if (url.searchParams.has("snapin-version-check") || url.searchParams.has("snapin-build") || url.searchParams.has("fresh")) {
    event.respondWith(fetch(request));
    return;
  }

  // App shell: serve instantly from Cache Storage, then refresh quietly in background.
  const cachePromise = caches.open(CACHE_NAME);
  const refreshPromise = cachePromise.then(cache => fetch(request).then(async response => {
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  }));
  event.waitUntil(refreshPromise.catch(() => {}));

  event.respondWith((async () => {
    const cache = await cachePromise;
    const cached = await cache.match(request);
    if (cached) return cached;

    try {
      return await refreshPromise;
    } catch (error) {
      if (request.mode === "navigate") {
        const fallback = await cache.match("./index.html");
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
    icon: payload.icon || "./snapin-logo.png?v=2026122435",
    badge: payload.badge || "./snapin-logo.png?v=2026122435",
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
