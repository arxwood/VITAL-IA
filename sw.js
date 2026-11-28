/* VITALIA 1.4.1 · Service Worker: funcionamiento sin conexión y acciones desde las notificaciones. */
const CACHE = 'vitalia-1.4.1';
const ARCHIVOS = ['./', './index.html', './css/estilos.css', './js/alimentos.js', './js/nucleo.js', './js/visual.js', './js/app.js',
  './manifest.webmanifest', './iconos/icono-192.png', './iconos/icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('vitalia-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
/* Archivos propios: primero la caché y actualización en segundo plano.
   Tipografías de Google: se guardan la primera vez para usarlas sin conexión. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const propio = url.origin === self.location.origin;
  const fuente = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (!propio && !fuente) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const clave = req.mode === 'navigate' ? './index.html' : req;
    const guardada = await cache.match(clave, {ignoreSearch: req.mode === 'navigate'});
    const red = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) cache.put(clave, r.clone()); return r; }).catch(() => null);
    return guardada || (await red) || new Response('Sin conexión', {status: 503});
  }));
});
/* Botones de la notificación: «Ya lo hice» y «Posponer 15 min». */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  const accion = e.action || 'abrir';
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(lista => {
    const cliente = lista[0];
    if (cliente) { cliente.postMessage({tipo: 'accion', id, accion}); return cliente.focus(); }
    return self.clients.openWindow('./?id=' + encodeURIComponent(id || '') + '&accion=' + encodeURIComponent(accion));
  }));
});
