/* GiftBox Visitor service worker. Caches only static app files.
   Supabase (another origin) is never intercepted or cached. */
const PREFIX = 'giftbox-visitor-';
const CACHE_NAME = PREFIX + 'v11';
const APP_SHELL = ['./', './index.html', './lyrics-v6.json', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png'];
const LAZY = ['./song.mp3'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const urlOf = path => new URL(path, self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then(cache => cache.addAll(APP_SHELL.map(p => new Request(p, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(request, key) {
  const cache = await caches.open(CACHE_NAME);
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 5000);
  try {
    const res = await fetch(key, { cache: 'no-cache', signal: ctl.signal });
    if (res.ok) { await cache.put(key, res.clone()); return res; }
    return (await cache.match(key)) || res;
  } catch (e) {
    return (await cache.match(key)) || fetch(request);
  } finally { clearTimeout(timer); }
}
async function staleWhileRevalidate(event, key) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(key);
  const refresh = fetch(key, { cache: 'no-cache' }).then(res => { if (res.ok) cache.put(key, res.clone()); return res; }).catch(() => null);
  if (hit) { event.waitUntil(refresh); return hit; }
  return (await refresh) || fetch(event.request);
}
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') await cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (FONT_HOSTS.includes(url.hostname)) { event.respondWith(cacheFirst(req)); return; }
  if (url.origin !== self.location.origin) return;
  const clean = url.origin + url.pathname;
  if (!APP_SHELL.concat(LAZY).some(p => urlOf(p) === clean)) return;
  if (/\.(png|mp3)$/.test(url.pathname)) event.respondWith(cacheFirst(req));
  else event.respondWith(staleWhileRevalidate(event, clean));
});

// Secret bonus experiences update: 2026-12-08
