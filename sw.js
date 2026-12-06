// Service worker mínimo de la página de prueba.
// Solo responde GET del mismo origen que estén en la lista. Primero la red, y la
// copia guardada si no hay conexión: así una versión corregida llega sin esperar.
// A diferencia de la app (sin skipWaiting automático), aquí se activa de una vez,
// porque la página de prueba no tiene datos que se puedan mezclar entre versiones.
const VERSION = 'pruebas-1';
const ARCHIVOS = [
  './',
  './index.html',
  './sin-tt.html',
  './estilo.css',
  './marco.js',
  './app.js',
  './opfs-prueba.js',
  './manifest.webmanifest',
  './icono-192.png',
  './icono-512.png',
];
const RUTAS = new Set(ARCHIVOS.map((a) => new URL(a, self.registration.scope).pathname));

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(
        nombres.filter((n) => n.startsWith('pruebas-') && n !== VERSION).map((n) => caches.delete(n)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin || !RUTAS.has(url.pathname)) return;
  evento.respondWith(
    fetch(pedido, { cache: 'no-cache' })
      .then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(VERSION).then((cache) => cache.put(pedido, copia));
        }
        return respuesta;
      })
      .catch(() => caches.match(pedido, { ignoreSearch: true }).then((r) => r || Response.error())),
  );
});
