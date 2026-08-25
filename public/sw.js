// public/sw.js — Roxy Snooker Club PWA Service Worker
const CACHE_NAME = 'roxy-snooker-v51.0';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/css/style.css',
  '/js/sync.js',
  '/js/app.js',
  '/js/auth.js',
  '/js/tables.js',
  '/js/canteen.js',
  '/js/credit.js',
  '/js/reminders.js',
  '/js/inventory.js',
  '/js/reports.js',
  '/js/expenses.js',
  '/js/users.js',
  '/assets/roxy_logo.jpg',
  '/manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(err => {
        console.warn('PWA Pre-cache non-fatal warning:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      );
    })
  );
  self.clients.claim();
});

// Network-First for API and Scripts (Guarantees live DB connection & immediate code updates)
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Always Network-First for API calls, JS logic, and CSS
  if (url.pathname.startsWith('/api/') || url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(event.request)
        .then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            const resClone = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, resClone));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then(cached => {
            if (cached) return cached;
            if (url.pathname.startsWith('/api/')) {
              return new Response(JSON.stringify({ success: false, message: 'Offline mode: Network disconnected' }), {
                headers: { 'Content-Type': 'application/json' }
              });
            }
          });
        })
    );
    return;
  }

  // Cache-first for images/fonts
  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      return cachedResponse || fetch(event.request).then(networkResponse => {
        if (networkResponse && networkResponse.status === 200) {
          const resClone = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, resClone));
        }
        return networkResponse;
      });
    })
  );
});
