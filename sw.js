// Offline-Speicher. Bei jeder neuen Version die Zahl erhöhen.
const CACHE = "bodenplan-093";
const FILES = ["./", "./index.html", "./app.js", "./style.css", "./verlegung.js", "./boden.js", "./moebel.js", "./moebel-icons.png", "./menu.js", "./ansicht.js", "./boeden.js", "./trennlinie.js", "./pwa.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon.svg"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  // nur eigene alte Speicher löschen, nicht die anderer Apps auf gjevat1.github.io
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("bodenplan-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(hit =>
    hit || fetch(e.request).catch(() => e.request.mode === "navigate" ? c.match("./index.html") : Response.error()))));
});
