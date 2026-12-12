const CACHE_NAME = 'kasir-heidy-v119-auto-update';

const APP_SHELL_ASSETS = [
  './',
  'index.php',
  'css/style.css',
  'css/print-receipt.css',
  'js/vendor/dexie.min.js',
  'js/vendor/chart.umd.min.js',
  'js/icons.js',
  'js/i18n.js',
  'js/db.js',
  'js/api.js',
  'js/sync.js',
  'js/konversi.js',
  'js/print.js',
  'js/app.js',
  'js/sw-register.js',
  'icons/icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        APP_SHELL_ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  const url = new URL(event.request.url);

  if (url.pathname.endsWith('api.php')) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return new Response(JSON.stringify({
          success: false,
          offline: true,
          message: 'Tidak ada koneksi internet.'
        }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('./').then((cached) => cached || caches.match('index.php')).then((cached) => {
        const networkFetch = fetch(event.request)
          .then(async (response) => {
            const ctype = (response.headers.get('content-type') || '').toLowerCase();
            if (response && response.ok && ctype.includes('text/html')) {
              const copy = response.clone();
              const text = await response.clone().text().catch(() => '');
              if (text.includes('id="app-root"')) {
                caches.open(CACHE_NAME).then((cache) => cache.put('./', copy));
              }
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(event.request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        }).catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
