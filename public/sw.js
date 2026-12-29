const CACHE_NAME = "prysm-static-v2";
const STATIC_ASSETS = [
  "/mark.svg",
  "/manifest.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Authenticated pages, API responses and live streams must go to the network.
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      !STATIC_ASSETS.includes(url.pathname) || url.search) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => (await cache.match(request)) || fetch(request)),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.delete("prysm-v1").then(() => self.clients.claim()),
  );
});
