/* Service worker di Crew-Economy: rende la guida consultabile offline.
   Generato da build.py: VERSIONE e FILE cambiano a ogni ricostruzione. */
var VERSIONE = '{{VERSIONE}}';
var FILE = {{FILE}};
var CACHE = 'crew-economy-' + VERSIONE;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILE); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('crew-economy-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) { if (e.data === 'aggiorna') self.skipWaiting(); });

// prima la copia salvata (funziona offline), poi la rete; le pagine mancanti ripiegano sulla Home
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(r, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(r).catch(function () {
        return r.mode === 'navigate' ? c.match('home.html') : Response.error();
      });
    });
  }));
});
