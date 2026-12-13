const cacheName = "karman-shell-v4";
const shell = [
  "./",
  "./index.html",
  "./style.css",
  "./icons.js",
  "./model.js",
  "./app.js",
  "./manifest.webmanifest",
  "./apple.png",
  "./icon.png",
  "./small.png",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        shell.map((path) => new Request(path, { cache: "reload" })),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("karman-shell-") && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method === "GET" &&
    shell.some(
      (path) =>
        new URL(path, self.registration.scope).pathname === url.pathname,
    ) &&
    url.origin === self.location.origin
  )
    e.respondWith(
      caches
        .open(cacheName)
        .then((cache) => cache.match(e.request, { ignoreSearch: true }))
        .then((hit) => hit || fetch(e.request)),
    );
});
