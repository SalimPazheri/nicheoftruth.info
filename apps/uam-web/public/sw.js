// Network-only: never cache credentials, session data, pages, or API responses.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || request.mode !== 'navigate') return;
  event.respondWith(fetch(request).catch(() => new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Offline</title><h1>You are offline</h1><p>Reconnect and reopen Niche of Truth to continue.</p>', {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
