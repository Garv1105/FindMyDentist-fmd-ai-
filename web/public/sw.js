// Repeat visits reuse this device's copy of built files and pictures. Pages always come from the network (an old page
// could ask for files a new release removed); the saved public ones open only when there's no connection. Never the API, the clinic, the admin or anything with a query string.
const CACHE = "fmd-1"; // change to drop every saved copy
const PAGES = ["/", "/explore", "/dentists", "/jobs", "/assistant", "/login", "/scholar"];
const MAX = 250;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

async function save(req, res) {
  if (!res.ok || res.redirected || res.type !== "basic") return;
  const c = await caches.open(CACHE);
  await c.put(req, res);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) await c.delete(k); // oldest first
}

self.addEventListener("fetch", (e) => {
  const { request: r } = e;
  const u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || r.headers.has("range")) return;
  const page = r.mode === "navigate" && !u.search && PAGES.includes(u.pathname);
  // built files never change under one name; pictures may, so they refresh behind the saved copy
  const built = u.pathname.startsWith("/_next/static/");
  const picture = u.pathname.startsWith("/_next/image") || u.pathname.startsWith("/img/") || u.pathname.startsWith("/models/stills/");
  if (!page && !built && !picture) return;
  e.respondWith(
    (async () => {
      const fresh = () => fetch(r).then((res) => (e.waitUntil(save(r, res.clone()).catch(() => undefined)), res));
      const hit = await (await caches.open(CACHE)).match(r);
      if (hit && built) return hit;
      if (page) return fresh().catch(() => hit ?? Response.error());
      if (!hit) return fresh();
      e.waitUntil(fresh().catch(() => undefined));
      return hit;
    })(),
  );
});
