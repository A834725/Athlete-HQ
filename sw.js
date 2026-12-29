const CACHE = 'athlete-hq-v2.1.2';
const FILES = [
  './index.html', './manifest.json', './styles.css', './performance.css',
  './src/screens.js', './src/storage.js', './src/coach.js',
  './src/app.js', './src/model.js', './src/ui.js', './src/icons.js', './src/charts.js',
  './assets/training.webp', './assets/icon-192.png', './assets/icon-512.png', './assets/manrope.woff2',
];
const shell = new URL('./index.html', self.registration.scope).href;
const assets = new Set(FILES.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(FILES.map(path => new Request(path, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('athlete-hq-') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(shell)) ?? fetch(request)));
    return;
  }
  if (assets.has(request.url)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(request)) ?? fetch(request)));
  }
});
