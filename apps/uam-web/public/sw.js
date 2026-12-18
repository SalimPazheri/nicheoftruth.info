// Network-only: never cache credentials, session data, pages, or API responses.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || request.mode !== 'navigate') return;
  event.respondWith(fetch(request).catch(() => new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Offline</title><h1>You are offline</h1><p>Reconnect and reopen Niche of Truth to continue.</p>', {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});

self.addEventListener('push',event=>event.waitUntil((async()=>{
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 for(const w of windows)w.postMessage('nqt-refresh');
 await self.registration.showNotification('Niche of Truth',{body:'New request received. Open the app to review.',icon:'/icon-192.png',tag:'nqt-requests'});
})()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const wins=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  if(wins.length){await wins[0].focus();wins[0].postMessage('nqt-open');return}
  await self.clients.openWindow('/#requests');
 })());
});
