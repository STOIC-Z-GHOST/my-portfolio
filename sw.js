/* Nigat service worker.
   Pages: the network first, so a visitor always gets the newest version, with the saved copy as the fallback.
   Images, styles, scripts and fonts: the saved copy straight away, refreshed in the background.
   Never touched: /api/ (prices and exchange rates must be live), other websites' addresses, video and partial downloads.
   Bump CACHE_VERSION whenever these rules change, and every device clears its older copies the next time it loads the site. */
const CACHE_VERSION = 'nigat-v11';
const PAGES = CACHE_VERSION + '-pages';
const STATIC = CACHE_VERSION + '-static';

const SHELL = ['/', '/pricing.html', '/offline.html', '/site.css', '/quote.css', '/quote.js', '/fx.js',
  '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/work/assets/nigat-mark.svg', '/work/assets/nigat-icon.svg'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC).then(cache => Promise.all(SHELL.map(url => cache.add(url).catch(() => null)))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => !k.startsWith(CACHE_VERSION)).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

function isStaticAsset(url) { return /\.(?:css|js|woff2?|png|jpe?g|webp|svg|ico|webmanifest)$/i.test(url.pathname); }

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (/\.(?:mp4|webm)$/i.test(url.pathname)) return;

  if (req.mode === 'navigate' || /\.html$/i.test(url.pathname) || url.pathname === '/pricing') {
    event.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(PAGES).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req).then(hit => hit || caches.match(req, { ignoreSearch: true })).then(hit => hit || caches.match('/offline.html')))
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC).then(cache => cache.match(req).then(hit => {
        const fresh = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || fresh;
      }))
    );
  }
});
