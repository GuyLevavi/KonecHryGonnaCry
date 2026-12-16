/*
 * Konec Hry service worker: lets phones install the game from the browser
 * (Add to Home Screen) and opens it fast.
 *
 * Network first: a new server version always wins, and the copy in the cache is
 * only used when the network fails. The game itself needs the server anyway
 * (it is played over a WebSocket, which never goes through here).
 */
var CACHE = 'konec-hry-v1';

var SHELL = [
    './',
    'index.html',
    'css/style.css',
    'js/dependencies.js',
    'js/curvytron.js',
    'font/lato/lato.css',
    'images/logo.svg',
    'images/favicon.png',
    'manifest.webmanifest'
];

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE)
            .then(function (cache) { return cache.addAll(SHELL); })
            .catch(function () { /* install anyway: the cache fills as pages load */ })
            .then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys()
            .then(function (keys) {
                return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
            })
            .then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('fetch', function (event) {
    var request = event.request;

    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        fetch(request)
            .then(function (response) {
                if (response.ok && response.type === 'basic') {
                    var copy = response.clone();
                    caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
                }
                return response;
            })
            .catch(function () {
                return caches.match(request).then(function (cached) {
                    return cached || (request.mode === 'navigate' ? caches.match('index.html') : Response.error());
                });
            })
    );
});
