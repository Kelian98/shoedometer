// Service worker: lets Shoedometer open without a network.
// Strategy "network first, cache as fallback": online you always get the latest files
// (and the cache is refreshed); offline, or on a very slow network, the cached copy is used.

const CACHE = 'shoedometer-v1';
const NETWORK_TIMEOUT_MS = 4000;

// The app shell: every file needed to run offline.
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/alerts.js',
  './js/android.js',
  './js/app.js',
  './js/backup.js',
  './js/db.js',
  './js/image.js',
  './js/pair-colors.js',
  './js/project.js',
  './js/shoe-types.js',
  './js/theme.js',
  './js/units.js',
  './js/utils.js',
  './js/views/home.js',
  './js/views/pair-detail.js',
  './js/views/pair-form.js',
  './js/views/run-form.js',
  './js/views/settings.js',
  './js/views/stats.js',
  './fonts/ArchivoExpanded-Bold.woff2',
  './fonts/ArchivoExpanded-ExtraBold.woff2',
  './fonts/OFL.txt',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting(); // activate the new version without waiting for every tab to close
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function fromCache(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  // Any page navigation falls back to the app's single HTML page.
  if (request.mode === 'navigate') return caches.match('./index.html');
  return Response.error();
}

async function networkFirst(request) {
  const network = fetch(request).then(async (response) => {
    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    }
    return response;
  });

  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS, 'timeout'));
  try {
    const result = await Promise.race([network, timeout]);
    if (result !== 'timeout') return result;
    // Slow network: answer from the cache if we can, otherwise keep waiting for the network.
    const cached = await caches.match(request, { ignoreSearch: true });
    return cached ?? await network;
  } catch {
    return fromCache(request); // offline
  }
}

// Tapping a wear notification opens the pair's page (in the open app if there is one).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? './', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = windows[0];
    if (client) {
      await client.focus();
      return client.navigate(url);
    }
    return self.clients.openWindow(url);
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});
