// Offlayn ishlash uchun: fayllarni telefonga saqlaydi.
// Yangilanganda CACHE raqamini o'zgartiring (v5, v6, ...), shunda telefon yangi fayllarni oladi.
const CACHE = 'qirolik-v26';
const FILES = [
  './',
  './index.html',
  './game.js',
  './ui.js',
  './manifest.json',
  './brick.jpg',
  './door.png',
  './window.png',
  './bed.glb',
  './tree_default.glb',
  './stone_largeA.glb',
  './wall.glb',
  './dehqon_idle.png',
  './dehqon_walk1.png',
  './dehqon_walk2.png',
  './dehqon_walk3.png',
  './dehqon_walk4.png',
  './dehqon_run1.png',
  './dehqon_run2.png',
  './dehqon_run3.png',
  './dehqon_run4.png',
  './dehqon_dig1.png',
  './dehqon_dig2.png',
  './dehqon_dig3.png',
  './dehqon_dig4.png',
  './askar_idle.png',
  './askar_walk1.png',
  './askar_walk2.png',
  './askar_walk3.png',
  './askar_walk4.png',
  './askar_run1.png',
  './askar_run2.png',
  './askar_run3.png',
  './askar_run4.png',
  './yovuz_idle.png',
  './yovuz_walk1.png',
  './yovuz_walk2.png',
  './yovuz_walk3.png',
  './yovuz_walk4.png',
  './yovuz_run1.png',
  './yovuz_run2.png',
  './yovuz_run3.png',
  './yovuz_run4.png',
  './qorovul_idle.png',
  './qorovul_walk.png',
  './qorovul_look.png',
  './qorovul_alarm.png',
  './askar_fight1.png',
  './askar_fight2.png',
  './askar_fight3.png',
  './askar_fight4.png',
  './yovuz_fight1.png',
  './yovuz_fight2.png',
  './yovuz_fight3.png',
  './yovuz_fight4.png',
  './konchi_idle.png',
  './konchi_walk1.png',
  './konchi_walk2.png',
  './konchi_walk3.png',
  './konchi_walk4.png',
  './konchi_run1.png',
  './konchi_run2.png',
  './konchi_run3.png',
  './konchi_run4.png',
  './konchi_dig1.png',
  './konchi_dig2.png',
  './konchi_dig3.png',
  './konchi_dig4.png',
  './otinchi_idle.png',
  './otinchi_walk1.png',
  './otinchi_walk2.png',
  './otinchi_walk3.png',
  './otinchi_walk4.png',
  './otinchi_run1.png',
  './otinchi_run2.png',
  './otinchi_run3.png',
  './otinchi_run4.png',
  './otinchi_dig1.png',
  './otinchi_dig2.png',
  './otinchi_dig3.png',
  './otinchi_dig4.png',
  './ot_ovozi.mp3',
  './xabar.mp3',
  './galaba.mp3',
  './qorovul_run1.png',
  './qorovul_run2.png',
  './qorovul_run3.png',
  './qorovul_run4.png',
  './kirka.png',
  './bolta.png',
  './idle.png',
  './walk1.png',
  './walk2.png',
  './walk3.png',
  './walk4.png',
  './run1.png',
  './run2.png',
  './run3.png',
  './run4.png',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js'
];

self.addEventListener('install', e => {
  // Har bir faylni alohida keshlaydi: biri topilmasa ham qolganlari saqlanadi
  e.waitUntil(
    caches.open(CACHE).then(c =>
      Promise.all(FILES.map(url => c.add(url).catch(() => null)))
    )
  );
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

// Avval internetdan yangisini oladi va keshga yozadi.
// Internet bo'lmasa, keshdagi nusxani ko'rsatadi (oflayn ishlash shu orqali).
self.addEventListener('fetch', e => {
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
