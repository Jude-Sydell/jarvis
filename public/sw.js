/* Lets Jarvis open when the Mac cannot be reached. The newest version is used whenever it answers in time. Your updates are never stored here. */
const SHELL = 'vesper-30', FILES = ['/', '/style.css', '/app.js', '/globe.js', '/look.js', '/looks.css', '/help.js', '/watch.js', '/welcome.js', '/clock.js', '/talk.js', '/parse.js', '/speech.js', '/sync.js', '/phone.js', '/alerts.js', '/under.js', '/mic.js', '/tape.js', '/icon.svg', '/icon-180.png', '/icon-512.png', '/app.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== SHELL).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = /(^|\.)(gstatic|googleapis)\.com$/.test(u.hostname); if (e.request.method !== 'GET' || (u.origin !== location.origin && !font) || u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(SHELL), old = await c.match(e.request); if (font && old) return old;
    const fresh = fetch(e.request).then(r => { if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; }); if (!old) return fresh;
    const r = await Promise.race([fresh.catch(() => null), new Promise(k => setTimeout(k, 2500, null))]); fresh.catch(() => {}); return r && r.status < 500 ? r : old;
  })());
});

/* A notification from your Mac. Tapping it opens the thing it is about. */
self.addEventListener('push', e => { let n = {}; try { n = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(n.title || 'Jarvis', { body: n.body || '', tag: n.tag || 'jarvis', data: { open: n.id || '' }, icon: '/icon-512.png', badge: '/icon-180.png' })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const open = e.notification.data?.open || ''; e.waitUntil((async () => {
  const w = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0]; if (w) { try { await w.focus(); } catch {} return w.postMessage({ open }); }
  return self.clients.openWindow(open ? '/#open=' + encodeURIComponent(open) : '/');
})()); });
