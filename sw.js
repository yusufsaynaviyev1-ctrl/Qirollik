// Offlayn ishlash uchun: fayllarni telefonga saqlaydi.
// Yangilanganda CACHE raqamini o'zgartiring (v4, v5, ...), shunda telefon yangi fayllarni oladi.
const CACHE = 'qirolik-v3';
const FILES = [
  './',
  './index.html',
  './game.js',
  './manifest.json',
  './brick.jpg',
  './door.png',
  './window.png',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

// Eski keshlarni o'chiradi
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Avval keshdan, bo'lmasa internetdan olib, keshga yozadi
self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      });
    })
  );
});
