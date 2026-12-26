/* Stroke Ledger: keeps the app's own files on the device so it opens at once, with or without a signal. Built by src/build.py.
   The copy on the device always opens the app. Nothing waits for the network first: on a course a request can hang for many seconds before it fails.
   Updates: the browser looks for a new copy of this file each time the app opens. A new one fetches the whole version, checks that the page is the one it was
   built with, and only then takes over; the app then offers it, or shows it the next time it opens. */
const V = 'stroke-ledger-6fc23b1972ec';
const PAGE = 'c04564a0e80720e7458196bac2ca6e3e4444fd062dc90304526827eefd41c738';
const SHELL = ["index.html", "config.js", "geo.js", "manifest.webmanifest", "scorecard-template.xlsx", "vendor/maplibre-gl.js", "vendor/maplibre-gl.css", "icons/icon-64.png", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "fonts/barlow-latin-400-normal.woff2", "fonts/barlow-latin-500-normal.woff2", "fonts/barlow-latin-600-normal.woff2", "fonts/barlow-condensed-latin-500-normal.woff2", "fonts/barlow-condensed-latin-600-normal.woff2", "fonts/barlow-condensed-latin-700-normal.woff2"];
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
async function fill() {
  const c = await caches.open(V);
  await c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })));          // asked of the site itself: a copy the browser kept from before could be last week's
  const x = await c.match('index.html');
  if (hex(await crypto.subtle.digest('SHA-256', await x.arrayBuffer())) !== PAGE) { await caches.delete(V); throw new Error('the site is still being updated'); }          // tried again the next time the app opens
}
self.addEventListener('install', e => e.waitUntil(fill().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('stroke-ledger-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
async function renew(c, key) { try { const x = await fetch(key, { cache: 'no-cache' }); if (x.ok) await c.put(key, x); } catch (e) { /* no signal: next time */ } }
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/sw.js')) return;          // this file itself is never kept: a stored copy would hide an update
  e.respondWith((async () => {
    const c = await caches.open(V), key = u.origin + u.pathname, hit = (await c.match(key)) || (r.mode === 'navigate' && await c.match('index.html'));
    if (hit) { if (['/config.js', '/geo.js'].some(f => u.pathname.endsWith(f))) e.waitUntil(renew(c, key)); return hit; }          // the map key is not part of the version, and the pins can reach the site a little after the rest: both are brought up to date behind the scenes
    const x = await fetch(r); if (x.ok) e.waitUntil(c.put(key, x.clone())); return x;
  })());
});
