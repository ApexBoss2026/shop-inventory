/**
 * sw.js — Service Worker for Shop Inventory PWA
 * Strategy: precache app shell, cache-first for shell, network-first for external
 */

const CACHE_NAME = 'shop-inventory-v1';

const SHELL_ASSETS = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './db.js',
    './csv.js',
    './app.webmanifest',
    './icons/icon-192.png',
    './icons/icon-512.png',
];

/* ── Install: precache app shell ── */
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(SHELL_ASSETS);
        })
    );
    self.skipWaiting();
});

/* ── Activate: clear old caches ── */
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys
                    .filter((key) => key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

/* ── Fetch: cache-first for shell, network-first for external ── */
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Only handle GET requests
    if (event.request.method !== 'GET') return;

    // For same-origin (shell assets): cache-first
    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(event.request).then((cached) => {
                if (cached) return cached;
                return fetch(event.request).then((response) => {
                    // Cache new same-origin assets dynamically
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                    }
                    return response;
                }).catch(() => {
                    // If navigation request fails offline, serve index.html
                    if (event.request.mode === 'navigate') {
                        return caches.match('./index.html');
                    }
                });
            })
        );
        return;
    }

    // For external (e.g. Google Fonts): network-first, fallback to cache
    event.respondWith(
        fetch(event.request)
            .then((response) => {
                if (response.ok) {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                }
                return response;
            })
            .catch(() => caches.match(event.request))
    );
});
