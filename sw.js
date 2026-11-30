// Clevimo service worker.
//
// The first version of this file was cache-first for everything with a fixed
// cache name, so an installed copy never picked up a new build. Navigations
// now go to the network first and only fall back to the cache when offline,
// and the cache name carries a version so old shells are dropped on activate.

const VERSION = "clevimo-v2.6.2";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      Promise.all(
        SHELL.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => {})
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      const stale = keys.filter((k) => k !== VERSION);
      return Promise.all(stale.map((k) => caches.delete(k))).then(() =>
        self.clients.claim().then(() => {
          // An installed copy that is still running the old shell cannot know
          // it is stale, so send it back through the network once.
          if (!stale.length) return;
          return self.clients
            .matchAll({ type: "window" })
            .then((clients) =>
              Promise.all(
                clients.map((client) =>
                  client.navigate(client.url).catch(() => {})
                )
              )
            );
        })
      );
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Pages: always try the network so a published update is seen immediately.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put("./index.html", copy));
          return response;
        })
        .catch(() =>
          caches
            .match("./index.html")
            .then((hit) => hit || caches.match("./"))
            .then((hit) => hit || Response.error())
        )
    );
    return;
  }

  // Static assets: serve from cache, refresh in the background.
  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
