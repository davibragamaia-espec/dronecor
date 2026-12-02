/* Service worker do app Piloto · Drone COR
 * - guarda a "casca" do app para abrir rápido e sem internet
 * - recebe as notificações (Firebase Cloud Messaging)
 */
const VERSAO = 'piloto-v10';
const CASCA = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './badge-96.png'];

try {
  importScripts('./fb-config.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
  firebase.initializeApp(self.FB_CFG);
  const messaging = firebase.messaging();
  // Mensagens só com "data" (sem "notification") — mostra a notificação aqui.
  messaging.onBackgroundMessage(function (p) {
    if (p.notification) return; // o Firebase já mostra sozinho
    const d = p.data || {};
    self.registration.showNotification(d.title || 'Piloto COR', {
      body: d.body || '', icon: 'icon-192.png', badge: 'badge-96.png',
      tag: d.tag || undefined, renotify: !!d.tag, data: { link: d.link || './' }
    });
  });
} catch (e) { /* sem Firebase: o app continua funcionando, só sem notificações */ }

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(CASCA); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSAO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // API e Firebase vão direto para a rede
  if (req.mode === 'navigate') {
    // rede primeiro (pega versão nova), cópia guardada se estiver sem internet
    // 'no-cache': sempre confere no servidor se há versão nova (não usa a cópia de 10 min do navegador)
    e.respondWith(fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })).then(function (r) {
      const cp = r.clone(); caches.open(VERSAO).then(function (c) { c.put('./index.html', cp); }); return r;
    }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    const rede = fetch(req).then(function (r) { const cp = r.clone(); caches.open(VERSAO).then(function (c) { c.put(req, cp); }); return r; });
    return hit || rede;
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  const link = (e.notification.data && (e.notification.data.link || (e.notification.data.FCM_MSG && e.notification.data.FCM_MSG.fcmOptions && e.notification.data.FCM_MSG.fcmOptions.link))) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (ws) {
    for (const w of ws) { if (w.url.indexOf(self.registration.scope) === 0) { w.focus(); return w.navigate(link); } }
    return self.clients.openWindow(link);
  }));
});
