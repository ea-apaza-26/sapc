// SAPC · service worker: permite instalar la app y abrirla aunque la señal sea débil.
// Los datos (pedidos y carta) siempre se piden en vivo a Firebase.
const CACHE = 'sapc-v1';
const ARCHIVOS = ['./', 'index.html', 'carta.html', 'caja.html', 'css/estilos.css', 'js/config.js', 'js/comun.js', 'js/datos.js', 'js/carta.js', 'js/caja.js', 'manifest.webmanifest', 'iconos/icono-192.png', 'iconos/icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Primero la red (así siempre ves la última versión); si no hay señal, la copia guardada.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
