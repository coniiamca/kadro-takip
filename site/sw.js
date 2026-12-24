/* Kadro Takip — service worker
 * Kabuk dosyaları: stale-while-revalidate. data/listings.json: önce ağ, olmazsa önbellek.
 * Kabukta değişiklik yaptığınızda VERSION değerini artırın. */
const VERSION = 'v12-20261224b';
const SHELL_CACHE = `kadro-shell-${VERSION}`;
const DATA_CACHE = 'kadro-data-v1';
const DATA_TIMEOUT_MS = 9000;
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest',
  'fonts/InstrumentSans-Regular.woff2', 'fonts/InstrumentSans-Bold.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' → tarayıcının HTTP önbelleğini atla; yoksa yeni sürüme eski dosyalar yerleşebilir
  event.waitUntil(caches.open(SHELL_CACHE)
    .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith('kadro-') && k !== SHELL_CACHE && k !== DATA_CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.href.startsWith(self.registration.scope)) return;
  if (url.pathname.endsWith('/data/listings.json')) {
    event.respondWith(networkFirstData(req));
    return;
  }
  event.respondWith(staleWhileRevalidate(event, req));
});

function dataKey() {
  return new URL('data/listings.json', self.registration.scope).href;
}

async function cachedData(cache) {
  const hit = await cache.match(dataKey());
  if (!hit) return null;
  const headers = new Headers(hit.headers);
  headers.set('X-Kadro-Cache', '1');
  return new Response(await hit.blob(), { status: 200, statusText: 'OK', headers });
}

async function networkFirstData(req) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), DATA_TIMEOUT_MS)),
    ]);
    if (res && res.ok) {
      await cache.put(dataKey(), res.clone());
      return res;
    }
    return (await cachedData(cache)) || res;
  } catch (err) {
    const fallback = await cachedData(cache);
    if (fallback) return fallback;
    throw err;
  }
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(SHELL_CACHE);
  const key = req.mode === 'navigate' ? './' : req;
  const cached = await cache.match(key, { ignoreSearch: true });
  // Arka plandaki tazeleme sunucuya sorar (no-cache); HTTP önbelleğindeki eski kopyayla yetinmez
  let fresh;
  try { fresh = new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }); } catch { fresh = req; }
  const network = fetch(fresh).then((res) => {
    if (res && res.ok && res.type === 'basic') cache.put(key, res.clone()).catch(() => {});
    return res;
  }).catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  return res || new Response('Çevrimdışı', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
