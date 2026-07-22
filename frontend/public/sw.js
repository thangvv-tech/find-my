self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', () => {
    return self.clients.claim();
});

self.addEventListener('fetch', () => {
    // Minimal fetch handler to bypass PWA install requirement.
    // We do not cache anything to keep the app fresh and simple.
});
