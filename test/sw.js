/* Service worker di Crew-Economy: rende la guida consultabile offline.
   Generato da build.py: VERSIONE e FILE cambiano a ogni ricostruzione. */
var VERSIONE = '8021a76bc0';
var FILE = ["./", "404.html", "LICENSE-IBM-Plex.txt", "app.js", "apple-touch-icon.png", "avvertenze.html", "calc.js", "capitolo-1.html", "capitolo-2.html", "capitolo-3.html", "capitolo-4.html", "capitolo-5.html", "capitolo-6.html", "capitolo-7.html", "capitolo-8.html", "capitolo-9.html", "dati.js", "domanda.html", "favicon.svg", "fig3.jpg", "home.html", "ibm-plex-mono-latin-400-normal.woff2", "ibm-plex-mono-latin-500-normal.woff2", "ibm-plex-sans-latin-400-italic.woff2", "ibm-plex-sans-latin-400-normal.woff2", "ibm-plex-sans-latin-600-normal.woff2", "icona-192.png", "icona-512.png", "icona-maskable-512.png", "index.html", "manifest.webmanifest", "search-index.js", "site.css", "strumenti.html"];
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

// pagine: prima la rete (si vedono subito le modifiche), la copia salvata solo offline.
// altri file: prima la copia della stessa versione (?v=...), poi la rete, offline qualsiasi copia.
self.addEventListener('fetch', function (e) {
  var r = e.request;
  var u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  // la versione di prova (cartella test/) ha il suo service worker: questo non deve rispondere al suo posto
  if (u.pathname.indexOf(new URL('test/', self.registration.scope).pathname) === 0) return;
  if (r.mode === 'navigate') {
    // no-cache: chiede sempre al server se la pagina è cambiata, senza fidarsi della copia tenuta dal browser per 10 minuti
    e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
      if (res.ok) { var copia = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, copia); }); }
      return res;
    }).catch(function () {
      return caches.open(CACHE).then(function (c) {
        return c.match(r, { ignoreSearch: true }).then(function (hit) { return hit || c.match(u.pathname, { ignoreSearch: true }); }).then(function (hit) { return hit || c.match('home.html'); });
      });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(r).then(function (hit) {
      if (hit) return hit;
      return fetch(r).then(function (res) { if (res.ok) c.put(r, res.clone()); return res; })
        .catch(function () { return c.match(r, { ignoreSearch: true }).then(function (h) { return h || Response.error(); }); });
    });
  }));
});
