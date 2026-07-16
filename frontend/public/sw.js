self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  return self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  // Minimal fetch handler to bypass PWA install requirement.
  // We do not cache anything to keep the app fresh and simple.
});
