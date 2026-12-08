/* ApnaKart service worker: makes the site installable and keeps the app shell working offline.
   It never caches the API (/api) or uploads, so orders, prices, OTPs and locations are always live.
   Bump VERSION to force every device to refresh its cache. */
const VERSION = "ak-v1";
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const PRECACHE = ["/offline.html", "/icons/icon-192.png", "/favicon.png", "/logo.svg"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/uploads/") || url.pathname === "/sw.js") return;

  // Pages: network first so a new version shows at once; last good copy, then the offline page, when there is no network
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(SHELL).then(c => c.put("/", copy)); return res; })
        .catch(() => caches.match("/").then(r => r || caches.match("/offline.html")))
    );
    return;
  }

  // Built files have a hash in their name and never change: cache first
  if (url.pathname.startsWith("/assets/")) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(ASSETS).then(c => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  // Icons and other small files: show the cached copy, refresh it in the background
  e.respondWith(
    caches.match(req).then(hit => {
      const fresh = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); } return res; }).catch(() => hit);
      return hit || fresh;
    })
  );
});
