/* StudyAI service worker: cache the app shell so it opens offline. */
const CACHE = 'studyai-v2';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './src/main.js', './src/store.js', './src/screens.js', './src/gen.js', './src/ui.js',
  './src/data/content.js', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // network first, so a new build shows up on the next open; the cache is the
  // offline fallback rather than the answer
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html'))),
  );
});
