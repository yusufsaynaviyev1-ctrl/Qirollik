// Qirollik o'yini: 2-bosqich. Aholi, ovqat, kravat, shikoyat. 5 daqiqa = 1 kun.

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.prepend(renderer.domElement);   // tugmalar ustida tursin

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd3ff);
scene.fog = new THREE.Fog(0x9fd3ff, 60, 220);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 400);

scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const sun = new THREE.DirectionalLight(0xffffff, 0.8);
sun.position.set(50, 80, 30);
scene.add(sun);

// Yer
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(2000, 2000),
  new THREE.MeshLambertMaterial({ color: 0x6aa84f })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Rasmlar. Rasm topilmasa, oddiy rang ishlatiladi.
const loader = new THREE.TextureLoader();
function loadTex(url) {
  return new Promise(resolve => {
    loader.load(url, t => resolve(t), undefined, () => resolve(null));
  });
}
let brickTex = null, doorTex = null, windowTex = null;
let bedModel = null;   // bed.glb (Kenney, CC0)
let wallModel = null;  // wall.glb (Kenney, CC0)
const frameTex = {};
const flipTex = {};   // ko'zgu (chapga qaragan) kadrlar
const farmTex = {};   // dehqon kadrlari
const farmFlip = {};  // dehqon ko'zgu kadrlari
const soldTex = {};   // askar kadrlari
const soldFlip = {};  // askar ko'zgu kadrlari
const yovTex = {};    // dushman (yovuz) kadrlari
const yovFlip = {};   // dushman ko'zgu kadrlari
const guardTex = {};  // qorovul kadrlari (idle, walk, look, alarm)
const guardFlip = {}; // qorovul ko'zgu kadrlari
const konTex = {};    // konchi kadrlari
const konFlip = {};   // konchi ko'zgu kadrlari
const otinTex = {};   // o'tinchi kadrlari
const otinFlip = {};  // o'tinchi ko'zgu kadrlari
const FRAME_NAMES = ['idle', 'walk1', 'walk2', 'walk3', 'walk4', 'run1', 'run2', 'run3', 'run4'];

// Animatsiya kadrlari
const ANIM = {
  idle: ['idle'],
  walk: ['walk1', 'walk2', 'walk3', 'walk4'],
  run: ['run1', 'run2', 'run3', 'run4']
};
const DIG_NAMES = ['dig1', 'dig2', 'dig3', 'dig4'];   // dehqon chopish kadrlari
ANIM.dig = DIG_NAMES;
const FRAME_TIME = { idle: 0.5, walk: 0.15, run: 0.1, dig: 0.25, fight: 0.2 };
const FIGHT_NAMES = ['fight1', 'fight2', 'fight3', 'fight4'];
ANIM.fight = FIGHT_NAMES;

const WALL_H = 4;
const WALL_T = 0.3;
const PLAYER_RADIUS = 0.4;
const OBSTACLES = [];   // doimiy devorlar (to'qnashuv)
const DOORS = [];       // eshiklar
const WINDOWS = [];     // derazalar
const NPCS = [];        // aholi
const HOUSES = [];      // uylar (kravatlar bilan)

// ===== 2-bosqich sozlamalari =====
const DAY = 300;                  // 5 daqiqa = 1 kun (sekund)
const COMPLAINT_LIMIT = 3 * DAY;  // shikoyat hal bo'lmasa 3 kun ichida o'lim
const SLOT_MAX = 16;   // inventar katagi (16 ta katak)
const STACK_MAX = 16;  // bitta katakda bir turdan eng ko'p 16 ta
const ZERO_START = true;   // 0 dan boshlash: uy, aholi va boshlang'ich resurs yo'q
const state = {
  food: ZERO_START ? 15 : 30, crafts: [], slots: new Array(SLOT_MAX).fill(null), held: null,
  hp: 50, dead: false, deadTimer: 0, strikeCd: 0
};

function countItem(type) {
  let n = 0;
  for (const s of state.slots) if (s && s.type === type) n += s.count;
  return n;
}

// Inventardagi buyumni barmoq bilan sudrab ko'chirish
let dragFrom = null, justDragged = false;
document.addEventListener('pointerdown', e => {
  justDragged = false;
  const el = e.target.closest('[data-slot]');
  dragFrom = el && !editMode && state.slots[el.dataset.slot] ? { i: +el.dataset.slot, x: e.clientX, y: e.clientY } : null;
});
document.addEventListener('pointerup', e => {
  const from = dragFrom;
  dragFrom = null;
  if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < 15) return;   // oddiy bosish
  justDragged = true;
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-slot]');
  if (!el || +el.dataset.slot === from.i) return;
  const to = +el.dataset.slot, a = state.slots[from.i], b = state.slots[to];
  if (b && a.type === b.type) {
    const n = Math.min(STACK_MAX - b.count, a.count);
    b.count += n;
    a.count -= n;
    if (!a.count) state.slots[from.i] = null;
  } else {
    state.slots[to] = a;
    state.slots[from.i] = b;
  }
  renderInventory();
  saveGame();
});
document.addEventListener('pointercancel', () => { dragFrom = null; });
document.addEventListener('click', e => { if (justDragged) { e.stopPropagation(); justDragged = false; } }, true);

function addItem(type, n) {
  let left = n;
  for (const s of state.slots) {
    if (left <= 0) break;
    if (s && s.type === type && s.count < STACK_MAX) {
      const add = Math.min(STACK_MAX - s.count, left);
      s.count += add;
      left -= add;
    }
  }
  for (let i = 0; i < state.slots.length && left > 0; i++) {
    if (!state.slots[i]) {
      const add = Math.min(STACK_MAX, left);
      state.slots[i] = { type, count: add };
      left -= add;
    }
  }
  renderInventory();
  return left === 0;
}

function removeItem(type, n) {
  if (countItem(type) < n) return false;
  let left = n;
  for (let i = state.slots.length - 1; i >= 0 && left > 0; i--) {
    const s = state.slots[i];
    if (s && s.type === type) {
      const t = Math.min(s.count, left);
      s.count -= t;
      left -= t;
      if (s.count === 0) state.slots[i] = null;
    }
  }
  renderInventory();
  return true;
}   // ombor: ovqat (10 aholi uchun zaxira), sinov uchun yog'och va tosh

function brickMat(len, h) {
  let map = null;
  if (brickTex) {
    map = brickTex.clone();
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(len / 1.5, h / 1.0);
    map.needsUpdate = true;
  }
  return new THREE.MeshLambertMaterial({ map: map, color: map ? 0xffffff : 0xc8a27a });
}

function leafMat(tex, fallbackColor) {
  return new THREE.MeshLambertMaterial({ map: tex || null, color: tex ? 0xffffff : fallbackColor });
}

// Devor bo'lagi (ko'rinish uchun)
function wallPiece(group, axis, fixed, a, b, y0, y1) {
  const len = b - a, h = y1 - y0;
  const cx = axis === 'x' ? (a + b) / 2 : fixed;
  const cz = axis === 'x' ? fixed : (a + b) / 2;
  const wrap = new THREE.Group();
  wrap.position.set(cx, y0, cz);
  if (axis === 'z') wrap.rotation.y = Math.PI / 2;
  if (wallModel) {
    // wall.glb ni kerakli uzunlik, balandlik va qalinlikka cho'zamiz
    const obj = wallModel.clone();
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const sx = len / Math.max(size.x, 0.001);
    const sy = h / Math.max(size.y, 0.001);
    const sz = WALL_T / Math.max(size.z, 0.001);
    obj.scale.set(sx, sy, sz);
    obj.position.set(-c.x * sx, -box.min.y * sy, -c.z * sz);
    wrap.add(obj);
  } else {
    // Model yuklanmasa, oddiy devor
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, WALL_T), brickMat(len, h));
    m.position.set(0, h / 2, 0);
    wrap.add(m);
  }
  group.add(wrap);
}

// Devor to'qnashuvi (faqat qattiq qismlar)
let BUILD_FLOOR;   // qurilayotgan devor qaysi qavatga tegishli (undefined = ikkala qavat)

function addCollision(axis, fixed, a, b) {
  if (axis === 'x') OBSTACLES.push({ minX: a, maxX: b, minZ: fixed - WALL_T / 2, maxZ: fixed + WALL_T / 2, floor: BUILD_FLOOR });
  else OBSTACLES.push({ minX: fixed - WALL_T / 2, maxX: fixed + WALL_T / 2, minZ: a, maxZ: b, floor: BUILD_FLOOR });
}

// Devor teshiklar (eshik, deraza) bilan
function buildWall(group, axis, fixed, from, to, openings, hgt = WALL_H) {
  const ops = openings.slice().sort((p, q) => p.x0 - q.x0);
  let cursor = from;
  const segs = [];
  for (const op of ops) {
    if (op.x0 > cursor) segs.push({ a: cursor, b: op.x0, op: null });
    segs.push({ a: op.x0, b: op.x1, op: op });
    cursor = op.x1;
  }
  if (cursor < to) segs.push({ a: cursor, b: to, op: null });

  for (const s of segs) {
    if (!s.op) {
      wallPiece(group, axis, fixed, s.a, s.b, 0, hgt);
      addCollision(axis, fixed, s.a, s.b);
    } else if (s.op.kind === 'door') {
      wallPiece(group, axis, fixed, s.a, s.b, s.op.y1, hgt);
    } else {
      wallPiece(group, axis, fixed, s.a, s.b, 0, s.op.y0);
      wallPiece(group, axis, fixed, s.a, s.b, s.op.y1, hgt);
      addCollision(axis, fixed, s.a, s.b);
    }
  }
}

// Eshik: menteşa atrofida ochiladi
function makeDoor(group, axis, fixed, center, width) {
  const h = 2.2;
  const hingeA = center - width / 2;
  const pivot = new THREE.Group();
  pivot.position.set(axis === 'x' ? hingeA : fixed, 0, axis === 'x' ? fixed : hingeA);
  const leafGeo = axis === 'x' ? new THREE.BoxGeometry(width, h, 0.1) : new THREE.BoxGeometry(0.1, h, width);
  const leaf = new THREE.Mesh(leafGeo, leafMat(doorTex, 0x8b5a2b));
  leaf.position.set(axis === 'x' ? width / 2 : 0, h / 2, axis === 'x' ? 0 : width / 2);
  pivot.add(leaf);
  group.add(pivot);

  const box = axis === 'x'
    ? { minX: hingeA, maxX: hingeA + width, minZ: fixed - 0.1, maxZ: fixed + 0.1 }
    : { minX: fixed - 0.1, maxX: fixed + 0.1, minZ: hingeA, maxZ: hingeA + width };
  DOORS.push({
    kind: 'door', hp: DOOR_HP, broken: false, pivot, angle: 0, target: 0, open: false, box,
    x: axis === 'x' ? center : fixed, z: axis === 'x' ? fixed : center
  });
}

// Deraza: qanot shaklida ochiladi
function makeWindow(group, axis, fixed, center, width) {
  const y0 = 1.2, hgt = 1.4;
  const hingeA = center - width / 2;
  const pivot = new THREE.Group();
  pivot.position.set(axis === 'x' ? hingeA : fixed, y0, axis === 'x' ? fixed : hingeA);
  const leafGeo = axis === 'x' ? new THREE.BoxGeometry(width, hgt, 0.08) : new THREE.BoxGeometry(0.08, hgt, width);
  const leaf = new THREE.Mesh(leafGeo, leafMat(windowTex, 0x6b4a2b));
  leaf.position.set(axis === 'x' ? width / 2 : 0, hgt / 2, axis === 'x' ? 0 : width / 2);
  pivot.add(leaf);
  group.add(pivot);

  WINDOWS.push({
    kind: 'window', pivot, angle: 0, target: 0, open: false,
    x: axis === 'x' ? center : fixed, z: axis === 'x' ? fixed : center
  });
}

// Kravat: bed.glb modeli. Yuklanmasa, oddiy jigarrang quti chiziladi.
function makeBed(group, x, z, y = 0) {
  const wrap = new THREE.Group();
  if (bedModel) {
    const obj = bedModel.clone();
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const s = 2.0 / Math.max(size.x, size.z, 0.001);   // uzunligi taxminan 2 metr
    const c = box.getCenter(new THREE.Vector3());
    obj.scale.setScalar(s);
    obj.position.set(-c.x * s, -box.min.y * s, -c.z * s);
    wrap.add(obj);
  } else {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.5, 2.0),
      new THREE.MeshLambertMaterial({ color: 0x8b5a2b })
    );
    box.position.y = 0.25;
    wrap.add(box);
  }
  wrap.position.set(x, y, z);
  group.add(wrap);
  return { x, z };
}

// Skriptni dinamik yuklash (GLTFLoader uchun)
function loadScript(url) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = url;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

// Istalgan GLB modelni yuklaydi (GLTFLoader allaqachon yuklangan bo'lishi kerak)
async function loadNamedModel(file, manager) {
  try {
    const gltf = await new Promise((res, rej) => new THREE.GLTFLoader(manager).load(file, res, undefined, rej));
    return gltf.scene;
  } catch (e) {
    return null;
  }
}

async function loadBedModel() {
  try {
    await loadScript('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js');
    const gltf = await new Promise((res, rej) => new THREE.GLTFLoader().load('bed.glb', res, undefined, rej));
    return gltf.scene;
  } catch (e) {
    return null;
  }
}

// Uy: 4 devor, 1 eshik, 3 deraza, pol va tom. Uyda 4 ta kravat bor.
function makeHouse(hx, hz) {
  const g = new THREE.Group();
  const x0 = hx - 3, x1 = hx + 3, z0 = hz - 3, z1 = hz + 3;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 5.6),
    new THREE.MeshLambertMaterial({ color: 0x9c7a55 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(hx, 0.02, hz);
  g.add(floor);

  buildWall(g, 'x', z0, x0, x1, [
    { kind: 'window', x0: hx - 0.6, x1: hx + 0.6, y0: 1.2, y1: 2.6 }
  ]);
  buildWall(g, 'x', z1, x0, x1, [
    { kind: 'door', x0: hx - 0.6, x1: hx + 0.6, y0: 0, y1: 2.2 },
    { kind: 'window', x0: hx + 1.4, x1: hx + 2.6, y0: 1.2, y1: 2.6 }
  ]);
  buildWall(g, 'z', x0, z0, z1, [
    { kind: 'window', x0: hz - 0.6, x1: hz + 0.6, y0: 1.2, y1: 2.6 }
  ]);
  buildWall(g, 'z', x1, z0, z1, [
    { kind: 'window', x0: hz - 0.6, x1: hz + 0.6, y0: 1.2, y1: 2.6 }
  ]);

  makeDoor(g, 'x', z1, hx, 1.2);
  makeWindow(g, 'x', z0, hx, 1.2);
  makeWindow(g, 'x', z1, hx + 2, 1.2);
  makeWindow(g, 'z', x0, hz, 1.2);
  makeWindow(g, 'z', x1, hz, 1.2);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5, 3, 4),
    new THREE.MeshLambertMaterial({ color: 0x8b3a2b })
  );
  roof.position.set(hx, 5.5, hz);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);

  const bedSpots = [[-1.4, -1.6], [1.4, -1.6], [-1.4, 1.6], [1.4, 1.6]];
  const bedObjs = bedSpots.map(([bx, bz]) => makeBed(g, hx + bx, hz + bz));

  scene.add(g);
  HOUSES.push({ x: hx, z: hz, beds: 4, bedsUsed: 0, bedObjs });
}

// Odam (sprite): har doim kameraga qaraydi, kadrlari harakatga qarab almashadi
function makeActor(x, z) {
  const mat = new THREE.SpriteMaterial({ map: null, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
  const sprite = new THREE.Sprite(mat);
  sprite.center.set(0.5, 0);          // oyoq yerga tegib turadi
  sprite.scale.set(1.18, 1.8, 1);
  sprite.position.set(x, 0, z);
  scene.add(sprite);
  const actor = { sprite, state: 'idle', t: 0, frame: 0, flip: false, farmer: false, soldier: false, yovuz: false, guard: false, konchi: false, otinchi: false };
  applyFrame(actor);
  return actor;
}

function applyFrame(a) {
  const list = ANIM[a.state];
  const name = list[a.frame % list.length];
  const set = a.otinchi
    ? (a.flip ? otinFlip : otinTex)
    : a.konchi
    ? (a.flip ? konFlip : konTex)
    : a.guard
    ? (a.flip && name.startsWith('run') && guardFlip[name] ? guardFlip : guardTex)
    : a.yovuz
    ? (a.flip ? yovFlip : yovTex)
    : a.soldier
    ? (a.flip ? soldFlip : soldTex)
    : a.farmer
      ? (a.flip ? farmFlip : farmTex)
      : (a.flip ? flipTex : frameTex);
  // Kadr bo'lmasa (masalan, konchida 'dig' yo'q), turish kadri ko'rsatiladi
  // Qorovulda raqamli va yugurish kadrlari yo'q: harakatda "walk" rasmi
  const tex = set[name] || (a.guard && /^(walk|run)/.test(name) ? set.walk : null) || set.idle || null;
  const had = !!a.sprite.material.map;
  a.sprite.material.map = tex;
  if (had !== !!tex) a.sprite.material.needsUpdate = true;   // kadr almashganda qayta kompilyatsiya shart emas
  if (tex && tex.image && tex.image.height) {
    // Kadr o'lchami o'zgaruvchan: balandlik o'zgarmaydi, kenglik kadrga moslanadi
    // O'tinchi chopish kadrida bolta boshdan baland: qahramon kichrayib qolmasin
    const hh = a.otinchi && name.startsWith('dig') && set[name] ? 1.8 * 1.15 : 1.8;
    a.sprite.scale.set(hh * tex.image.width / tex.image.height, hh, 1);
  }
}

function setLook(a, key, on) {
  a[key] = on;
  applyFrame(a);
}

function setFarmer(a, on) {
  a.farmer = on;
  applyFrame(a);
}

// state: 'idle', 'walk' yoki 'run'
function tickAnim(a, dt, state) {
  if (a.state !== state) {
    a.state = state;
    a.t = 0;
    a.frame = 0;
    applyFrame(a);
  }
  a.t += dt;
  const ft = FRAME_TIME[state];
  if (a.t >= ft) {
    a.t -= ft;
    a.frame = (a.frame + 1) % ANIM[state].length;
    applyFrame(a);
  }
}

// Rasm qaysi tomonga qaraganini ko'rsatadi: false = chapga qaragan.
// Agar o'ngga yurganda teskari ko'rinsa, buni true ga o'zgartiring.
const SOURCE_FACES_RIGHT = false;
const SPRITE_W = 1.18;

// Harakat ekrandagi o'ng/chap yo'nalishiga qarab rasmni ko'zgu qiladi
function applyFacing(actor, screenX) {
  if (Math.abs(screenX) < 0.01) return;
  const mirror = (screenX < 0) === SOURCE_FACES_RIGHT;
  if (mirror !== actor.flip) {
    actor.flip = mirror;
    applyFrame(actor);
  }
}

// ===== Qahramonning 2 qavatli uyi (markazda) =====
const PH = { half: ZERO_START ? -1 : 5, H1: 3.5, H2: 7 };
const STAIRS = { x0: 1.5, x1: 3.7, z0: 2.0, z1: 4.0, rise: 3.5 };
let playerFloor = 0;   // 0 = pastki qavat, 1 = yuqori qavat

function inStairs(x, z) {
  if (ZERO_START) return false;   // eski uy yo'q, demak uning zinasi ham yo'q
  return x > STAIRS.x0 && x < STAIRS.x1 && z > STAIRS.z0 && z < STAIRS.z1;
}

// Zina bo'yicha balandlik: x ortgani sari ko'tariladi
function stairY(x) {
  const t = Math.min(Math.max((x - STAIRS.x0) / (STAIRS.x1 - STAIRS.x0), 0), 1);
  return t * STAIRS.rise;
}

// O't ustida yurish ovozi (to'xtovsiz aylanadi, faqat yurganda eshitiladi)
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const grassVolume = audioCtx.createGain();
grassVolume.gain.value = 0;
grassVolume.connect(audioCtx.destination);
fetch('ot_ovozi.mp3').then(r => r.arrayBuffer()).then(d => audioCtx.decodeAudioData(d, buf => {
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.connect(grassVolume);
  src.start();
})).catch(() => {});
// Bir marta chalinadigan ovozlar
function loadSound(file) {
  let buf = null;
  fetch(file).then(r => r.arrayBuffer()).then(d => audioCtx.decodeAudioData(d, b => { buf = b; })).catch(() => {});
  return () => {
    if (!buf) return;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);
    src.start();
  };
}
const playAlarm = loadSound('xabar.mp3');
const playVictory = loadSound('galaba.mp3');

// Brauzer ovozni faqat ekranga tegilgandan keyin yoqadi
['pointerdown', 'touchend', 'keydown'].forEach(e => document.addEventListener(e, () => audioCtx.resume(), true));

// ===== Eshik va berkinish =====
const DOOR_HP = 12;   // bitta yovuz taxminan 12 soniyada buzadi
function setDoor(d, open) {
  d.open = open;
  d.target = open ? -Math.PI / 2 : 0;
}

function shelter(npc, dt) {
  const p = npc.mesh.position;
  const h = npc.houseRef || HOUSES.slice().sort((a, b) => dist2(p.x, p.z, a.x, a.z) - dist2(p.x, p.z, b.x, b.z))[0]
    || { x: npc.home.x, z: npc.home.y };   // uy yo'q bo'lsa, o'z kravati yoniga
  const i = NPCS.indexOf(npc);
  const tx = h.x + (i % 3 - 1) * 0.7, tz = h.z - 0.2 - (i % 2) * 0.6;
  npc.run = true;
  if (dist2(p.x, p.z, tx, tz) > 0.5) followPath(npc, tx, tz, dt);
  else tickAnim(npc.actor, dt, 'idle');
}

let wasAlarm = false;
function updateShelter() {
  const alarm = enemies.some(e => !e.rival);
  const inside = (o, h) => Math.abs(o.x - h.x) < 2.6 && Math.abs(o.z - h.z) < 2.6;
  for (const h of HOUSES) {
    const d = DOORS.find(q => q.x === h.x && q.z === h.z + 3);
    if (!d || d.broken) continue;
    if (alarm) {
      // Eshik oldida hech kim qolmaganda yopiladi: hech kim tiqilib qolmaydi
      const near = o => dist2(o.x, o.z, d.x, d.z) < 1.3;
      const people = NPCS.filter(n => !n.dead).map(n => n.mesh.position);
      if (d.open && !near(player.position) && !people.some(near) && people.some(o => inside(o, h))) setDoor(d, false);
    } else if (wasAlarm) setDoor(d, true);
  }
  if (!alarm) NPCS.forEach(n => { if (n.job !== 'askar') n.run = false; });
  wasAlarm = alarm;
}

// Yovuzlar devorni aylanib o'tadi, yopiq eshikni buzadi
function enemyMove(e, tx, tz, dt, speed, anim) {
  e.pathT = (e.pathT || 0) - dt;
  if (e.pathT <= 0 || !e.path || !e.path.length) {
    e.path = findPath(e.x, e.z, tx, tz) || [];
    e.pathT = 1;
  }
  const w = e.path[0] || { x: tx, z: tz };
  const dx = w.x - e.x, dz = w.z - e.z, len = Math.hypot(dx, dz);
  if (len < 0.15) { e.path.shift(); return; }
  const step = Math.min(speed * dt, len);
  const nx = e.x + dx / len * step, nz = e.z + dz / len * step;
  const door = DOORS.find(d => !d.broken && !d.open && inBox(nx, nz, d.box, PLAYER_RADIUS));
  if (door) {
    tickAnim(e.actor, dt, 'fight');
    if (e.cd <= 0) {
      e.cd = 2;
      door.hp -= 2;
      if (door.hp <= 0) {
        door.broken = true;
        door.pivot.visible = false;
        showMsg('Yovuz eshikni buzdi!');
      }
    }
    return;
  }
  tightMove = blocked(e.x, e.z);
  const free = tightMove && blocked(e.x, e.z);   // devor ichida qolib ketsa, chiqib oladi
  if (free || !blocked(nx, e.z)) e.x = nx;
  if (free || !blocked(e.x, nz)) e.z = nz;
  tightMove = false;
  tickAnim(e.actor, dt, anim);
}

// Qo'ldagi asbob (kirka yoki bolta)
let toolSprite = null;
const toolTex = {};
function updateHeld() {
  if (!toolSprite) {
    for (const k of ['kirka', 'bolta']) toolTex[k] = new THREE.TextureLoader().load(k + '.png');
    toolSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: toolTex.kirka, transparent: true, alphaTest: 0.1 }));
    toolSprite.scale.set(0.8, 0.8, 1);
    scene.add(toolSprite);
  }
  const t = state.held;
  toolSprite.visible = !!toolTex[t] && !state.dead && countItem(t) > 0;
  if (toolTex[t]) toolSprite.material.map = toolTex[t];
  // kameraga biroz yaqin, o'ng qo'l tomonda
  toolSprite.position.set(player.position.x + Math.cos(yaw) * 0.45 + Math.sin(yaw) * 0.1,
    player.position.y + 0.75, player.position.z - Math.sin(yaw) * 0.45 + Math.cos(yaw) * 0.1);
}

// Qurilgan zina va tom
const ROOF_Y = 3;
let onBuilt = false, fallSpeed = 0;
function fallPlayer(dt) {
  if (!fallSpeed) return;
  fallSpeed += 6 * dt;   // kattalashtirsangiz tezroq tushadi
  player.position.y = Math.max(0, player.position.y - fallSpeed * dt);
  if (player.position.y === 0) fallSpeed = 0;
}
const builtAt = (kind, x, z) => BUILT.find(b => b.kind === kind && Math.abs(x - b.x) <= 1 && Math.abs(z - b.z) <= 1);
function builtStairY(b, x, z) {
  const d = b.axis[0] === 'x' ? x - b.x : z - b.z;
  return ROOF_Y * Math.min(Math.max((b.axis[1] === '+' ? d + 1 : 1 - d) / 2, 0), 1);
}

// Qahramon bir nuqtadan ikkinchisiga o'tishi mumkinmi
function canMove(fx, fz, tx, tz) {
  if (blocked(tx, tz, playerFloor, true)) return false;
  const st = builtAt('zina', tx, tz);   // zinaga faqat pastki yoki yuqori uchidan kiriladi
  if (st && Math.abs(builtStairY(st, tx, tz) - player.position.y) > 1) return false;
  // Yuqori qavatdan zinaga faqat yuqori uchi (sharq) tomondan kirish mumkin
  if (playerFloor === 1 && inStairs(tx, tz) && !inStairs(fx, fz) && fx < STAIRS.x1) return false;
  return true;
}

// Qahramon balandligi: zinada ko'tariladi, yuqori qavatda H1 da turadi
function updatePlayerHeight() {
  const x = player.position.x, z = player.position.z;
  const st = builtAt('zina', x, z);
  const roof = player.position.y > 2.4 && builtAt('tom', x, z);
  if (st || roof) {
    player.position.y = st ? builtStairY(st, x, z) : ROOF_Y;
    playerFloor = player.position.y > 1.5 ? 1 : 0;
    onBuilt = true;
    return;
  }
  if (onBuilt) { onBuilt = false; playerFloor = 0; fallSpeed = 0.01; }
  if (fallSpeed) return;   // tushayotganda balandlikni fallPlayer boshqaradi
  if (inStairs(x, z)) {
    const y = stairY(x);
    player.position.y = y;
    playerFloor = y > 1.75 ? 1 : 0;
  } else if (playerFloor === 1) {
    player.position.y = PH.H1;
  } else {
    player.position.y = 0;
  }
}

// Devor ichiga tushib qolsa, eng yaqin bo'sh joyga chiqaradi
function unstickPlayer() {
  if (playerFloor !== 0) return;
  const stuck = (x, z) => OBSTACLES.some(o => o.floor !== 1 && inBox(x, z, o, PLAYER_RADIUS));
  const p = player.position;
  if (!stuck(p.x, p.z)) return;
  for (let r = 0.1; r <= 3; r += 0.1) {
    for (let i = 0; i < 16; i++) {
      const x = p.x + Math.cos(i * Math.PI / 8) * r, z = p.z + Math.sin(i * Math.PI / 8) * r;
      if (!stuck(x, z)) { p.x = x; p.z = z; return; }
    }
  }
}

function buildPlayerHouse() {
  const { half, H1, H2 } = PH;
  const g = new THREE.Group();
  const slabMat = new THREE.MeshLambertMaterial({ color: 0xb08a5a });

  // Pastki qavat pol
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * half, 2 * half),
    new THREE.MeshLambertMaterial({ color: 0x9c7a55 })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0.02, 0);
  g.add(floorMesh);

  // Tashqi devorlar (2 qavat balandligida)
  buildWall(g, 'x', -half, -half, half, [
    { kind: 'window', x0: -2.6, x1: -1.4, y0: 1.2, y1: 2.6 },
    { kind: 'window', x0: 1.4, x1: 2.6, y0: 1.2, y1: 2.6 }
  ], H2);
  buildWall(g, 'x', half, -half, half, [
    { kind: 'door', x0: -2.6, x1: -1.4, y0: 0, y1: 2.2 }
  ], H2);
  buildWall(g, 'z', -half, -half, half, [
    { kind: 'window', x0: -0.6, x1: 0.6, y0: 1.2, y1: 2.6 }
  ], H2);
  buildWall(g, 'z', half, -half, half, [
    { kind: 'window', x0: -2.6, x1: -1.4, y0: 1.2, y1: 2.6 }
  ], H2);

  // Yuqori qavatda eshik teshigi yopiq: tepadagi devor (lintel) yuqori qavat balandligida
  OBSTACLES.push({ minX: -2.6, maxX: -1.4, minZ: half - 0.15, maxZ: half + 0.15, floor: 1 });

  // Pastki qavat ichki devori (x = 0): reception va ombor o'rtasida yo'lak
  BUILD_FLOOR = 0;
  buildWall(g, 'z', 0, -half, half, [
    { kind: 'door', x0: -0.6, x1: 0.6, y0: 0, y1: 2.2 }
  ], H1);
  BUILD_FLOOR = undefined;

  // Yuqori qavat poli (zina teshigi bor)
  const slabs = [[-half, half, -half, STAIRS.z0], [-half, STAIRS.x0, STAIRS.z0, half], [STAIRS.x1, half, STAIRS.z0, half]];
  for (const [a, b, c, d] of slabs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.2, d - c), slabMat);
    m.position.set((a + b) / 2, H1 - 0.1, (c + d) / 2);
    g.add(m);
  }

  // Zina (qiya)
  const sx = STAIRS.x1 - STAIRS.x0, sy = STAIRS.rise;
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(sx, sy), 0.2, STAIRS.z1 - STAIRS.z0), slabMat);
  ramp.position.set((STAIRS.x0 + STAIRS.x1) / 2, sy / 2, (STAIRS.z0 + STAIRS.z1) / 2);
  ramp.rotation.z = Math.atan2(sy, sx);
  g.add(ramp);

  // Eshik va derazalar (animatsiya bilan)
  makeDoor(g, 'x', half, -2, 1.2);
  makeWindow(g, 'x', -half, -2, 1.2);
  makeWindow(g, 'x', -half, 2, 1.2);
  makeWindow(g, 'z', -half, 0, 1.2);
  makeWindow(g, 'z', half, -2, 1.2);

  // Yuqori qavatdagi kravat
  makeBed(g, -2, 1, H1);

  // Tom
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(2 * half + 0.4, 0.4, 2 * half + 0.4),
    new THREE.MeshLambertMaterial({ color: 0x8b3a2b })
  );
  roof.position.set(0, H2 + 0.2, 0);
  g.add(roof);

  scene.add(g);
}

// Qahramon (uy tashqarisida boshlanadi)
const playerActor = makeActor(0, 9);
const player = playerActor.sprite;

// Ichki tekshiruv: nuqta quti ichida bo'lsa (radius bilan)
function inBox(x, z, o, r) {
  return x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r;
}

// Qahramon yoki odam shu nuqtada to'qnashadimi
// Odamlar rasmi devorga kirib ketmasligi uchun devordan uzoqroq yuradi
const NPC_RADIUS = 0.65;
let tightMove = false;

function blocked(x, z, floor = 0, forPlayer = false) {
  // Qahramon, eshik atrofi va devorga taqalib qolganlar uchun kichik masofa
  const r = forPlayer || tightMove || DOORS.some(d => Math.hypot(x - d.x, z - d.z) < 1.4) ? PLAYER_RADIUS : NPC_RADIUS;
  for (const o of OBSTACLES) {
    if (o.floor !== undefined && o.floor !== floor) continue;
    if (inBox(x, z, o, r)) return true;
  }
  for (const d of DOORS) {
    if (d.broken || !inBox(x, z, d.box, PLAYER_RADIUS)) continue;
    if (forPlayer) {
      if (Math.abs(d.angle) < 0.3) return true;   // qahramon yopiq eshikdan o'tolmaydi
    }
  }
  return false;
}

// Kamera holati
let yaw = 0;
let pitch = 0.5;
let fovValue = 60;
let mode = 'third'; // 'third' (tepadan) yoki 'first' (ko'z bilan)
const CAM_DIST = 12;

function clampPitch() {
  if (mode === 'third') pitch = Math.min(Math.max(pitch, 0.05), 1.3);
  else pitch = Math.min(Math.max(pitch, -1.2), 1.2);
}

// Klaviatura (kompyuterda test uchun)
const keys = {};
window.addEventListener('keydown', e => keys[e.key.toLowerCase()] = true);
window.addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);

// Telefon: chap tomonda joystick, o'ng tomonda ekranni surib kamerani boshqarish
let joyId = null, joyCenter = { x: 0, y: 0 }, joyVec = { x: 0, y: 0 };
let lookId = null, lookLast = { x: 0, y: 0 };
const joyBase = document.getElementById('joyBase');
const joyKnob = document.getElementById('joyKnob');
const JOY_RADIUS = 60;

renderer.domElement.addEventListener('touchstart', e => {
  for (const t of e.changedTouches) {
    if (t.clientX < window.innerWidth / 2 && joyId === null) {
      joyId = t.identifier;
      joyCenter = { x: t.clientX, y: t.clientY };
      joyBase.style.left = joyCenter.x + 'px';
      joyBase.style.top = joyCenter.y + 'px';
      joyKnob.style.left = joyCenter.x + 'px';
      joyKnob.style.top = joyCenter.y + 'px';
      joyBase.style.display = 'block';
      joyKnob.style.display = 'block';
    } else if (t.clientX >= window.innerWidth / 2 && lookId === null) {
      lookId = t.identifier;
      lookLast = { x: t.clientX, y: t.clientY };
    }
  }
}, { passive: false });

renderer.domElement.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) {
      let dx = t.clientX - joyCenter.x;
      let dy = t.clientY - joyCenter.y;
      const len = Math.hypot(dx, dy);
      if (len > JOY_RADIUS) {
        dx = dx / len * JOY_RADIUS;
        dy = dy / len * JOY_RADIUS;
      }
      joyKnob.style.left = (joyCenter.x + dx) + 'px';
      joyKnob.style.top = (joyCenter.y + dy) + 'px';
      joyVec = { x: dx / JOY_RADIUS, y: -dy / JOY_RADIUS };
    } else if (t.identifier === lookId) {
      yaw -= (t.clientX - lookLast.x) * 0.006;
      pitch -= (t.clientY - lookLast.y) * 0.005;
      clampPitch();
      lookLast = { x: t.clientX, y: t.clientY };
    }
  }
}, { passive: false });

function endTouch(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) {
      joyId = null;
      joyVec = { x: 0, y: 0 };
      joyBase.style.display = 'none';
      joyKnob.style.display = 'none';
    }
    if (t.identifier === lookId) lookId = null;
  }
}
renderer.domElement.addEventListener('touchend', endTouch);
renderer.domElement.addEventListener('touchcancel', endTouch);

// Sozlama tugmasi: menyu ochiladi (ko'rish va tugmalar joylashuvi)
document.getElementById('settingsBtn').addEventListener('click', () => openSettings());

// Rejim tugmasi: tepadan yoki ko'z bilan
const modeBtn = document.createElement('button');
modeBtn.textContent = 'Ko\'z bilan';
modeBtn.style.cssText = 'position:fixed;top:52px;right:12px;padding:8px 14px;font-size:16px;' +
  'background:rgba(0,0,0,0.5);color:#fff;border:none;border-radius:8px;';
document.body.appendChild(modeBtn);
modeBtn.addEventListener('click', () => {
  mode = mode === 'third' ? 'first' : 'third';
  modeBtn.textContent = mode === 'third' ? 'Ko\'z bilan' : 'Tepadan';
  clampPitch();
});

// Eshik/deraza tugmasi: qahramon yaqinida chiqadi
const interactBtn = document.createElement('button');
interactBtn.style.cssText = 'position:fixed;bottom:40px;right:20px;padding:12px 18px;font-size:16px;' +
  'background:rgba(0,0,0,0.6);color:#fff;border:none;border-radius:10px;display:none;';
document.body.appendChild(interactBtn);

// Qabulchi va ombor tugmasi: pastda, o'rtada
const actionBtn = document.createElement('button');
actionBtn.style.cssText = 'position:fixed;bottom:84px;left:50%;transform:translateX(-50%);padding:12px 18px;' +
  'font-size:16px;background:rgba(0,0,0,0.6);color:#fff;border:none;border-radius:10px;display:none;';
document.body.appendChild(actionBtn);

// Holat paneli (ovqat va aholi soni)
const hud = document.createElement('div');
hud.style.cssText = 'position:fixed;top:12px;left:12px;color:#fff;background:rgba(0,0,0,0.5);' +
  'padding:6px 10px;border-radius:8px;font-size:15px;';
document.body.appendChild(hud);

// Jon ko'rsatkichi: alohida qizil chiziq
const hpBar = document.createElement('div');
hpBar.style.cssText = 'position:fixed;top:52px;left:12px;width:200px;height:18px;background:rgba(0,0,0,0.5);' +
  'border-radius:9px;overflow:hidden;';
const hpFill = document.createElement('div');
hpFill.style.cssText = 'height:100%;width:100%;background:#e53935;transition:width 0.2s;';
hpBar.appendChild(hpFill);
const hpText = document.createElement('div');
hpText.style.cssText = 'position:absolute;top:0;left:0;right:0;text-align:center;color:#fff;font-size:12px;line-height:18px;';
hpBar.appendChild(hpText);
document.body.appendChild(hpBar);

// Xabar paneli
const toast = document.createElement('div');
toast.style.cssText = 'position:fixed;top:90px;left:50%;transform:translateX(-50%);color:#fff;' +
  'background:rgba(0,0,0,0.7);padding:8px 14px;border-radius:8px;font-size:15px;display:none;' +
  'max-width:80%;text-align:center;';
document.body.appendChild(toast);
let toastTimer = 0;
function showMsg(text) {
  toast.textContent = text;
  toast.style.display = 'block';
  toastTimer = 3;
}

let nearest = null;
function findNearest() {
  let best = null, bestD = 2.5;
  for (const it of [...DOORS, ...WINDOWS]) {
    if (it.broken) continue;
    const d = Math.hypot(player.position.x - it.x, player.position.z - it.z);
    if (d < bestD) { bestD = d; best = it; }
  }
  return best;
}
function toggle(it) {
  if (!it) return;
  it.open = !it.open;
  it.target = it.open ? -Math.PI / 2 : 0;
}
interactBtn.addEventListener('click', () => toggle(nearest));

// ===== Aholi tizimi =====
let receptionist = null;
const CHEST_POS = { x: 2.5, z: -2.5 };   // ombor (pastki qavat, sharq xona)

// ===== Ustaxona va Craft =====
const WORKSHOP = { x: 8, z: -20 };
const RECIPES = {
  ketmon: { name: 'Ketmon', wood: 2, stone: 1, time: 30 },
  kravat: { name: 'Kravat', wood: 5, stone: 0, time: 60 },
  qilich: { name: 'Qilich', wood: 3, stone: 2, time: 45 },
  ykirka: { name: 'Yog\'och kirka', wood: 3, stone: 0, time: 10 },
  kirka: { name: 'Toshli kirka', wood: 2, stone: 3, time: 30 },
  bolta: { name: 'Bolta', wood: 3, stone: 1, time: 30 },
  devor: { name: 'Devor', wood: 0, stone: 2, time: 5 },
  darvoza: { name: 'Darvoza', wood: 1, stone: 3, time: 8 },
  minora: { name: 'Minora', wood: 0, stone: 8, time: 15 },
  stol: { name: 'Craft stol', wood: 6, stone: 0, time: 10 },
  eshik: { name: 'Eshik', wood: 5, stone: 0, time: 8 },
  tom: { name: 'Tom', wood: 4, stone: 0, time: 8 },
  zina: { name: 'Zina', wood: 4, stone: 0, time: 8 }
};
let usta = null;

const craftMenu = document.createElement('div');
craftMenu.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
  'background:rgba(0,0,0,0.85);color:#fff;padding:16px;border-radius:12px;display:none;min-width:260px;font-size:16px;max-height:80%;overflow-y:auto;';
document.body.appendChild(craftMenu);

function openCraftMenu() {
  craftMenu.innerHTML = '';
  const title = document.createElement('div');
  title.textContent = 'Craft';
  title.style.cssText = 'font-weight:bold;margin-bottom:8px;';
  craftMenu.appendChild(title);
  // Inventardagidek kataklar. Rasmi yo'q buyumlarga belgi qo'yilgan
  const ICONS = { ketmon: '⚒️', kravat: '🛏️', qilich: '🗡️', devor: '🧱', darvoza: '⛩️', minora: '🗼',
    stol: '🛠️', eshik: '🚪', tom: '🏠', zina: '🪜' };
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,78px);gap:6px;';
  for (const key of Object.keys(RECIPES)) {
    const r = RECIPES[key];
    const btn = document.createElement('button');
    btn.disabled = !(countItem('wood') >= r.wood && countItem('stone') >= r.stone);
    btn.style.cssText = 'height:92px;padding:4px;border-radius:8px;border:2px solid #1e9e1e;background:#0f4d17;color:#fff;' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;line-height:1.3;' +
      (btn.disabled ? 'opacity:0.4;' : '');
    const pic = document.createElement('div');
    pic.style.cssText = 'width:36px;height:36px;font-size:27px;line-height:36px;background:center/contain no-repeat;';
    if (ICONS[key]) pic.textContent = ICONS[key];
    else pic.style.backgroundImage = 'url(' + key + '.png)';
    const name = document.createElement('b');
    name.textContent = r.name;
    const cost = document.createElement('div');
    cost.textContent = [r.wood && r.wood + ' yog\'och', r.stone && r.stone + ' tosh'].filter(Boolean).join(', ');
    const time = document.createElement('div');
    time.textContent = r.time + ' s';
    btn.append(pic, name, cost, time);
    btn.addEventListener('click', () => startCraft(key));
    grid.appendChild(btn);
  }
  craftMenu.appendChild(grid);
  const inv = document.createElement('div');
  inv.textContent = 'Inventarda: ketmon ' + countItem('ketmon') + ', kravat ' + countItem('kravat');
  inv.style.cssText = 'margin-top:8px;font-size:14px;';
  craftMenu.appendChild(inv);
  const close = document.createElement('button');
  close.textContent = 'Yopish';
  close.style.cssText = 'display:block;width:100%;margin-top:8px;padding:10px;font-size:15px;';
  close.addEventListener('click', () => { craftMenu.style.display = 'none'; });
  craftMenu.appendChild(close);
  craftMenu.style.display = 'block';
}

function startCraft(key) {
  const r = RECIPES[key];
  if (countItem('wood') < r.wood || countItem('stone') < r.stone) {
    showMsg('Resurs yetmaydi.');
    return;
  }
  removeItem('wood', r.wood);
  if (r.stone) removeItem('stone', r.stone);
  state.crafts.push({ key, left: r.time });
  showMsg(r.name + ' yasalmoqda...');
  craftMenu.style.display = 'none';
}

// ===== Inventar: pastda 4 katak doim, "Inventar" bosilsa 16 katak =====
const hotbar = document.createElement('div');
hotbar.style.cssText = 'position:fixed;bottom:8px;left:50%;transform:translateX(-50%);display:flex;gap:6px;';
document.body.appendChild(hotbar);
const hotSlots = [];
for (let i = 0; i < 4; i++) {
  const d = document.createElement('div');
  d.style.cssText = 'width:60px;height:60px;background:rgba(0,0,0,0.55);border:2px solid rgba(255,255,255,0.6);' +
    'border-radius:8px;color:#fff;font-size:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;';
  hotbar.appendChild(d);
  hotSlots.push(d);
  d.dataset.slot = i;
  d.style.touchAction = 'none';
  d.addEventListener('click', () => pickFromSlot(i));
}

const invBtn = document.createElement('button');
invBtn.textContent = 'Inventar';
invBtn.style.cssText = 'position:fixed;top:92px;right:12px;padding:8px 14px;font-size:16px;' +
  'background:rgba(0,0,0,0.5);color:#fff;border:none;border-radius:8px;';
document.body.appendChild(invBtn);

const invPanel = document.createElement('div');
invPanel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(0,0,0,0.88);' +
  'color:#fff;padding:14px;border-radius:12px;display:none;';
document.body.appendChild(invPanel);

const ITEM_LABEL = { stol: 'Craft stol', eshik: 'Eshik', tom: 'Tom', zina: 'Zina', devor: 'Devor', darvoza: 'Darvoza', minora: 'Minora', wood: 'Yog\'och', stone: 'Tosh', ketmon: 'Ketmon', kravat: 'Kravat', qilich: 'Qilich', kirka: 'Toshli kirka', ykirka: 'Yog\'och kirka', bolta: 'Bolta' };

const SLOT_EMOJI = { ketmon: '⚒️', kravat: '🛏️', qilich: '🗡️', ykirka: '⛏️', wood: '🪵', stone: '🪨',
  devor: '🧱', darvoza: '⛩️', minora: '🗼', stol: '🛠️', eshik: '🚪', tom: '🏠', zina: '🪜' };

function renderSlot(el, s) {
  el.innerHTML = '';
  el.dataset.item = s ? s.type : '';
  const img = s && (s.type === 'kirka' || s.type === 'bolta');
  el.style.backgroundImage = img ? 'url(' + s.type + '.png)' : '';
  el.style.backgroundSize = '75%';
  el.style.backgroundRepeat = 'no-repeat';
  el.style.backgroundPosition = 'center';
  if (!s) return;
  if (!img) {
    const pic = document.createElement('div');
    pic.style.cssText = 'font-size:30px;line-height:34px;';
    pic.textContent = SLOT_EMOJI[s.type] || '📦';
    el.appendChild(pic);
  }
  const name = document.createElement('div');
  name.textContent = ITEM_LABEL[s.type] || s.type;
  name.style.cssText = 'font-size:10px;line-height:11px;';
  const cnt = document.createElement('div');
  cnt.textContent = s.count;
  cnt.style.cssText = 'font-weight:bold;font-size:15px;';
  if (!img) el.appendChild(name);
  el.appendChild(cnt);
}

function renderInventory() {
  for (let i = 0; i < 4; i++) renderSlot(hotSlots[i], state.slots[i]);
  if (invPanel.style.display !== 'block') return;
  invPanel.innerHTML = '';
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,68px);gap:6px;';
  for (let i = 0; i < SLOT_MAX; i++) {
    const d = document.createElement('div');
    d.style.cssText = 'width:68px;height:68px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.4);' +
      'border-radius:6px;font-size:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;';
    renderSlot(d, state.slots[i]);
    d.dataset.slot = i;
    d.style.touchAction = 'none';
    d.addEventListener('click', () => pickFromSlot(i));
    grid.appendChild(d);
  }
  invPanel.appendChild(grid);
  const close = document.createElement('button');
  close.textContent = 'Yopish';
  close.style.cssText = 'display:block;width:100%;margin-top:10px;padding:10px;font-size:15px;';
  close.addEventListener('click', () => { invPanel.style.display = 'none'; });
  invPanel.appendChild(close);
}

invBtn.addEventListener('click', () => {
  invPanel.style.display = invPanel.style.display === 'block' ? 'none' : 'block';
  renderInventory();
});

// ===== Kravatni qo'lga olish va uy ichiga qo'yish =====
function pickFromSlot(i) {
  const s = state.slots[i];
  if (!s) return;
  if (s.type === 'ykirka') {
    state.held = state.held === 'ykirka' ? null : 'ykirka';
    showMsg(state.held ? 'Yog\'och kirka qo\'lingizda. Tosh oldida "Qazib olish" bosing.' : 'Yog\'och kirka qo\'yildi.');
    return;
  }
  if (s.type === 'eshik') {
    state.held = state.held === 'eshik' ? null : 'eshik';
    invPanel.style.display = 'none';
    showMsg(state.held ? 'Buzilgan eshik oldiga boring.' : 'Eshik qo\'yildi.');
  } else if (s.type === 'bolta') {
    state.held = state.held === 'bolta' ? null : 'bolta';
    invPanel.style.display = 'none';
  } else if (s.type === 'kirka') {
    state.held = state.held === 'kirka' ? null : 'kirka';
    invPanel.style.display = 'none';
    showMsg(state.held ? 'Kirka qo\'lingizda. Devor oldida "Buzish" tugmasini bosing.' : 'Kirka qo\'yildi.');
  } else if (COST[s.type]) {
    state.held = s.type;
    invPanel.style.display = 'none';
    showMsg('Joyni tanlab, "Qurish" tugmasini bosing.');
  } else if (s.type === 'kravat') {
    state.held = 'kravat';
    showMsg('Kravat qo\'lingizda. Uy ichida "Qo\'yish" tugmasini bosing.');
  } else if (s.type === 'ketmon') {
    if (state.held === 'ketmon') {
      state.held = null;
      showMsg('Ketmon qo\'yildi.');
    } else {
      state.held = 'ketmon';
      showMsg('Ketmon qo\'lingizda. Qazish uchun yer oldida "Qazish" tugmasini bosing.');
    }
  }
}

// Qahramon aholi uyi ichidami (uy devorlari ichida)
function houseAt(x, z) {
  for (const h of HOUSES) {
    if (Math.abs(x - h.x) < 2.5 && Math.abs(z - h.z) < 2.5) return h;
  }
  return null;
}

// Yerga qo'yilgan kravatlar (uyda emas): faqat ko'rinish, aholi joyi hisoblanmaydi
const groundBeds = [];

function placeBed() {
  const px = player.position.x, pz = player.position.z;
  const h = houseAt(px, pz);
  const all = h ? h.bedObjs : groundBeds;
  for (const b of [...all, ...groundBeds]) {
    if (Math.hypot(b.x - px, b.z - pz) < 1.6) {
      showMsg('Bu joyda kravat bor. Boshqa joy tanlang.');
      return;
    }
  }
  if (!removeItem('kravat', 1)) {
    showMsg('Kravat yo\'q.');
    state.held = null;
    return;
  }
  const bed = makeBed(scene, px, pz);
  if (h) {
    h.bedObjs.push(bed);
    h.beds++;
    showMsg('Kravat qo\'yildi. Bu uyda endi 1 joy ko\'proq.');
  } else {
    groundBeds.push({ x: px, z: pz, used: false, mesh: bed });
    showMsg('Kravat yerga qo\'yildi. Aholi shu yerda yashay oladi.');
  }
  if (countItem('kravat') === 0) state.held = null;
}

// ===== Aholi menyusi: ketmon berish, qurol (keyinroq), kasbni bekor qilish =====
const npcMenu = document.createElement('div');
npcMenu.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(0,0,0,0.88);' +
  'color:#fff;padding:16px;border-radius:12px;display:none;min-width:250px;font-size:15px;';
document.body.appendChild(npcMenu);
let nearNpc = null;
let menuNpc = null;   // aholi menyusi qaysi odamga tegishli

function makeMenuBtn(text, enabled, onClick) {
  const b = document.createElement('button');
  b.textContent = text;
  b.disabled = !enabled;
  b.style.cssText = 'display:block;width:100%;margin:6px 0;padding:10px;font-size:15px;';
  b.addEventListener('click', onClick);
  return b;
}

function openNpcMenu(npc) {
  menuNpc = npc;
  npcMenu.innerHTML = '';
  const title = document.createElement('div');
  title.textContent = 'Aholi #' + (NPCS.indexOf(npc) + 1) + (npc.job === 'dehqon' ? ' (dehqon)' : ' (kasbsiz)');
  title.style.cssText = 'font-weight:bold;margin-bottom:10px;';
  npcMenu.appendChild(title);
  npcMenu.appendChild(makeMenuBtn('Ketmon berish', !npc.job && countItem('ketmon') > 0, () => giveHoe(npc)));
  npcMenu.appendChild(makeMenuBtn('Qorovul qilish', !npc.job, () => giveGuard(npc)));
  npcMenu.appendChild(makeMenuBtn('Chopar qilish (tez yuguradi)', !npc.job, () => giveScout(npc)));
  if (npc.job === 'chopar') {
    const idle = !npc.scout || npc.scout.phase === 'idle';
    npcMenu.appendChild(makeMenuBtn('Raqibga yuborish', idle, () => sendScout(npc)));
  }
  npcMenu.appendChild(makeMenuBtn('Kirka berish (tosh uchun)', !npc.job && countItem('kirka') > 0, () => giveTool(npc, 'tosh')));
  npcMenu.appendChild(makeMenuBtn('Bolta berish (yog\'och uchun)', !npc.job && countItem('bolta') > 0, () => giveTool(npc, 'yogoch')));
  npcMenu.appendChild(makeMenuBtn('Qurol berish (qilich)', !npc.job && countItem('qilich') > 0, () => giveWeapon(npc)));
  if (npc.job === 'askar') {
    npcMenu.appendChild(makeMenuBtn(npc.follow ? 'Ergashishni to\'xtatish (shu yerda turadi)' : 'Menga ergash', true, () => toggleFollow(npc)));
  }
  npcMenu.appendChild(makeMenuBtn('Kasbini bekor qilish', !!npc.job, () => cancelJob(npc)));
  npcMenu.appendChild(makeMenuBtn('Yopish', true, () => { npcMenu.style.display = 'none'; }));
  npcMenu.style.display = 'block';
}

function giveHoe(npc) {
  if (!removeItem('ketmon', 1)) {
    showMsg('Ketmon yo\'q.');
    return;
  }
  npc.job = 'dehqon';
  setFarmer(npc.actor, true);
  npcMenu.style.display = 'none';
  showMsg('Aholi dehqon bo\'ldi.');
}

function cancelJob(npc) {
  if (!npc.job) return;
  const was = npc.job;
  npc.job = null;
  npc.plots.clear();
  npc.gather = null;
  if (was === 'tosh') addItem('kirka', 1);
  if (was === 'yogoch') addItem('bolta', 1);
  setFarmer(npc.actor, false);
  setLook(npc.actor, 'konchi', false);
  setLook(npc.actor, 'otinchi', false);
  setLook(npc.actor, 'soldier', false);
  setLook(npc.actor, 'guard', false);
  npcMenu.style.display = 'none';
  if (was === 'dehqon') {
    if (addItem('ketmon', 1)) showMsg('Kasb bekor qilindi, ketmon sizga qaytdi.');
    else showMsg('Inventar to\'la, ketmon qaytmadi!');
  }
}

// ===== Asosiy ariq, kanal qazish va suv oqimi =====
const RIVER = { x0: -30, x1: 30, z: 26 };   // asosiy ariq: doim suvli, o'zgarmas
const dugCells = new Map();                  // "x,z" -> kanal yoki qazilgan yer (mesh)
const waterSet = new Set();                  // suv yetib kelgan kvadratlar
const cellKey = (x, z) => x + ',' + z;
state.dig = null;                            // hozirgi qazish jarayoni

function buildRiver() {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(RIVER.x1 - RIVER.x0 + 1, 1),
    new THREE.MeshLambertMaterial({ color: 0x3aa0ff })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set((RIVER.x0 + RIVER.x1) / 2, 0.04, RIVER.z);
  scene.add(m);
  // Qahramon va odamlar asosiy ariqqa kira olmasligi uchun
  OBSTACLES.push({ minX: RIVER.x0 - 0.5, maxX: RIVER.x1 + 0.5, minZ: RIVER.z - 0.5, maxZ: RIVER.z + 0.5 });
}

// Suv asosiy ariqdan qazilgan kanallar bo'ylab oqadi
function recomputeWater() {
  waterSet.clear();
  const q = [];
  for (let x = RIVER.x0; x <= RIVER.x1; x++) {
    for (const dz of [-1, 1]) {
      const k = cellKey(x, RIVER.z + dz);
      if (dugCells.has(k) && !waterSet.has(k)) {
        waterSet.add(k);
        q.push([x, RIVER.z + dz]);
      }
    }
  }
  while (q.length) {
    const [x, z] = q.shift();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz, k = cellKey(nx, nz);
      if (dugCells.has(k) && !waterSet.has(k)) {
        waterSet.add(k);
        q.push([nx, nz]);
      }
    }
  }
  for (const [k, mesh] of dugCells) {
    mesh.material.color.set(waterSet.has(k) ? 0x3aa0ff : 0x7a5230);
  }
}

function canDigAt(cx, cz) {
  if (dugCells.has(cellKey(cx, cz))) return false;
  if (cz === RIVER.z && cx >= RIVER.x0 && cx <= RIVER.x1) return false;
  if (houseAt(cx, cz)) return false;
  if (Math.abs(cx) < PH.half && Math.abs(cz) < PH.half) return false;   // qahramon uyi ichida emas
  return state.held === 'ketmon' && countItem('ketmon') > 0;
}

function finishDig(cx, cz) {
  const k = cellKey(cx, cz);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x7a5230 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(cx, 0.03, cz);
  scene.add(m);
  dugCells.set(k, m);
  recomputeWater();
  showMsg(waterSet.has(k) ? 'Kanal qazildi, suv keldi!' : 'Yer qazildi. Suv hali yetib bormadi.');
}

function startDig() {
  const cx = Math.round(player.position.x), cz = Math.round(player.position.z);
  if (!canDigAt(cx, cz)) {
    showMsg(state.held === 'ketmon' ? 'Bu yerda qazib bo\'lmaydi.' : 'Avval ketmonni qo\'lingizga oling.');
    return;
  }
  state.dig = { cx, cz, t: 0 };
  showMsg('Qazilmoqda... (3 soniya)');
}

// Qazish jarayoni: 3 soniya, qahramon siljisa to'xtaydi
function updateDig(dt) {
  if (!state.dig) return;
  const d = state.dig;
  if (Math.round(player.position.x) !== d.cx || Math.round(player.position.z) !== d.cz) {
    state.dig = null;
    showMsg('Qazish to\'xtadi.');
    return;
  }
  d.t += dt;
  if (d.t >= 3) {
    state.dig = null;
    if (d.fill) finishFill(d.cx, d.cz);
    else if (d.till) finishTill(d.cx, d.cz);
    else finishDig(d.cx, d.cz);
  }
}

// Qazilgan kvadratni qayta ko'mish (ketmon qo'lda)
function fillable(cx, cz) {
  return dugCells.has(cellKey(cx, cz)) && state.held === 'ketmon' && countItem('ketmon') > 0;
}

function startFill() {
  const cx = Math.round(player.position.x), cz = Math.round(player.position.z);
  if (!fillable(cx, cz)) return;
  state.dig = { cx, cz, t: 0, fill: true };
  showMsg('Ko\'milmoqda... (3 soniya)');
}

function finishFill(cx, cz) {
  const k = cellKey(cx, cz);
  scene.remove(dugCells.get(k));
  dugCells.delete(k);
  recomputeWater();   // ortidagi kanallardan suv ketadi
  showMsg('Ariq ko\'mildi.');
}

// Yer chopish: tomorqa uchun (suv yonidagi kvadrat)
function tillable(cx, cz) {
  return isFieldCell(cx, cz) && !fieldState.has(cellKey(cx, cz)) && state.held === 'ketmon' && countItem('ketmon') > 0;
}

function startTill() {
  const cx = Math.round(player.position.x), cz = Math.round(player.position.z);
  if (!tillable(cx, cz)) {
    showMsg('Bu yerni chopib bo\'lmaydi (suv yonida, ketmon qo\'lda bo\'lishi kerak).');
    return;
  }
  state.dig = { cx, cz, t: 0, till: true };
  showMsg('Yer chopilmoqda... (3 soniya)');
}

function finishTill(cx, cz) {
  const k = cellKey(cx, cz);
  fieldState.set(k, { s: 'chopilgan', grow: 0 });
  setFieldVisual(k);
  showMsg('Yer chopildi. Endi ekin ekish mumkin.');
}

// ===== Dehqonchilik: tomorqa, bug'doy, hosil =====
const GROW_TIME = 150;          // bug'doy pishishi (sekund)
const FIELD_MAX = 10;           // tomorqa kvadratlarining eng ko'p soni (keyin o'zgartirish mumkin)
const fieldState = new Map();   // "x,z" -> { s: 'chopilgan'|'ekilgan'|'pishgan', grow }
const fieldMeshes = new Map();  // "x,z" -> mesh

function setFieldVisual(k) {
  const f = fieldState.get(k);
  const colors = { chopilgan: 0x8d6e63, ekilgan: 0x9ccc65, pishgan: 0xf9a825 };
  if (!fieldMeshes.has(k)) {
    const [x, z] = k.split(',').map(Number);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x8d6e63 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.035, z);
    scene.add(m);
    fieldMeshes.set(k, m);
  }
  fieldMeshes.get(k).material.color.set(colors[f.s]);
}

// Tomorqa kvadrati: suv yoki asosiy ariq yonida, suv o'zida emas
function isFieldCell(x, z) {
  const k = cellKey(x, z);
  if (waterSet.has(k)) return false;
  if (z === RIVER.z && x >= RIVER.x0 && x <= RIVER.x1) return false;
  if (houseAt(x, z)) return false;
  if (Math.abs(x) < PH.half && Math.abs(z) < PH.half) return false;
  // Suvdan 2 kvadratgacha uzoqlikda bo'lsa bo'ladi
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      const nx = x + dx, nz = z + dz;
      if (waterSet.has(cellKey(nx, nz))) return true;
      if (nz === RIVER.z && nx >= RIVER.x0 && nx <= RIVER.x1) return true;
    }
  }
  return false;
}

function allFieldCells() {
  const seen = new Set();
  const out = [];
  const consider = (x, z) => {
    const k = cellKey(x, z);
    if (seen.has(k)) return;
    seen.add(k);
    if (isFieldCell(x, z)) out.push({ x, z });
  };
  for (let x = RIVER.x0; x <= RIVER.x1; x++) {
    for (const dz of [-2, -1, 1, 2]) consider(x, RIVER.z + dz);
  }
  for (const k of waterSet) {
    const [x, z] = k.split(',').map(Number);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) consider(x + dx, z + dz);
    }
  }
  return out;
}

// Bug'doy o'sishi
function updateFields(dt) {
  for (const [k, f] of fieldState) {
    if (f.s === 'ekilgan') {
      f.grow += dt;
      if (f.grow >= GROW_TIME) {
        f.s = 'pishgan';
        setFieldVisual(k);
      }
    }
  }
}

// Dehqonni nishonga olib boradi. Yetganida true qaytaradi.
function moveToward(npc, tx, tz, dt) {
  // Aholi va askarlar eshikka yetganda uni ochadi
  for (const d of DOORS) {
    if (!d.open && !d.broken && dist2(npc.mesh.position.x, npc.mesh.position.z, d.x, d.z) < 1) setDoor(d, true);
  }
  const p = npc.mesh.position;
  const dx = tx - p.x, dz = tz - p.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.3) return true;
  const step = Math.min((npc.scout && npc.scout.phase !== 'idle' ? 3.6 : npc.run ? 2.8 : 1.5) * dt, dist);
  const ox = p.x, oz = p.z;
  tightMove = blocked(p.x, p.z);   // allaqachon devorga yaqin bo'lsa, qotib qolmasin
  const sx = p.x + dx / dist * step;
  const sz = p.z + dz / dist * step;
  if (!blocked(sx, p.z)) p.x = sx;
  if (!blocked(p.x, sz)) p.z = sz;
  // Devorga urilib turib qolsa, yon tomonga aylanib o'tadi
  if (p.x === ox && p.z === oz) {
    const sideX = -dz / dist * step, sideZ = dx / dist * step;
    for (const s of [1, -1]) {
      const nx = p.x + sideX * s, nz = p.z + sideZ * s;
      if (!blocked(nx, nz)) { p.x = nx; p.z = nz; break; }
    }
  }
  tightMove = false;
  applyFacing(npc.actor, dx);
  tickAnim(npc.actor, dt, npc.run ? 'run' : 'walk');
  return false;
}

// Dehqonning ish tartibi: maydon tanlash, borish, ishlash
function farmerUpdate(npc, dt) {
  if (!npc.farm) npc.farm = { phase: 'seek', tx: 0, tz: 0, kind: null, t: 0 };
  const f = npc.farm;

  if (f.phase === 'seek') {
    // Boshqa dehqonlar band qilgan maydonlar
    const busy = new Set();
    for (const o of NPCS) {
      if (o !== npc && o.farm && o.farm.phase !== 'seek') busy.add(cellKey(o.farm.tx, o.farm.tz));
    }
    // Avval pishgan bug'doy, keyin ishlanmagan yoki ekilmagan maydon
    // Tomorqa hajmi cheklangan: mavjud va rejalashtirilgan kvadratlar soni
    const owner = new Map();
    for (const o of NPCS) if (o.plots) for (const k of o.plots) owner.set(k, o);
    let best = null, bestD = 1e9, bestKind = null;
    for (const c of allFieldCells()) {
      const k = cellKey(c.x, c.z);
      if (busy.has(k)) continue;
      const st = fieldState.get(k);
      const own = owner.get(k);
      if (own && own !== npc) continue;                    // boshqa dehqonning tomorqasi
      if (!own && st && st.s !== 'chopilgan') continue;    // begona, band kvadrat (chopilgan yerni hamma ekishi mumkin)
      if (!own && npc.plots.size >= FIELD_MAX) continue;   // shu dehqonning limiti to'lgan
      let kind = null;
      if (st && st.s === 'pishgan') kind = 'harvest';
      else if (!st || st.s === 'chopilgan') kind = st ? 'plant' : 'plow';
      if (!kind) continue;
      const d = Math.hypot(c.x - npc.mesh.position.x, c.z - npc.mesh.position.z) - (kind === 'harvest' ? 1000 : 0);
      if (d < bestD) { bestD = d; best = c; bestKind = kind; }
    }
    if (!best) {
      tickAnim(npc.actor, dt, 'idle');
      return;
    }
    f.tx = best.x; f.tz = best.z; f.kind = bestKind; f.phase = 'goto'; f.t = 0;
    npc.plots.add(cellKey(best.x, best.z));
    return;
  }

  if (f.phase === 'goto') {
    f.t += dt;
    if (f.t > 40) { f.phase = 'seek'; return; }   // yo'l topilmasa, boshqa maydon
    if (moveToward(npc, f.tx, f.tz, dt)) { f.phase = 'work'; f.t = 0; }
    return;
  }

  if (f.phase === 'work') {
    f.t += dt;
    const k = cellKey(f.tx, f.tz);
    if (f.kind === 'plow') {
      tickAnim(npc.actor, dt, 'dig');
      if (f.t >= 2) {
        fieldState.set(k, { s: 'chopilgan', grow: 0 });
        setFieldVisual(k);
        f.phase = 'seek';
      }
    } else if (f.kind === 'plant') {
      tickAnim(npc.actor, dt, 'idle');
      if (f.t >= 1) {
        fieldState.set(k, { s: 'ekilgan', grow: 0 });
        setFieldVisual(k);
        f.phase = 'seek';
      }
    } else if (f.kind === 'harvest') {
      tickAnim(npc.actor, dt, 'dig');
      if (f.t >= 2) {
        fieldState.set(k, { s: 'chopilgan', grow: 0 });
        setFieldVisual(k);
        state.food += 3;
        showMsg('Dehqon bug\'doy yig\'di: +3 ovqat omborga tushdi.');
        f.phase = 'seek';
      }
    }
  }
}

// ===== Qorovul va dushman =====
const ENEMY_INTERVAL = 180;    // dushman har 3 daqiqada hujum qiladi
// Shuncha hujumdan keyin dushman yana 1 taga ko'payadi (eng ko'pi 10 ta)
const WAVE_STEPS = [3, 6, 10, 14, 18, 22, 26, 30, 34];
let wave = 0;
const GUARD_RANGE = 60;        // qorovul shu masofadagi dushmanni ko'radi
const enemies = [];
let gameTime = 0;
let nextEnemyAt = ZERO_START ? 600 : ENEMY_INTERVAL;   // birinchi yovuz 10 daqiqadan keyin

function giveGuard(npc) {
  npc.job = 'qorovul';
  setLook(npc.actor, 'guard', true);
  npcMenu.style.display = 'none';
  showMsg('Aholi qorovul bo\'ldi.');
}

function spawnEnemy() {
  const ang = Math.random() * Math.PI * 2;
  const x = Math.cos(ang) * 85, z = Math.sin(ang) * 85;
  const actor = makeActor(x, z);
  actor.yovuz = true;
  applyFrame(actor);
  enemies.push({ actor, x, z, warned: false, hp: 30, cd: 0 });
}

function removeEnemy(e) {
  if (e.boss && !e.fleeing) bossKilled(e);
  scene.remove(e.actor.sprite);
  const i = enemies.indexOf(e);
  if (i >= 0) enemies.splice(i, 1);
  if (!enemies.length) playVictory();   // to'lqin to'liq yengildi
}

function updateEnemies(dt) {
  gameTime += dt;
  // Kun va tun: 150s kun, 60s shom, 60s tun, 30s tong
  const t = gameTime % 300;
  const night = t < 150 ? 0 : t < 210 ? (t - 150) / 60 : t < 270 ? 1 : (300 - t) / 30;
  const light = night ? "brightness(" + (1 - 0.6 * night).toFixed(2) + ")" : "";   // kunduzi filtr o'chiq
  if (renderer.domElement.style.filter !== light) renderer.domElement.style.filter = light;
  if (gameTime >= nextEnemyAt) {
    wave++;
    const count = 1 + WAVE_STEPS.filter(n => wave > n).length;
    for (let i = 0; i < count; i++) spawnEnemy();
    nextEnemyAt += ENEMY_INTERVAL;
  }
  for (const e of [...enemies]) {

    // Qorovullar dushmanni ko'rsa, ogohlantiradi (har bir dushman uchun bir marta)
    if (!e.warned) {
      for (const n of NPCS) {
        if (n.job !== 'qorovul' || n.dead) continue;
        const d = Math.hypot(n.mesh.position.x - e.x, n.mesh.position.z - e.z);
        if (d < GUARD_RANGE) {
          enemies.forEach(o => o.warned = true);   // bitta to'lqinga bir marta chalinadi
          playAlarm();
          break;
        }
      }
    }
  }
}

// ===== Jang =====
const PLAYER_HP = 50;
const RESPAWN_TIME = 30;

function dist2(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

function respawnPlayer() {
  state.dead = false;
  state.hp = PLAYER_HP;
  state.deadTimer = 0;
  playerFloor = 0;
  player.position.set(-2, 0, -1.5);   // qahramonning uyi, qabulchi xonasi
  player.visible = true;
  showMsg('Siz uyingizda qayta paydo bo\'ldingiz.');
}

// Askarni yetaklash: qahramon yoniga ergashadi yoki joyida qoladi
function toggleFollow(npc) {
  npcMenu.style.display = 'none';
  if (npc.follow) {
    npc.follow = false;
    npc.home.set(npc.mesh.position.x, npc.mesh.position.z);   // shu joyda posbon
    showMsg('Askar shu yerda turadi.');
  } else {
    npc.follow = true;
    const ang = Math.random() * Math.PI * 2;
    const r = 1 + Math.random() * 1.5;
    npc.followOff = { x: Math.cos(ang) * r, z: Math.sin(ang) * r };   // qahramon atrofida joy
    showMsg('Askar sizga ergashadi.');
  }
}

function giveWeapon(npc) {
  if (!removeItem('qilich', 1)) {
    showMsg('Qilich yo\'q.');
    return;
  }
  npc.job = 'askar';
  setLook(npc.actor, 'soldier', true);
  npc.home.set(npc.mesh.position.x, npc.mesh.position.z);   // askar shu joyda posbon bo'lib turadi
  npc.hp = 20;
  npc.cd = 0;
  npcMenu.style.display = 'none';
  showMsg('Aholi askar bo\'ldi.');
}

// Qahramon qilich bilan uradi (yaqindagi yovuzga, 10 zarar)
function strikeEnemy() {
  if (state.dead || state.strikeCd > 0) return;
  let et = null, bd = 2.5;
  for (const e of enemies) {
    const d = dist2(player.position.x, player.position.z, e.x, e.z);
    if (d < bd) { bd = d; et = e; }
  }
  if (!et) return;
  state.strikeCd = 1.2;
  et.hp -= 5;
  // Raqibga hujum qilsangiz, yaqindagi sheriklari ham nishonga olinadi
  if (et.rival) for (const o of enemies) if (o.rival && dist2(o.x, o.z, et.x, et.z) < 10) o.angry = true;
  setKnock(et, player.position.x, player.position.z, et.x, et.z);
  if (et.hp <= 0) {
    showMsg('Yovuz yengildi!');
    removeEnemy(et);
  }
}

// Zarbadan keyin orqaga uchish (0.3 soniyada, 1 kvadrat masofaga)
function setKnock(o, fx, fz, tx, tz) {
  const dx = tx - fx, dz = tz - fz;
  const d = Math.hypot(dx, dz) || 1;
  o.kx = dx / d / 0.3;
  o.kz = dz / d / 0.3;
  o.kt = 0.3;
}

function updateCombat(dt) {
  // Orqaga uchish
  for (const e of enemies) {
    if (e.kt > 0) {
      e.kt -= dt;
      const nx = e.x + e.kx * dt, nz = e.z + e.kz * dt;
      if (!blocked(nx, e.z)) e.x = nx;
      if (!blocked(e.x, nz)) e.z = nz;
    }
  }
  for (const n of NPCS) {
    if (n.kt > 0) {
      n.kt -= dt;
      const p = n.mesh.position;
      const nx = p.x + n.kx * dt, nz = p.z + n.kz * dt;
      if (!blocked(nx, p.z)) p.x = nx;
      if (!blocked(p.x, nz)) p.z = nz;
    }
  }
  if (state.kt > 0) {
    state.kt -= dt;
    const p = player.position;
    const nx = p.x + state.kx * dt, nz = p.z + state.kz * dt;
    if (!blocked(nx, p.z, playerFloor, true)) p.x = nx;
    if (!blocked(p.x, nz, playerFloor, true)) p.z = nz;
  }

  state.strikeCd = Math.max(0, state.strikeCd - dt);

  // Jon sekin tiklanadi: 1 jon taxminan 10 soniyada
  if (!state.dead && state.hp < PLAYER_HP) state.hp = Math.min(PLAYER_HP, state.hp + dt * 0.1);
  for (const n of NPCS) {
    if (!n.dead && n.hp < 20) n.hp = Math.min(20, n.hp + dt * 0.1);
  }

  // Qahramon o'limi va qayta paydo bo'lishi
  if (state.dead) {
    state.deadTimer -= dt;
    if (state.deadTimer <= 0) respawnPlayer();
  } else if (state.hp <= 0) {
    state.dead = true;
    state.deadTimer = RESPAWN_TIME;
    player.visible = false;
    showMsg('Siz yiqildingiz. 30 soniyadan keyin uyingizda qayta paydo bo\'lasiz.');
  }

  // Yovuzlar: eng yaqin qahramon, askar yoki aholiga yuradi va uradi
  for (const e of [...enemies]) {
    if (e.rival) continue;
    e.cd = Math.max(0, (e.cd || 0) - dt);
    let target = null, bd = 20;
    if (!state.dead) {
      const d = dist2(player.position.x, player.position.z, e.x, e.z);
      if (d < bd) { bd = d; target = { kind: 'player' }; }
    }
    for (const n of NPCS) {
      if (n.dead) continue;
      const d = dist2(n.mesh.position.x, n.mesh.position.z, e.x, e.z);
      if (d < bd) { bd = d; target = { kind: 'npc', n }; }
    }
    let tx = 0, tz = 0;   // nishon yo'q bo'lsa, qishloq markazi
    if (target && target.kind === 'player') { tx = player.position.x; tz = player.position.z; }
    else if (target) { tx = target.n.mesh.position.x; tz = target.n.mesh.position.z; }

    const dx = tx - e.x, dz = tz - e.z, d0 = Math.hypot(dx, dz);
    if (d0 > 1.2 || !hasLine(e.x, e.z, tx, tz)) {
      enemyMove(e, tx, tz, dt, target ? 2.2 : 1.2, target ? 'run' : 'walk');
    } else {
      tickAnim(e.actor, dt, 'fight');
      if (target && e.cd <= 0) {
        e.cd = 2;
        if (target.kind === 'player') {
          state.hp -= 4;
          setKnock(state, e.x, e.z, player.position.x, player.position.z);
        } else {
          setKnock(target.n, e.x, e.z, target.n.mesh.position.x, target.n.mesh.position.z);
          damageNpc(target.n, 4);
        }
      }
    }
    e.actor.sprite.position.set(e.x, 0, e.z);
  }

  // Askarlar: yaqin yovuzga tashlanadi, yo'q bo'lsa uyiga qaytadi
  for (const n of NPCS) {
    if (n.job !== 'askar' || n.dead) continue;
    n.cd = Math.max(0, (n.cd || 0) - dt);
    let et = null, bd = 25;
    for (const e of enemies) {
      const d = dist2(n.mesh.position.x, n.mesh.position.z, e.x, e.z);
      // Raqibga faqat siz urgan bo'lsangiz yoki u sizga yaqin kelsa tashlanadi
      if (e.rival && !e.angry && dist2(player.position.x, player.position.z, e.x, e.z) > 8) continue;
      if (d < bd) { bd = d; et = e; }
    }
    // Jangga yoki qahramondan uzoqda qolsa yuguradi
    n.run = !!et || (n.follow && dist2(n.mesh.position.x, n.mesh.position.z, player.position.x, player.position.z) > 4);
    if (!et) {
      // Yetaklash rejimida qahramon yoniga boradi, aks holda o'z postiga
      const tx = n.follow ? player.position.x + n.followOff.x : n.home.x;
      const tz = n.follow ? player.position.z + n.followOff.z : n.home.y;
      const hd = Math.hypot(tx - n.mesh.position.x, tz - n.mesh.position.z);
      if (hd < 0.5) tickAnim(n.actor, dt, 'idle');
      else followPath(n, tx, tz, dt);
    } else if (bd > 1.2 || !hasLine(n.mesh.position.x, n.mesh.position.z, et.x, et.z)) {
      followPath(n, et.x, et.z, dt);
    } else {
      tickAnim(n.actor, dt, 'fight');
      if (n.cd <= 0) {
        n.cd = 2;
        et.hp -= 3;
        setKnock(et, n.mesh.position.x, n.mesh.position.z, et.x, et.z);
        if (et.hp <= 0) {
          showMsg('Askar yovuzni yengdi!');
          removeEnemy(et);
        }
      }
    }
  }
}

function damageNpc(n, amount) {
  n.hp -= amount;
  if (n.hp <= 0) kill(n);
}

// ===== Askarlar uchun yo'l topish (devor va eshik orqali) =====
const PATH_GRID = 0.5;
const PATH_MIN = -40, PATH_MAX = 40;

// Boshlang'ichdan maqsadgacha bo'sh kvadratlar bo'yicha eng qisqa yo'l
// Yo'l qidirishda har katakni qayta tekshirmaslik uchun kesh
const pathCache = new Map();
let pathCacheSize = -1;
function pathBlocked(k, x, z) {
  if (pathCacheSize !== OBSTACLES.length) { pathCache.clear(); pathCacheSize = OBSTACLES.length; }
  let v = pathCache.get(k);
  if (v === undefined) pathCache.set(k, v = blocked(x, z, 0, false));
  return v;
}

function findPath(sx, sz, tx, tz) {
  const N = Math.round((PATH_MAX - PATH_MIN) / PATH_GRID) + 1;
  const toIdx = v => Math.round((v - PATH_MIN) / PATH_GRID);
  const toW = i => PATH_MIN + i * PATH_GRID;
  const si = toIdx(sx), sj = toIdx(sz), ti = toIdx(tx), tj = toIdx(tz);
  if (si < 0 || sj < 0 || si >= N || sj >= N || ti < 0 || tj < 0 || ti >= N || tj >= N) return null;
  const key = (i, j) => i * N + j;
  const startK = key(si, sj), goalK = key(ti, tj);
  const prev = new Map([[startK, -1]]);
  const q = [[si, sj]];
  let found = false;
  for (let h = 0; h < q.length; h++) {
    const [i, j] = q[h];
    if (key(i, j) === goalK) { found = true; break; }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nk = key(ni, nj);
      if (prev.has(nk)) continue;
      if (nk !== goalK && pathBlocked(nk, toW(ni), toW(nj))) continue;
      prev.set(nk, key(i, j));
      q.push([ni, nj]);
    }
  }
  if (!found) return null;
  const path = [];
  let k = goalK;
  while (k !== -1 && k !== startK) {
    path.push({ x: toW(Math.floor(k / N)), z: toW(k % N) });
    k = prev.get(k);
  }
  path.reverse();
  return path;
}

// Ikki nuqta orasida devor yo'qmi (devor orqali urish mumkin emas)
function hasLine(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(d / 0.25));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (blocked(ax + (bx - ax) * t, az + (bz - az) * t, 0, false)) return false;
  }
  return true;
}

// Askar qotib qolsa, yaqin bo'sh joyga o'tkaziladi
function unstick(n) {
  const p = n.mesh.position;
  for (let i = 0; i < 25; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = 0.8 + Math.random() * 1.5;
    const x = p.x + Math.cos(ang) * r, z = p.z + Math.sin(ang) * r;
    if (!blocked(x, z, 0, false)) {
      p.x = x;
      p.z = z;
      n.path = [];
      n.pathT = 0;
      return;
    }
  }
}

// Askar yo'l bo'yicha yuradi. Nishon ancha o'zgarsa yoki yo'l tugasa, qayta hisoblaydi.
function followPath(n, tx, tz, dt) {
  // Qotib qolish tekshiruvi: 2 soniyada siljimasa, bo'sh joyga o'tkaziladi
  if (!n.stuck) n.stuck = { x: n.mesh.position.x, z: n.mesh.position.z, t: 0 };
  n.stuck.t += dt;
  if (n.stuck.t >= 2) {
    if (Math.hypot(n.mesh.position.x - n.stuck.x, n.mesh.position.z - n.stuck.z) < 0.2) unstick(n);
    n.stuck = { x: n.mesh.position.x, z: n.mesh.position.z, t: 0 };
  }
  n.pathT = (n.pathT || 0) - dt;
  const moved = !n.goal || Math.hypot(n.goal.x - tx, n.goal.z - tz) > 1.5;
  if (moved || n.pathT <= 0 || !n.path || n.path.length === 0) {
    n.path = findPath(n.mesh.position.x, n.mesh.position.z, tx, tz) || [];
    n.goal = { x: tx, z: tz };
    n.pathT = 1;
  }
  if (n.path.length === 0) {
    moveToward(n, tx, tz, dt);      // yo'l topilmasa, to'g'ridan-to'g'ri
    return;
  }
  if (moveToward(n, n.path[0].x, n.path[0].z, dt)) n.path.shift();
}

// ===== Resurslar: daraxt va tosh, kirka va bolta bilan yig'ish =====
const NODE_USES = 5;        // har bir daraxt yoki tosh 5 marta yig'iladi
const NODE_RESPAWN = 120;   // yo'qolgandan keyin 120 soniyada qayta paydo bo'ladi
const NODES = [];
const CHEST = {};            // sandiqdagi resurslar: wood, stone
let treeModel = null;        // tree.glb (ixtiyoriy)
let rockModel = null;        // rock.glb (ixtiyoriy)

// Model balandligini kerakli qiymatga keltirib, joyiga qo'yadi
function placeModel(model, x, z, height) {
  const obj = model.clone();
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const s = height / Math.max(size.y, 0.001);
  obj.scale.setScalar(s);
  obj.position.set(-c.x * s, -box.min.y * s, -c.z * s);
  const g = new THREE.Group();
  g.add(obj);
  g.position.set(x, 0, z);
  return g;
}

function buildNodes() {
  const spots = [
    ['yogoch', -30, -30], ['yogoch', -27, -32], ['yogoch', -33, -27],
    ['yogoch', 26, -28], ['yogoch', 29, -31], ['yogoch', 24, -25],
    ['tosh', 32, -4], ['tosh', 35, -7], ['tosh', -36, 20], ['tosh', -33, 23]
  ];
  for (const [type, x, z] of spots) {
    let mesh;
    const model = type === 'yogoch' ? treeModel : rockModel;
    if (model) {
      mesh = placeModel(model, x, z, type === 'yogoch' ? 2.5 : 1.2);
    } else if (type === 'yogoch') {
      mesh = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.2, 6),
        new THREE.MeshLambertMaterial({ color: 0x6d4c41 }));
      trunk.position.y = 0.6;
      mesh.add(trunk);
      const top = new THREE.Mesh(new THREE.ConeGeometry(1, 2, 6),
        new THREE.MeshLambertMaterial({ color: 0x2e7d32 }));
      top.position.y = 2.2;
      mesh.add(top);
      mesh.position.set(x, 0, z);
    } else {
      mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8), new THREE.MeshLambertMaterial({ color: 0x9e9e9e }));
      mesh.position.set(x, 0.6, z);
    }
    scene.add(mesh);
    NODES.push({ type, x, z, left: NODE_USES, respawn: 0, mesh, claimed: null });
  }
}

function updateNodes(dt) {
  for (const nd of NODES) {
    if (nd.left <= 0) {
      nd.respawn -= dt;
      if (nd.respawn <= 0) {
        nd.left = NODE_USES;
        nd.mesh.visible = true;
      }
    }
  }
}

// Aholi kirka (tosh) yoki bolta (yog'och) bilan yig'adi
function giveTool(npc, type) {
  if (!removeItem(type === 'tosh' ? 'kirka' : 'bolta', 1)) {
    showMsg('Asbob yo\'q.');
    return;
  }
  npc.job = type;
  npc.gather = null;
  setLook(npc.actor, type === 'tosh' ? 'konchi' : 'otinchi', true);
  npcMenu.style.display = 'none';
  showMsg(type === 'tosh' ? 'Aholi konchi bo\'ldi.' : 'Aholi o\'tinchi bo\'ldi (daraxt kesadi).');
}

function gatherUpdate(npc, dt) {
  if (!npc.gather) npc.gather = { phase: 'seek', node: null, t: 0 };
  const g = npc.gather;
  const type = npc.job === 'tosh' ? 'tosh' : 'yogoch';

  if (g.phase === 'seek') {
    // Eng yaqin 3 ta bo'sh resursdan, yo'l bilan yetib boradiganini tanlaydi
    const cands = NODES
      .filter(nd => nd.type === type && nd.left > 0 && (!nd.claimed || nd.claimed === npc))
      .map(nd => ({ nd, d: Math.hypot(nd.x - npc.mesh.position.x, nd.z - npc.mesh.position.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    let best = null;
    for (const c of cands) {
      if (findPath(npc.mesh.position.x, npc.mesh.position.z, c.nd.x, c.nd.z)) { best = c.nd; break; }
    }
    if (!best) {
      tickAnim(npc.actor, dt, 'idle');
      return;
    }
    best.claimed = npc;
    g.node = best;
    g.phase = 'goto';
    g.t = 0;
    return;
  }

  const nd = g.node;
  if (!nd || nd.left <= 0) {
    if (nd) nd.claimed = null;
    g.phase = 'seek';
    return;
  }
  if (g.phase === 'goto') {
    g.t += dt;
    if (g.t > 60) {
      nd.claimed = null;
      g.phase = 'seek';
      return;
    }
    followPath(npc, nd.x, nd.z, dt);
    if (Math.hypot(nd.x - npc.mesh.position.x, nd.z - npc.mesh.position.z) < 1.4) {
      g.phase = 'work';
      g.t = 0;
    }
    return;
  }
  if (g.phase === 'carry') {
    g.t += dt;
    followPath(npc, CHEST_POS.x, CHEST_POS.z, dt);
    if (Math.hypot(CHEST_POS.x - npc.mesh.position.x, CHEST_POS.z - npc.mesh.position.z) < 0.9 || g.t > 90) {
      CHEST[g.carry] = (CHEST[g.carry] || 0) + 1;
      showMsg((g.carry === 'stone' ? 'Tosh' : 'Yog\'och') + ' sandiqqa qo\'yildi.');
      g.phase = 'seek';
      g.t = 0;
    }
    return;
  }
  if (g.phase === 'work') {
    tickAnim(npc.actor, dt, 'dig');
    // Ishlayotganda toshga (yoki daraxtga) qarab turadi
    applyFacing(npc.actor, (nd.x - npc.mesh.position.x) * Math.cos(yaw) - (nd.z - npc.mesh.position.z) * Math.sin(yaw));
    g.t += dt;
    if (g.t >= 3) {
      nd.left -= 1;
      if (nd.left <= 0) {
        nd.mesh.visible = false;
        nd.respawn = NODE_RESPAWN;
      }
      nd.claimed = null;
      g.carry = type === 'tosh' ? 'stone' : 'wood';
      g.phase = 'carry';
      g.t = 0;
    }
  }
}

// Sandiqdan barcha resurslarni inventarga olish
function takeFromChest() {
  let total = 0;
  for (const k of ['wood', 'stone']) {
    const n = CHEST[k] || 0;
    if (n > 0) {
      addItem(k, n);
      total += n;
      CHEST[k] = 0;
    }
  }
  showMsg(total > 0 ? 'Sandiqdan ' + total + ' ta resurs olindi.' : 'Sandiq bo\'sh.');
}

// ===== Tashqaridan yangi aholi =====
const NEWCOMER_INTERVAL = 120;   // har 2 daqiqada (real vaqt sekundida)
const NEWCOMER_COST = 5;         // qabul qilish narxi (ovqat)
const newcomers = [];
let nextNewcomerAt = NEWCOMER_INTERVAL;
let nearNewcomer = null;

function freeBedExists() {
  return HOUSES.some(h => h.bedsUsed < h.beds) || groundBeds.some(g => !g.used);
}

function spawnNewcomer() {
  const ang = Math.random() * Math.PI * 2;
  const x = Math.cos(ang) * 50, z = Math.sin(ang) * 50;
  const actor = makeActor(x, z);
  newcomers.push({ actor, x, z, life: 0 });
}

function removeNewcomer(nc) {
  scene.remove(nc.actor.sprite);
  const i = newcomers.indexOf(nc);
  if (i >= 0) newcomers.splice(i, 1);
}

function updateNewcomers(dt) {
  if (gameTime >= nextNewcomerAt) {
    spawnNewcomer();
    nextNewcomerAt += NEWCOMER_INTERVAL;
    showMsg('Tashqaridan yangi odam keldi.');
  }
  nearNewcomer = null;
  for (const nc of [...newcomers]) {
    nc.life += dt;
    const dx = player.position.x - nc.x, dz = player.position.z - nc.z;
    const d = Math.hypot(dx, dz);
    if (d < 3) {
      // Bo'sh kravat bo'lmasa, odam ketadi
      if (!freeBedExists()) {
        showMsg('Yangi odam joy yo\'qligini bilib, ketib qoldi.');
        removeNewcomer(nc);
        continue;
      }
      nearNewcomer = nc;
      continue;
    }
    if (nc.life > 120) {
      removeNewcomer(nc);
      continue;
    }
    const step = Math.min(1.2 * dt, d);
    nc.x += dx / d * step;
    nc.z += dz / d * step;
    nc.actor.sprite.position.set(nc.x, 0, nc.z);
    tickAnim(nc.actor, dt, 'walk');
  }
}

// Yangi odamni qabul qilish: 5 ovqat, unga kravat beriladi
function acceptNewcomer() {
  const nc = nearNewcomer;
  if (!nc) return;
  if (state.food < NEWCOMER_COST) {
    showMsg('Ovqat yetarli emas (' + NEWCOMER_COST + ' kerak).');
    return;
  }
  if (!freeBedExists()) {
    showMsg('Bo\'sh kravat yo\'q.');
    return;
  }
  state.food -= NEWCOMER_COST;
  removeNewcomer(nc);
  const actor = makeActor(nc.x, nc.z);
  const npc = {
    actor, mesh: actor.sprite,
    home: new THREE.Vector2(nc.x, nc.z),
    target: new THREE.Vector2(nc.x, nc.z),
    wait: 0, hasBed: false, houseRef: null,
    hungry: false, weak: false, weakTime: 0, cool: 0, dead: false,
    nextMeal: Math.random() * DAY, job: null, plots: new Set(), hp: 20
  };
  assignBed(npc);
  pickTarget(npc);
  NPCS.push(npc);
  showMsg('Yangi aholi qabul qilindi (-' + NEWCOMER_COST + ' ovqat).');
}

// ===== Chopar: raqib qirollikka borib, holatini bilib qaytadi =====
function giveScout(npc) {
  npc.job = 'chopar';
  npc.scout = { phase: 'idle' };
  npcMenu.style.display = 'none';
  showMsg('Aholi chopar bo\'ldi. Uni raqibga yuborishingiz mumkin.');
}

function sendScout(npc) {
  npc.scout = { phase: 'go' };
  npcMenu.style.display = 'none';
  showMsg('Chopar raqib qirollikka yo\'lga chiqdi.');
}

// Raqib holati haqida hisobot (qo'shin, zaxira, odamlar)
function rivalReport() {
  const r = rival;
  const boss = r.boss;
  const soldiers = boss ? boss.followers.filter(f => enemies.includes(f) && !f.fleeing).length : 0;
  return 'Raqib: boss ' + (boss ? 'bor' : 'yo\'q (tirilmoqda)') +
    ', askar ' + soldiers + ', ishchi ' + r.workers +
    ', yog\'och ' + Math.floor(r.wood) + ', tosh ' + Math.floor(r.stone) +
    ', kravat ' + r.beds + ', kutayotgan odam ' + r.people + '.';
}

function choparUpdate(npc, dt) {
  const c = npc.scout || (npc.scout = { phase: 'idle' });
  if (c.phase === 'idle') {
    tickAnim(npc.actor, dt, 'idle');
    return;
  }
  const go = c.phase === 'go';
  const tx = go ? RIVAL_POS.x : npc.home.x;
  const tz = go ? RIVAL_POS.z : npc.home.y;
  followPath(npc, tx, tz, dt);
  const d = Math.hypot(tx - npc.mesh.position.x, tz - npc.mesh.position.z);
  if (go && d < 8) {
    showMsg(rivalReport());
    c.phase = 'back';
  } else if (!go && d < 1.5) {
    c.phase = 'idle';
    showMsg('Chopar uyiga qaytdi.');
  }
}

// ===== Qo'lda chopish va yog'och kirka bilan qazib olish =====
const work = { kind: null, nd: null, t: 0 };

function nearNode(type) {
  let best = null, bd = 2.2;
  for (const nd of NODES) {
    if (nd.type !== type || nd.left <= 0) continue;
    const d = Math.hypot(nd.x - player.position.x, nd.z - player.position.z);
    if (d < bd) { bd = d; best = nd; }
  }
  return best;
}

function startWork(kind) {
  const nd = nearNode(kind === 'chop' ? 'yogoch' : 'tosh');
  if (!nd) return;
  if (kind === 'mine' && state.held !== 'ykirka') {
    showMsg('Avval yog\'och kirkani qo\'lingizga oling.');
    return;
  }
  work.kind = kind;
  work.nd = nd;
  work.t = 0;
  showMsg(kind === 'chop' ? 'Chopilmoqda... (3 soniya)' : 'Qazib olinmoqda... (3 soniya)');
}

function updateWork(dt) {
  if (!work.kind) return;
  if (work.nd.left <= 0 || Math.hypot(work.nd.x - player.position.x, work.nd.z - player.position.z) > 2.5) {
    work.kind = null;
    showMsg('To\'xtadi.');
    return;
  }
  work.t += dt;
  if (work.t >= 3) {
    const nd = work.nd;
    nd.left -= 1;
    if (work.kind === 'chop') addItem('wood', 3);
    else addItem('stone', 3);
    if (nd.left <= 0) {
      nd.mesh.visible = false;
      nd.respawn = NODE_RESPAWN;
    }
    work.kind = null;
  }
}

// ===== Raqib qirollik: boss va 3 ta sherigi =====
const RIVAL_POS = { x: 60, z: -60 };     // sizdan uzoqda, shimoli-sharqda
const RIVAL_GROW = 60;                   // raqibga yangi odam har 60 soniyada keladi
const RIVAL_RESPAWN = 120;               // boss 2 daqiqada o'z uyida tiriladi
const BOSS_HP = 60, BOSS_DMG = 6;        // sizning jon 50, zarba 5 dan biroz ko'p va 1 ta ko'proq
const FOLLOW_HP = 30, FOLLOW_DMG = 4;
const rival = { boss: null, respawn: 0 };

function makeRivalUnit(x, z, isBoss) {
  const actor = makeActor(x, z);
  actor.yovuz = true;
  actor.sprite.material.color.set(isBoss ? 0xd1b3ff : 0xc8e6ff);   // raqib tusi
  applyFrame(actor);
  const u = {
    actor, x, z, rival: true, boss: isBoss, fleeing: false, fleeT: 0,
    hp: isBoss ? BOSS_HP : FOLLOW_HP, cd: 0, path: [], pathT: 0, warned: true
  };
  enemies.push(u);
  return u;
}

function spawnRivalGroup() {
  rival.boss = makeRivalUnit(RIVAL_POS.x, RIVAL_POS.z, true);
  rival.boss.followers = [];          // boshida hech qanday askar yo'q
  rival.boss.hadFollowers = false;
  rival.people = 0;                   // hali kasbi yo'q odamlar
  rival.nextAt = gameTime + RIVAL_GROW;
  rival.beds = 1;                     // boshlang'ich kravat
  rival.workers = 0;                  // yig'uvchilar
  rival.wood = 5;                     // boshlang'ich zaxira
  rival.stone = 2;
  rival.thinkT = 0;                   // boss har 20 soniyada qaror qiladi
  showMsg('Raqib qirollikda boss tirildi.');
}

// Boss vaziyatga qarab qaror qiladi: uy qurish, kasb berish yoki askar tayyorlash
function rivalDecide(boss) {
  const r = rival;
  const soldiers = boss.followers.filter(f => enemies.includes(f) && !f.fleeing).length;
  const pop = r.workers + soldiers;
  const threat = dist2(player.position.x, player.position.z, RIVAL_POS.x, RIVAL_POS.z) < 25;
  // 1) Joy kam bo'lsa, avval kravat quradi (yog'och bo'lsa)
  if (r.beds <= pop && r.wood >= 4) { r.wood -= 4; r.beds++; return; }
  // 2) Kutayotgan odam bo'lsa, kasb beradi
  if (r.people > 0 && r.beds > pop) {
    r.people--;
    const canSword = r.wood >= 3 && r.stone >= 2;
    const needSoldier = soldiers < 3 && (threat || r.workers >= 2);
    if (needSoldier && canSword) {
      r.wood -= 3; r.stone -= 2;
      const f = makeRivalUnit(boss.x + 1.5, boss.z + 2, false);
      f.leader = boss;
      boss.followers.push(f);
      boss.hadFollowers = true;
      showMsg('Raqib yangi askar tayyorladi.');
    } else {
      r.workers++;
    }
  }
}

// Ishchilar resurs yig'adi (daraxt tez, tosh sekin)
function rivalEconomy(dt) {
  rival.wood += rival.workers * dt / 20;
  rival.stone += rival.workers * dt / 30;
}

// Yangi odam faqat bo'sh kravat bo'lsa keladi
function rivalGrow() {
  const r = rival;
  if (gameTime < r.nextAt) return;
  r.nextAt += RIVAL_GROW;
  const soldiers = r.boss.followers.filter(f => enemies.includes(f) && !f.fleeing).length;
  if (r.beds > r.workers + soldiers + r.people) r.people++;
}

// Boss o'lsa: sheriklari qochadi, 2 daqiqadan keyin boss qayta tiriladi
function bossKilled(boss) {
  rival.boss = null;
  rival.respawn = RIVAL_RESPAWN;
  for (const f of enemies) if (f.leader === boss) f.fleeing = true;
  showMsg('Raqib bossi yengildi! Sheriklari qochdi.');
}

function fleeAway(u, dt, speed) {
  const dx = u.x - player.position.x, dz = u.z - player.position.z;
  const d = Math.hypot(dx, dz) || 1;
  u.x += dx / d * speed * dt;
  u.z += dz / d * speed * dt;
  u.actor.sprite.position.set(u.x, 0, u.z);
  tickAnim(u.actor, dt, 'run');
}

function updateRival(dt) {
  // Tirilish
  if (!rival.boss) {
    rival.respawn -= dt;
    if (rival.respawn <= 0) spawnRivalGroup();
    return;
  }
  const boss = rival.boss;
  rivalGrow();
  rivalEconomy(dt);
  rival.thinkT += dt;
  if (rival.thinkT >= 10) { rival.thinkT = 0; rivalDecide(boss); }
  const alive = boss.followers.filter(f => enemies.includes(f) && !f.fleeing);

  // Askarlari bo'lgan, lekin hammasi o'lgan boss qochadi
  if (!alive.length && boss.hadFollowers && !boss.fleeing) boss.fleeing = true;
  if (boss.fleeing) {
    boss.fleeT += dt;
    fleeAway(boss, dt, 2.2);
    if (boss.fleeT > 40) {
      rival.boss = null;
      rival.respawn = RIVAL_RESPAWN;
      boss.fleeing = true;     // kelgan joyidan chiqib ketdi: bossKilled chaqirilmaydi
      removeEnemy(boss);
    }
    return;
  }

  // Sheriklar qochayotgan bo'lsa, ular 20 soniyadan keyin yo'qoladi
  for (const f of [...boss.followers]) {
    if (f.fleeing) {
      f.fleeT += dt;
      fleeAway(f, dt, 2.4);
      if (f.fleeT > 20) removeEnemy(f);
    }
  }

  // Hujum: faqat 3 ta sherik tirik bo'lganda
  const ready = alive.length >= 3;
  for (const u of [boss, ...alive]) {
    u.cd = Math.max(0, (u.cd || 0) - dt);
    if (!ready) { tickAnim(u.actor, dt, 'idle'); continue; }
    let target = null, bd = 20;
    if (!state.dead) {
      const d = dist2(player.position.x, player.position.z, u.x, u.z);
      if (d < bd) { bd = d; target = { kind: 'player' }; }
    }
    for (const n of NPCS) {
      if (n.dead) continue;
      const d = dist2(n.mesh.position.x, n.mesh.position.z, u.x, u.z);
      if (d < bd) { bd = d; target = { kind: 'npc', n }; }
    }
    if (!target) { tickAnim(u.actor, dt, 'idle'); continue; }
    const tx = target.kind === 'player' ? player.position.x : target.n.mesh.position.x;
    const tz = target.kind === 'player' ? player.position.z : target.n.mesh.position.z;
    if (bd > 1.2) {
      enemyMove(u, tx, tz, dt, u.boss ? 2.2 : 1.6, 'run');
    } else {
      tickAnim(u.actor, dt, 'fight');
      if (u.cd <= 0) {
        u.cd = 2;
        const dmg = u.boss ? BOSS_DMG : FOLLOW_DMG;
        if (target.kind === 'player') state.hp -= dmg;
        else damageNpc(target.n, dmg);
      }
    }
    u.actor.sprite.position.set(u.x, 0, u.z);
  }
}

// Ustaxona: kichik xona, ichida usta
function buildWorkshop() {
  const g = new THREE.Group();
  const hx = WORKSHOP.x, hz = WORKSHOP.z, h = 3;
  buildWall(g, 'x', hz - h, hx - h, hx + h, [], 4);
  buildWall(g, 'x', hz + h, hx - h, hx + h, [{ kind: 'door', x0: hx - 0.6, x1: hx + 0.6, y0: 0, y1: 2.2 }], 4);
  buildWall(g, 'z', hx - h, hz - h, hz + h, [], 4);
  buildWall(g, 'z', hx + h, hz - h, hz + h, [], 4);
  makeDoor(g, 'x', hz + h, hx, 1.2);

  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * h, 2 * h),
    new THREE.MeshLambertMaterial({ color: 0x9c7a55 })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(hx, 0.02, hz);
  g.add(floorMesh);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(2 * h + 0.4, 0.4, 2 * h + 0.4),
    new THREE.MeshLambertMaterial({ color: 0x6d4c41 })
  );
  roof.position.set(hx, 4.2, hz);
  g.add(roof);

  scene.add(g);
  usta = makeActor(hx, hz);
  usta.sprite.material.color.set(0xffcc80);
}
let nearAction = null;

// Kravat berish: bo'sh kravatli uy topsa, odamga joy beradi
function assignBed(npc) {
  const h = HOUSES.find(h => h.bedsUsed < h.beds);
  if (h) {
    h.bedsUsed++;
    npc.houseRef = h;
    npc.hasBed = true;
    npc.home.set(h.x, h.z + 4);
    return true;
  }
  const gb = groundBeds.find(g => !g.used);   // yerdagi kravat ham aholi joyi
  if (!gb) return false;
  gb.used = true;
  npc.bedRef = gb;
  npc.hasBed = true;
  npc.home.set(gb.x, gb.z + 1.5);
  return true;
}

function releaseBed(npc) {
  if (npc.houseRef) npc.houseRef.bedsUsed = Math.max(0, npc.houseRef.bedsUsed - 1);
  if (npc.bedRef) npc.bedRef.used = false;
}

// Odam ovqat va kravat talab qiladi. Hal bo'lsa, shikoyat yopiladi.
function resolveOne(npc) {
  if (npc.dead) return;
  if (npc.hungry && state.food > 0) {
    state.food--;
    npc.hungry = false;
    showMsg('Aholi ovqat oldi.');
  }
  if (!npc.hasBed && assignBed(npc)) {
    showMsg('Aholiga kravat topildi.');
  }
  if (npc.hungry) showMsg('Ombor bo\'sh: aholi ovqat kutmoqda.');
  else if (!npc.hasBed) showMsg('Bo\'sh kravat yo\'q: aholi kutmoqda.');
}

function raiseComplaint(npc) {
  if (npc.dead) return;
  resolveOne(npc);
}

function resolveComplaints() {
  for (const npc of [...NPCS]) {
    if (npc.weak) resolveOne(npc);
  }
}

// Aholi o'lganda
function kill(npc) {
  npc.dead = true;
  scene.remove(npc.actor.sprite);
  const i = NPCS.indexOf(npc);
  if (i >= 0) NPCS.splice(i, 1);
  releaseBed(npc);
  showMsg('Aholidan biri o\'ldi.');
}

function doAction(kind) {
  if (kind === 'chop' || kind === 'mine') { startWork(kind); return; }
  if (kind === 'till') { startTill(); return; }
  if (kind === 'table') {
    openCraftMenu();
  } else if (kind === 'fixdoor') {
    const d = brokenDoor();
    if (d && removeItem('eshik', 1)) {
      d.broken = false;
      d.hp = DOOR_HP;
      d.pivot.visible = true;
      setDoor(d, false);
      if (!countItem('eshik')) state.held = null;
      saveGame();
    }
  } else if (kind === 'demolish') {
    demolish();
  } else if (kind === 'build') {
    build(state.held);
  } else if (kind === 'reception') {
    const weakOnes = NPCS.filter(n => n.weak);
    if (weakOnes.length === 0) {
      showMsg('Hozir shikoyat yo\'q.');
      return;
    }
    for (const npc of weakOnes) raiseComplaint(npc);
  } else if (kind === 'workshop') {
    openCraftMenu();
  } else if (kind === 'place') {
    placeBed();
  } else if (kind === 'npc') {
    if (nearNpc) openNpcMenu(nearNpc);
  } else if (kind === 'dig') {
    startDig();
  } else if (kind === 'fill') {
    startFill();
  } else if (kind === 'strike') {
    strikeEnemy();
  } else if (kind === 'chest') {
    takeFromChest();
  } else if (kind === 'newcomer') {
    acceptNewcomer();
  }
}
actionBtn.addEventListener('click', () => doAction(nearAction));

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// Test uchun 3 ta odam (aholi). Har biri uy atrofida aylanadi.
function spawnNPCs() {
  for (let i = 0; i < 10; i++) {
    const h = HOUSES[i % HOUSES.length];
    const side = i < HOUSES.length ? -1 : 1;   // bir uyda ikki aholi bo'lsa, ikkalasi ajralib turadi
    const x = h.x + side, z = h.z + 4;
    const actor = makeActor(x, z);
    const npc = {
      actor, mesh: actor.sprite,
      home: new THREE.Vector2(x, z),
      target: new THREE.Vector2(x, z),
      wait: 0,
      hasBed: false,
      houseRef: null,
      hungry: false,
      weak: false,
      weakTime: 0,
      cool: 0,
      dead: false,
      job: null,            // null = kasbsiz, 'dehqon' = ketmonli dehqon
      plots: new Set(),     // dehqonning o'z tomorqa kvadratlari ("x,z")
      hp: 20,               // aholi joni
      nextMeal: Math.random() * DAY
    };
    assignBed(npc);
    pickTarget(npc);
    NPCS.push(npc);
  }
}

// Odam uchun bo'sh nishon tanlaydi: devor yoki yopiq eshik ichida bo'lmasin
function pickTarget(npc) {
  for (let i = 0; i < 15; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = 3 + Math.random() * 8;
    const tx = npc.home.x + Math.cos(ang) * r;
    const tz = npc.home.y + Math.sin(ang) * r;
    if (!blocked(tx, tz, 0)) {
      npc.target.set(tx, tz);
      return;
    }
  }
  npc.target.set(npc.home.x, npc.home.y);
}

function updateNPC(npc, dt) {
  if (npc.dead) return;

  // Ovqat vaqti: har kunda bir marta
  npc.nextMeal -= dt;
  if (npc.nextMeal <= 0) {
    npc.nextMeal += DAY;
    if (state.food > 0) state.food--;
    else npc.hungry = true;
  }

  // Holsizlik: ovqat yo'q yoki kravat yo'q
  npc.weak = npc.hungry || !npc.hasBed;
  npc.cool = Math.max(0, npc.cool - dt);
  if (npc.weak) npc.weakTime += dt;
  else npc.weakTime = 0;
  if (npc.weakTime >= COMPLAINT_LIMIT) {
    kill(npc);
    return;
  }
  npc.actor.sprite.material.color.set(npc.weak ? 0xff9e9e : 0xffffff);

  // Holsiz odam qahramonga yaqin bo'lsa, o'zi shikoyat qiladi
  const pd = Math.hypot(npc.mesh.position.x - player.position.x, npc.mesh.position.z - player.position.z);
  if (npc.weak && npc.cool <= 0 && pd < 3) {
    npc.cool = 15;
    raiseComplaint(npc);
  }

  // Xavf paytida askarlardan boshqa hamma uyiga berkinadi
  // Uzoqda, o'z joyida turgan raqib xavf hisoblanmaydi
  if (npc.job !== 'askar' && enemies.some(e => !e.rival || dist2(e.x, e.z, npc.mesh.position.x, npc.mesh.position.z) < 20)) {
    shelter(npc, dt);
    return;
  }

  // Harakat
  if (npc.job === 'chopar') {
    choparUpdate(npc, dt);
    return;
  }
  if (npc.job === 'tosh' || npc.job === 'yogoch') {
    gatherUpdate(npc, dt);
    return;
  }
  if (npc.job === 'askar') return;   // harakat va animatsiya jang tizimida
  if (npc.job === 'qorovul') {
    tickAnim(npc.actor, dt, 'idle');
    return;
  }
  if (npc.job === 'dehqon') {
    farmerUpdate(npc, dt);
    return;
  }
  const speed = npc.weak ? 0.8 : 1.5;
  if (npc.wait > 0) {
    npc.wait -= dt;
    tickAnim(npc.actor, dt, 'idle');
    return;
  }

  const p = npc.mesh.position;
  const dx = npc.target.x - p.x, dz = npc.target.y - p.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.2) {
    npc.wait = 1 + Math.random() * 2;
    pickTarget(npc);
    tickAnim(npc.actor, dt, 'idle');
    return;
  }

  // Tiqilib qolmasligi uchun: 2 soniyada deyarli siljimasa, yangi nishon
  if (!npc.anchor) npc.anchor = { x: p.x, z: p.z, t: 0 };
  npc.anchor.t += dt;
  if (npc.anchor.t >= 2) {
    if (Math.hypot(p.x - npc.anchor.x, p.z - npc.anchor.z) < 0.3) pickTarget(npc);
    npc.anchor = { x: p.x, z: p.z, t: 0 };
  }

  const oldX = p.x, oldZ = p.z;
  const step = Math.min(speed * dt, dist);
  const sx = p.x + dx / dist * step;
  const sz = p.z + dz / dist * step;
  if (!blocked(sx, p.z)) p.x = sx;
  if (!blocked(p.x, sz)) p.z = sz;

  const moved = p.x !== oldX || p.z !== oldZ;
  if (!moved) pickTarget(npc); // devorga urilib qoldi
  if (moved) applyFacing(npc.actor, dx * Math.cos(yaw) - dz * Math.sin(yaw));
  tickAnim(npc.actor, dt, moved ? 'walk' : 'idle');
}

// Eshik va derazalarni silliq ochish/yopish
function animateHinges(list, dt) {
  const rate = 3; // radian/sekund
  for (const it of list) {
    const diff = it.target - it.angle;
    const step = rate * dt;
    if (Math.abs(diff) <= step) it.angle = it.target;
    else it.angle += Math.sign(diff) * step;
    it.pivot.rotation.y = it.angle;
  }
}

const SPEED = 6;
let eHeld = false;
let fHeld = false;

function update(dt) {
  // Kamera yo'nalishi (oldinga va o'ngga), faqat gorizontal
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

  let jx = joyVec.x, jy = joyVec.y;
  if (keys['w'] || keys['arrowup']) jy += 1;
  if (keys['s'] || keys['arrowdown']) jy -= 1;
  if (keys['a'] || keys['arrowleft']) jx -= 1;
  if (keys['d'] || keys['arrowright']) jx += 1;

  const move = new THREE.Vector3()
    .addScaledVector(forward, jy)
    .addScaledVector(right, jx);

  let playerState = 'idle';
  if (!state.dead && move.lengthSq() > 0.0001) {
    const strength = Math.min(move.length(), 1);
    if (move.length() > 1) move.normalize();
    const step = SPEED * dt;

    // X va Z ni alohida tekshiramiz: devor bo'ylab sirpanib yurish mumkin
    const px = player.position.x, pz = player.position.z;
    const nx = px + move.x * step;
    const nz = pz + move.z * step;
    if (canMove(px, pz, nx, pz)) player.position.x = nx;
    if (canMove(player.position.x, pz, player.position.x, nz)) player.position.z = nz;

    applyFacing(playerActor, move.dot(right));
    playerState = strength > 0.8 ? 'run' : 'walk';
  }
  updatePlayerHeight();
  tickAnim(playerActor, dt, playerState);
  const p = player.position;
  const onGrass = playerState !== 'idle' && playerFloor === 0 && p.y === 0 &&
    !(Math.abs(p.x) < PH.half && Math.abs(p.z) < PH.half) && Math.abs(p.z - RIVER.z) > 2 &&
    !HOUSES.some(h => Math.abs(p.x - h.x) < 3 && Math.abs(p.z - h.z) < 3) &&
    !(Math.abs(p.x - WORKSHOP.x) < 3 && Math.abs(p.z - WORKSHOP.z) < 3);
  grassVolume.gain.value = onGrass ? 0.35 : 0;   // ovoz balandligi

  // Qabulchi (qotib turadi, faqat animatsiya)
  if (receptionist) tickAnim(receptionist, dt, 'idle');
  if (usta) tickAnim(usta, dt, 'idle');

  // Yasash jarayoni: vaqt tugagach, tayyor narsa omborga tushadi
  for (const c of [...state.crafts]) {
    c.left -= dt;
    if (c.left <= 0) {
      state.crafts.splice(state.crafts.indexOf(c), 1);
      if (addItem(c.key, 1)) showMsg(RECIPES[c.key].name + ' tayyor!');
      else showMsg('Inventar to\'la!');
    }
  }

  // Aholi (nusxa olamiz, chunki ro'yxat o'zgarishi mumkin)
  for (const npc of [...NPCS]) updateNPC(npc, dt);

  // Eshik va deraza animatsiyasi
  animateHinges(DOORS, dt);
  animateHinges(WINDOWS, dt);

  // Yaqin eshik/deraza va tugma
  nearest = findNearest();
  if (nearest) {
    const label = nearest.kind === 'door'
      ? (nearest.open ? 'Eshikni yopish' : 'Eshikni ochish')
      : (nearest.open ? 'Derazani yopish' : 'Derazani ochish');
    interactBtn.textContent = label;
    interactBtn.style.display = 'block';
  } else {
    interactBtn.style.display = 'none';
  }

  // Qabulchi yoki ombor yaqinida: pastki o'rta tugma
  let kind = null, bestD = 3;
  if (receptionist) {
    const dr = Math.hypot(player.position.x - receptionist.sprite.position.x,
                          player.position.z - receptionist.sprite.position.z);
    if (dr < bestD) { bestD = dr; kind = 'reception'; }
  }
  if (usta) {
    const du = Math.hypot(player.position.x - usta.sprite.position.x, player.position.z - usta.sprite.position.z);
    if (du < bestD) { bestD = du; kind = 'workshop'; }
  }
  let npcCand = null, npcD = 2.5;
  for (const n of NPCS) {
    const d = Math.hypot(player.position.x - n.mesh.position.x, player.position.z - n.mesh.position.z);
    if (d < npcD) { npcD = d; npcCand = n; }
  }
  nearNpc = npcCand;
  if (npcCand && (!kind || npcD < bestD)) { kind = 'npc'; bestD = npcD; }

  if (state.held === 'kravat' && playerFloor === 0) kind = 'place';
  if (!kind && playerFloor === 0 && tillable(Math.round(player.position.x), Math.round(player.position.z))) kind = 'till';
  if (!kind && playerFloor === 0 && canDigAt(Math.round(player.position.x), Math.round(player.position.z))) kind = 'dig';
  if (!kind && playerFloor === 0 && fillable(Math.round(player.position.x), Math.round(player.position.z))) kind = 'fill';
  if (!kind && Math.hypot(player.position.x - CHEST_POS.x, player.position.z - CHEST_POS.z) < 2.5 && playerFloor === 0) kind = 'chest';
  if (nearNewcomer) kind = 'newcomer';
  if (!state.dead && enemies.some(e => dist2(player.position.x, player.position.z, e.x, e.z) < 2.5)) kind = 'strike';
  if (updateGhost() && kind !== 'strike') kind = 'build';
  if (state.held === 'kirka' && countItem('kirka') > 0 && playerFloor === 0 && nearBuilt() && kind !== 'strike') kind = 'demolish';
  if (state.held === 'eshik' && countItem('eshik') > 0 && brokenDoor() && kind !== 'strike') kind = 'fixdoor';
  if (!state.held && playerFloor === 0 && nearTable() && kind !== 'strike') kind = 'table';
  if (!kind && playerFloor === 0 && nearNode('yogoch')) kind = 'chop';
  if (!kind && playerFloor === 0 && nearNode('tosh')) kind = 'mine';
  nearAction = kind;
  if (kind) {
    actionBtn.textContent = kind === 'table' ? 'Craft' : kind === 'fixdoor' ? 'Eshik o\'rnatish' : kind === 'demolish' ? 'Buzish' : kind === 'build' ? 'Qurish' : kind === 'reception' ? 'Shikoyatlarni eshitish'
      : kind === 'place' ? 'Qo\'yish' : kind === 'npc' ? 'Aholi bilan' : kind === 'dig' ? 'Ariq tortish' : kind === 'fill' ? 'Ko\'mish' : kind === 'till' ? 'Yer chopish' : kind === 'chop' ? 'Chopish' : kind === 'mine' ? 'Qazib olish' : kind === 'strike' ? 'Urish' : kind === 'chest' ? 'Sandiqdan olish' : kind === 'newcomer' ? 'Qabul qilish (5 ovqat)' : 'Craft';
    actionBtn.style.display = 'block';
  } else {
    actionBtn.style.display = 'none';
  }

  // Klaviatura: E eshik/deraza uchun, F qabulchi/ombor uchun (kompyuter)
  if (keys['e'] && !eHeld) toggle(nearest);
  eHeld = !!keys['e'];
  if (keys['f'] && !fHeld) doAction(nearAction);
  fHeld = !!keys['f'];

  // Kravatlar: band bo'lsa oddiy, bo'sh bo'lsa ko'kish
  for (const h of HOUSES) {
    h.bedObjs.forEach((b, i) => {
      if (!b.top) return; // GLB kravatlarda alohida material yo'q
      const c = i < h.bedsUsed ? 0xffffff : 0x9ecfff;
      b.top.color.set(c);
      b.side.color.set(c);
    });
  }

  fallPlayer(dt);
  unstickPlayer();
  updateHeld();
  updateShelter();
  updateDig(dt);
  updateWork(dt);
  updateBedGhost();
  updateRival(dt);
  updateFields(dt);
  updateEnemies(dt);
  updateCombat(dt);
  updateNodes(dt);
  updateNewcomers(dt);

  // Uzoqlashsangiz, menyular yopiladi
  if (npcMenu.style.display === 'block' && menuNpc) {
    const d = Math.hypot(player.position.x - menuNpc.mesh.position.x, player.position.z - menuNpc.mesh.position.z);
    if (d > 3) npcMenu.style.display = 'none';
  }
  if (craftMenu.style.display === 'block' && usta) {
    const d = Math.hypot(player.position.x - usta.sprite.position.x, player.position.z - usta.sprite.position.z);
    if (d > 3 && !nearTable()) craftMenu.style.display = 'none';
  }

  // Jon chizig'i
  hpFill.style.width = Math.max(0, Math.min(100, state.hp / PLAYER_HP * 100)) + '%';
  hpText.textContent = 'Jon: ' + Math.max(0, Math.ceil(state.hp)) + ' / ' + PLAYER_HP;

  // Holat paneli va xabar vaqti
  const hudHtml = '<span class="stat food">Ovqat: ' + state.food + '</span><span class="stat wood">Yog\'och: ' + countItem('wood') +
    '</span><span class="stat stone">Tosh: ' + countItem('stone') + '</span><span class="stat people">Aholi: ' + NPCS.length +
    '</span><span class="stat floor">Qavat: ' + playerFloor + ' (' + player.position.x.toFixed(1) + ', ' + player.position.z.toFixed(1) + ')</span>';
  if (hud.dataset.html !== hudHtml) { hud.dataset.html = hudHtml; hud.innerHTML = hudHtml; }
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toast.style.display = 'none';
  }

  if (mode === 'third') {
    player.visible = true;
    const target = new THREE.Vector3(player.position.x, player.position.y + 1.1, player.position.z);
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * CAM_DIST,
      target.y + Math.sin(pitch) * CAM_DIST,
      target.z + Math.cos(yaw) * Math.cos(pitch) * CAM_DIST
    );
    camera.lookAt(target);
  } else {
    // Ko'z bilan: kamera qahramon boshida, qahramonning o'zi ko'rinmaydi
    player.visible = false;
    const eye = new THREE.Vector3(player.position.x, player.position.y + 1.6, player.position.z);
    camera.position.copy(eye);
    const look = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    );
    camera.lookAt(eye.clone().add(look));
  }
}

let last = performance.now();
// FPS ko'rsatkichi (chap tepa burchak)
const fpsBox = document.createElement('div');
fpsBox.style.cssText = 'position:fixed;top:0;left:2px;z-index:20;color:#fff;background:rgba(0,0,0,0.5);' +
  'font:bold 11px monospace;padding:1px 5px;border-radius:4px;pointer-events:none;';
document.body.appendChild(fpsBox);
let fpsFrames = 0, fpsStart = 0;

function animate(now) {
  fpsFrames++;
  if (now - fpsStart >= 500) {
    fpsBox.textContent = 'FPS: ' + Math.round(fpsFrames * 1000 / (now - fpsStart));
    fpsFrames = 0;
    fpsStart = now;
  }
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  update(dt);
  renderer.render(scene, camera);
}

// O't: bitta InstancedMesh, telefonga yengil
function addGrass(count = 900) {
  const v = [], n = [];
  for (const [dx, dz, h] of [[0, 0, 0.35], [0.12, 0.05, 0.25], [-0.1, 0.08, 0.28]]) {
    v.push(dx - 0.04, 0, dz, dx + 0.04, 0, dz, dx * 1.5, h, dz);
    n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  const mat = new THREE.MeshLambertMaterial({ color: 0x4e8f35, side: THREE.DoubleSide });
  const chunks = Array.from({ length: 9 }, () => []);   // maydon 3x3 bo'lakka bo'linadi
  const o = new THREE.Object3D();
  const near = (x, z, cx, cz, r) => Math.abs(x - cx) < r && Math.abs(z - cz) < r;
  let i = 0;
  while (i < count) {
    const x = Math.random() * 90 - 45, z = Math.random() * 90 - 45;
    if (near(x, z, 0, 0, PH.half + 1) || near(x, z, WORKSHOP.x, WORKSHOP.z, 4) ||
        HOUSES.some(h => near(x, z, h.x, h.z, 4)) || Math.abs(z - RIVER.z) < 3) continue;
    o.position.set(x, 0, z);
    o.rotation.y = Math.random() * Math.PI;
    o.scale.setScalar(0.7 + Math.random() * 0.6);
    o.updateMatrix();
    chunks[Math.floor((x + 45) / 30) * 3 + Math.floor((z + 45) / 30)].push(o.matrix.clone());
    i++;
  }
  // Har bo'lakning o'z chegarasi bor: kamera qaramayotgani chizilmaydi
  chunks.forEach((list, k) => {
    const g = geo.clone();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(Math.floor(k / 3) * 30 - 30, 0, (k % 3) * 30 - 30), 23);
    const grass = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((m, j) => grass.setMatrixAt(j, m));
    scene.add(grass);
  });
}

// Ishga tushirish: avval rasmlar yuklanadi, keyin dunyo quriladi
let benchModel = null;

async function init() {
  const textures = await Promise.all([
    loadTex('brick.jpg'),
    loadTex('door.png'),
    loadTex('window.png'),
    ...FRAME_NAMES.map(n => loadTex(n + '.png'))
  ]);
  if (!ZERO_START) { addItem('wood', 20); addItem('stone', 10); }
  brickTex = textures[0];
  doorTex = textures[1];
  windowTex = textures[2];
  FRAME_NAMES.forEach((n, i) => {
    frameTex[n] = textures[3 + i];
    if (frameTex[n]) {
      const f = frameTex[n].clone();
      f.repeat.x = -1;
      f.offset.x = 1;
      f.needsUpdate = true;
      flipTex[n] = f;
    }
  });

  // Qahramon kadrlari yuklangach, qayta qo'llaymiz
  applyFrame(playerActor);

  const FARM_ALL = FRAME_NAMES.concat(DIG_NAMES);
  const farmLoaded = await Promise.all(FARM_ALL.map(n => loadTex('dehqon_' + n + '.png')));
  FARM_ALL.forEach((n, i) => {
    farmTex[n] = farmLoaded[i];
    if (farmLoaded[i]) {
      const f = farmLoaded[i].clone();
      f.repeat.x = -1;
      f.offset.x = 1;
      f.needsUpdate = true;
      farmFlip[n] = f;
    }
  });

  const KON_ALL = FRAME_NAMES.concat(DIG_NAMES);
  const konLoaded = await Promise.all(KON_ALL.map(n => loadTex('konchi_' + n + '.png')));
  KON_ALL.forEach((n, i) => {
    konTex[n] = konLoaded[i];
    if (konLoaded[i]) {
      const f = konLoaded[i].clone();
      f.repeat.x = -1;
      f.offset.x = 1;
      f.needsUpdate = true;
      konFlip[n] = f;
    }
  });

  const otinLoaded = await Promise.all(FARM_ALL.map(n => loadTex('otinchi_' + n + '.png')));
  FARM_ALL.forEach((n, i) => {
    otinTex[n] = otinLoaded[i];
    if (otinLoaded[i]) {
      const f = otinLoaded[i].clone();
      f.repeat.x = -1;
      f.offset.x = 1;
      f.needsUpdate = true;
      otinFlip[n] = f;
    }
  });

  const soldLoaded = await Promise.all(FRAME_NAMES.map(n => loadTex('askar_' + n + '.png')));
  FRAME_NAMES.forEach((n, i) => {
    soldTex[n] = soldLoaded[i];
    if (soldLoaded[i]) {
      const f = soldLoaded[i].clone();
      f.repeat.x = -1;
      f.offset.x = 1;
      f.needsUpdate = true;
      soldFlip[n] = f;
    }
  });

  const yovLoaded = await Promise.all(FRAME_NAMES.map(n => loadTex('yovuz_' + n + '.png')));
  FRAME_NAMES.forEach((n, i) => {
    yovTex[n] = yovLoaded[i];
    if (yovLoaded[i]) {
      const f = yovLoaded[i].clone();
      f.repeat.x = -1;
      f.offset.x = 1;
      f.needsUpdate = true;
      yovFlip[n] = f;
    }
  });

  const guardNames = ['idle', 'walk', 'look', 'alarm'];
  const guardLoaded = await Promise.all(guardNames.map(n => loadTex('qorovul_' + n + '.png')));
  guardNames.forEach((n, i) => { guardTex[n] = guardLoaded[i]; });
  for (let i = 1; i <= 4; i++) {
    const t = await loadTex('qorovul_run' + i + '.png');
    if (!t) continue;
    guardTex['run' + i] = t;
    const f = t.clone();
    f.repeat.x = -1;
    f.offset.x = 1;
    f.needsUpdate = true;
    guardFlip['run' + i] = f;
  }

  const askFight = await Promise.all(FIGHT_NAMES.map(n => loadTex('askar_' + n + '.png')));
  const yovFight = await Promise.all(FIGHT_NAMES.map(n => loadTex('yovuz_' + n + '.png')));
  FIGHT_NAMES.forEach((n, i) => {
    soldTex[n] = askFight[i];
    yovTex[n] = yovFight[i];
    if (askFight[i]) {
      const f = askFight[i].clone(); f.repeat.x = -1; f.offset.x = 1; f.needsUpdate = true; soldFlip[n] = f;
    }
    if (yovFight[i]) {
      const f = yovFight[i].clone(); f.repeat.x = -1; f.offset.x = 1; f.needsUpdate = true; yovFlip[n] = f;
    }
  });

  bedModel = await loadBedModel();
  wallModel = await loadNamedModel('wall.glb');

  if (!ZERO_START) {
    makeHouse(10, -10);
    makeHouse(-15, 12);
    makeHouse(-6, -16);
    makeHouse(20, 6);
    makeHouse(-24, -4);
    buildPlayerHouse();
  }
  buildWorkshop();
  buildRiver();
  addGrass();
  treeModel = await loadNamedModel('tree_default.glb');
  rockModel = await loadNamedModel('stone_largeA.glb');
  // Stol rangi 'Textures' papkasidan emas, asosiy papkadagi colormap.png dan olinadi
  const benchFiles = new THREE.LoadingManager();
  benchFiles.setURLModifier(u => u.replace('Textures/colormap.png', 'colormap.png'));
  benchModel = await loadNamedModel('workbench.glb', benchFiles);
  buildNodes();

  // Qabulchi (sariq tusli) va ombor sandig'i
  if (!ZERO_START) {
    receptionist = makeActor(-2, -1.5);   // qabulchi (pastki qavat, g'arb xona)
    receptionist.sprite.material.color.set(0xffe082);
  }
  if (ZERO_START) { CHEST_POS.x = 6; CHEST_POS.z = 6; }   // sandiq ochiq joyda, ustaxona yonida
  const chestMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.8, 0.8),
    new THREE.MeshLambertMaterial({ color: 0x8d6e63 })
  );
  chestMesh.position.set(CHEST_POS.x, 0.4, CHEST_POS.z);
  scene.add(chestMesh);

  if (!ZERO_START) spawnNPCs();
  // Yuklashda xato bo'lsa ham o'yin ochiladi va eski saqlov ustiga yozilmaydi
  try { loadGame(); } catch (e) { canSave = false; showMsg('Saqlovni yuklashda xato: ' + e.message); }
  if (!treeModel) setTimeout(() => showMsg('DIQQAT: tree_default.glb yuklanmadi (daraxt oddiy shakl bo\'lib qoladi).'), 3500);
  else if (!rockModel) setTimeout(() => showMsg('DIQQAT: stone_largeA.glb yuklanmadi (tosh oddiy shakl bo\'lib qoladi).'), 3500);
  requestAnimationFrame(animate);
}
// ===== Tugmalar joylashuvi va Sozlama menyusi =====
const LAYOUT_KEY = 'qirolik-layout-2';
let layout = {};
try { layout = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}'); } catch (e) { layout = {}; }
let editMode = false;
const movables = [];

function saveLayout() {
  for (const m of movables) {
    const r = m.el.getBoundingClientRect();
    layout[m.key] = { x: r.left, y: r.top };
  }
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch (e) {}
}

function applyPos(el, p) {
  el.style.left = p.x + 'px';
  el.style.top = p.y + 'px';
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.transform = 'none';
}

function setEditVisual(on) {
  for (const m of movables) m.el.style.outline = on ? '2px dashed #ffeb3b' : '';
}

// Tugma tahrirlash rejimida sudralib joyini o'zgartiriladi
function registerMovable(el, key) {
  movables.push({ el, key });
  if (layout[key]) applyPos(el, layout[key]);
  let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
  el.addEventListener('pointerdown', e => {
    if (!editMode) return;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    ox = r.left; oy = r.top; sx = e.clientX; sy = e.clientY;
    applyPos(el, { x: ox, y: oy });
    dragging = true;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    if (!dragging) return;
    el.style.left = (ox + e.clientX - sx) + 'px';
    el.style.top = (oy + e.clientY - sy) + 'px';
  });
  const stop = () => { if (dragging) { dragging = false; saveLayout(); } };
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointercancel', stop);
}

// Tahrirlash rejimida tugma bosilganda uning amali ishlamasin
document.addEventListener('click', e => {
  if (!editMode) return;
  if (movables.some(m => m.el.contains(e.target))) e.stopPropagation();
}, true);

// Tahrirlash rejimi paneli
const editBar = document.createElement('div');
editBar.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.8);' +
  'color:#fff;padding:8px 12px;border-radius:10px;display:none;font-size:14px;';
editBar.textContent = 'Tugmalarni suring. Tayyor bo\'lganda bosing: ';
const doneBtn = document.createElement('button');
doneBtn.textContent = 'Tayyor';
doneBtn.addEventListener('click', () => {
  editMode = false;
  saveLayout();
  setEditVisual(false);
  editBar.style.display = 'none';
  showMsg('Tugmalar joylashuvi saqlandi.');
});
editBar.appendChild(doneBtn);
document.body.appendChild(editBar);

// Sozlama menyusi
const settingsPanel = document.createElement('div');
settingsPanel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(0,0,0,0.9);' +
  'color:#fff;padding:16px;border-radius:12px;display:none;min-width:260px;font-size:16px;';
document.body.appendChild(settingsPanel);

function openSettings() {
  settingsPanel.innerHTML = '';
  const title = document.createElement('div');
  title.textContent = 'Sozlama';
  title.style.cssText = 'font-weight:bold;margin-bottom:10px;';
  settingsPanel.appendChild(title);

  const fovLabel = document.createElement('div');
  fovLabel.textContent = 'Ko\'rish burchagi (FOV): ' + fovValue;
  const fovSlider = document.createElement('input');
  fovSlider.type = 'range';
  fovSlider.min = 40;
  fovSlider.max = 100;
  fovSlider.value = fovValue;
  fovSlider.style.cssText = 'width:100%;margin:8px 0;';
  fovSlider.addEventListener('input', () => {
    fovValue = Number(fovSlider.value);
    camera.fov = fovValue;
    camera.updateProjectionMatrix();
    fovLabel.textContent = 'Ko\'rish burchagi (FOV): ' + fovValue;
  });
  settingsPanel.appendChild(fovLabel);
  settingsPanel.appendChild(fovSlider);

  const editBtn = document.createElement('button');
  editBtn.textContent = 'Tugmalarni o\'zgartirish';
  editBtn.style.cssText = 'display:block;width:100%;margin:10px 0;padding:10px;font-size:15px;';
  editBtn.addEventListener('click', () => {
    settingsPanel.style.display = 'none';
    editMode = true;
    setEditVisual(true);
    editBar.style.display = 'block';
  });
  settingsPanel.appendChild(editBtn);

  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'Yopish';
  closeBtn.style.cssText = 'display:block;width:100%;padding:10px;font-size:15px;';
  closeBtn.addEventListener('click', () => { settingsPanel.style.display = 'none'; });
  settingsPanel.appendChild(closeBtn);

  const newBtn = document.createElement('button');
  newBtn.textContent = 'Yangi o\'yin';
  newBtn.style.cssText = 'display:block;width:100%;margin-top:10px;padding:10px;font-size:15px;';
  newBtn.addEventListener('click', () => {
    if (!confirm('Saqlangan o\'yin o\'chirilsinmi?')) return;
    canSave = false;
    localStorage.removeItem(SAVE_KEY);
    location.reload();
  });
  settingsPanel.appendChild(newBtn);

  settingsPanel.style.display = 'block';
}

// Barcha tugmalarni sudralishga tayyorlaymiz
registerMovable(document.getElementById('settingsBtn'), 'settings');
registerMovable(modeBtn, 'mode');
registerMovable(invBtn, 'inv');
registerMovable(interactBtn, 'interact');
registerMovable(actionBtn, 'action');
registerMovable(hotbar, 'hotbar');

// Menyular ekranga sig'masa, tepaga-pastga aylanadi
for (const el of [craftMenu, npcMenu, settingsPanel, invPanel]) {
  el.style.maxHeight = '85vh';
  el.style.overflowY = 'auto';
  el.style.webkitOverflowScrolling = 'touch';
}

// ===== Qurilish: devor, darvoza, minora =====
const BUILT = [];
const COST = { devor: 2, darvoza: 3, minora: 8, tom: 1, zina: 1, stol: 1 };

// Qahramon oldidagi qurish joyi
function spot(kind) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const px = player.position.x + fx * 2, pz = player.position.z + fz * 2;
  const axis = Math.abs(fx) > Math.abs(fz) ? 'z' : 'x';
  const snap = v => Math.round(v * 2) / 2;   // 0.5 kvadrat aniqligida erkin joylashuv
  if (kind === 'zina') {
    const dir = axis === 'z' ? (fx > 0 ? 'x+' : 'x-') : (fz > 0 ? 'z+' : 'z-');   // yuzingiz tomonga ko'tariladi
    return { x: snap(px), z: snap(pz), axis: dir };
  }
  if (kind === 'tom' || kind === 'stol') return { x: snap(px), z: snap(pz), axis: 'x' };
  return { x: snap(px), z: snap(pz), axis };
}

function build(kind) {
  if (!COST[kind] || countItem(kind) < 1) return;
  if (playerFloor !== 0) return showMsg('Faqat yerda qurish mumkin.');
  const { x, z, axis } = spot(kind);
  if (BUILT.some(b => b.x === x && b.z === z) || (kind !== 'minora' && blocked(x, z, 0))) return showMsg('Bu yer band.');
  if ((kind === 'tom' || kind === 'zina') && Math.abs(x) < PH.half + 1 && Math.abs(z) < PH.half + 1) return showMsg('Uyingiz ustiga qurib bo\'lmaydi.');
  if (kind !== 'tom' && Math.hypot(player.position.x - x, player.position.z - z) < (kind === 'minora' ? 1.8 : kind === 'zina' ? 1.2 : 0.8)) return showMsg('Biroz orqaga turing.');
  removeItem(kind, 1);
  makeBuilding(kind, x, z, axis);
  if (countItem(kind) === 0) state.held = null;
  saveGame();
}

// Havoda suzib turadigan shaffof nusxa
let ghost = null, ghostKey = '';
// Kravatning shaffof nusxasi: qo'yish mumkin bo'lgan joyda
let bedGhost = null;
function updateBedGhost() {
  const show = state.held === 'kravat' && countItem('kravat') > 0 && playerFloor === 0 && !state.dead;
  if (!show) {
    if (bedGhost) bedGhost.visible = false;
    return;
  }
  if (!bedGhost) {
    bedGhost = new THREE.Group();
    makeBed(bedGhost, 0, 0);
    bedGhost.traverse(o => {
      if (!o.material) return;
      o.material = o.material.clone();
      o.material.transparent = true;
      o.material.opacity = 0.45;
      o.material.depthWrite = false;
    });
    scene.add(bedGhost);
  }
  bedGhost.visible = true;
  bedGhost.position.set(player.position.x, 0, player.position.z);
}

function updateGhost() {
  const kind = COST[state.held] && countItem(state.held) > 0 && playerFloor === 0 && !state.dead ? state.held : null;
  holdBar.style.display = kind ? 'block' : 'none';
  const at = kind && spot(kind);
  const key = kind ? kind + at.axis : '';
  if (key !== ghostKey) {
    if (ghost) scene.remove(ghost);
    ghost = null;
    ghostKey = key;
    if (kind) {
      const start = OBSTACLES.length;
      makeBuilding(kind, 0, 0, at.axis);
      ghost = BUILT.pop().group;       // faqat ko'rinish: to'qnashuvsiz
      OBSTACLES.length = start;
      ghost.traverse(o => {
        if (!o.material) return;
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0.45;
        o.material.depthWrite = false;
      });
    }
  }
  if (ghost) ghost.position.set(at.x, 0.35 + Math.sin(performance.now() / 300) * 0.12, at.z);
  return !!ghost;
}

function makeBuilding(kind, cx, cz, axis) {
  pathCacheSize = -1;
  const group = new THREE.Group(), start = OBSTACLES.length;
  if (kind === 'stol' && benchModel) {
    group.add(placeModel(benchModel, cx, cz, 1));   // oxirgi son: stol balandligi
    OBSTACLES.push({ minX: cx - 0.6, maxX: cx + 0.6, minZ: cz - 0.4, maxZ: cz + 0.4, floor: 0 });
  } else if (kind === 'stol') {
    const mat = new THREE.MeshLambertMaterial({ color: 0xa9743f });
    const part = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(cx + x, y, cz + z);
      group.add(m);
    };
    part(1.2, 0.15, 0.8, 0, 0.8, 0);
    for (const x of [-0.5, 0.5]) for (const z of [-0.3, 0.3]) part(0.12, 0.75, 0.12, x, 0.375, z);
    part(0.35, 0.12, 0.2, 0.2, 0.93, 0);   // ustidagi asbob
    OBSTACLES.push({ minX: cx - 0.6, maxX: cx + 0.6, minZ: cz - 0.4, maxZ: cz + 0.4, floor: 0 });
  } else if (kind === 'tom' || kind === 'zina') {
    const mat = new THREE.MeshLambertMaterial({ color: kind === 'tom' ? 0x8b3a2b : 0xb08a5a });
    if (kind === 'tom') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 2.3), mat);
      m.position.set(cx, ROOF_Y - 0.06, cz);   // usti devor va zinadan 4 sm baland: miltillamaydi
      group.add(m);
    } else {
      const sign = axis[1] === '+' ? 1 : -1;
      for (let i = 0; i < 8; i++) {
        const h = ROOF_Y * (i + 1) / 8, off = sign * (-0.875 + i * 0.25);
        const m = new THREE.Mesh(new THREE.BoxGeometry(axis[0] === 'x' ? 0.25 : 1.8, h, axis[0] === 'x' ? 1.8 : 0.25), mat);
        m.position.set(cx + (axis[0] === 'x' ? off : 0), h / 2, cz + (axis[0] === 'x' ? 0 : off));
        group.add(m);
      }
    }
  } else if (kind === 'minora') {
    const mat = new THREE.MeshLambertMaterial({ color: 0x9e9e9e });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.15, 6, 10), mat);
    body.position.set(cx, 3, cz);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.8, 10), new THREE.MeshLambertMaterial({ color: 0x8b3a2b }));
    roof.position.set(cx, 6.9, cz);
    group.add(body, roof);
    OBSTACLES.push({ minX: cx - 1, maxX: cx + 1, minZ: cz - 1, maxZ: cz + 1 });
  } else {
    const fixed = axis === 'x' ? cz : cx, mid = axis === 'x' ? cx : cz;
    const gate = kind === 'darvoza' ? [{ x0: mid - 0.85, x1: mid + 0.85, y1: 2.6, kind: 'door' }] : [];
    const first = OBSTACLES.length;
    buildWall(group, axis, fixed, mid - 1, mid + 1, gate, ROOF_Y);
    OBSTACLES.slice(first).forEach(o => o.floor = 0);   // tom ustida yurishga xalaqit bermaydi
  }
  scene.add(group);
  BUILT.push({ kind, axis, x: cx, z: cz, group, obs: OBSTACLES.slice(start), cost: COST[kind] });
}

const brokenDoor = () => DOORS.find(d => d.broken && dist2(player.position.x, player.position.z, d.x, d.z) < 2);

const nearTable = () => BUILT.some(b => b.kind === 'stol' && dist2(player.position.x, player.position.z, b.x, b.z) < 2);

function nearBuilt() {
  const d = b => Math.hypot(player.position.x - b.x, player.position.z - b.z);
  const b = BUILT.slice().sort((p, q) => d(p) - d(q))[0];
  return b && d(b) < 2.5 ? b : null;
}

function demolish() {
  const b = nearBuilt();
  if (!b || state.held !== 'kirka' || countItem('kirka') < 1) return;
  scene.remove(b.group);
  pathCacheSize = -1;
  for (const o of b.obs) OBSTACLES.splice(OBSTACLES.indexOf(o), 1);
  BUILT.splice(BUILT.indexOf(b), 1);
  addItem(b.kind, 1);
  saveGame();
}

// Faqat devor qo'lda turganda ko'rinadigan tugmalar
const holdBar = document.createElement('div');
holdBar.style.cssText = 'position:fixed;right:10px;top:35%;display:none;';
for (const [text, fn] of [['Bekor', () => { state.held = null; }]]) {
  const b = document.createElement('button');
  b.textContent = text;
  b.style.cssText = 'display:block;width:90px;margin:4px 0;padding:10px;font-size:14px;';
  b.addEventListener('click', fn);
  holdBar.appendChild(b);
}
document.body.appendChild(holdBar);

// ===== Saqlash =====
const SAVE_KEY = 'qirolik-save-1';
let canSave = false;

// Aholi qo'lida olib ketayotgan resurs ham sandiqqa hisoblanadi
function carriedChest() {
  const c = Object.assign({}, CHEST);
  for (const n of NPCS) if (n.gather && n.gather.phase === 'carry') c[n.gather.carry] = (c[n.gather.carry] || 0) + 1;
  return c;
}

function saveGame() {
  if (!canSave) return;
  const data = {
    broken: DOORS.map(d => d.broken), food: state.food, slots: state.slots, crafts: state.crafts, gameTime, nextEnemyAt, wave,
    pos: [player.position.x, player.position.z],
    built: BUILT.map(b => [b.kind, b.x, b.z, b.axis]),
    dug: [...dugCells.keys()], fields: [...fieldState],
    beds: HOUSES.flatMap(h => h.bedObjs.slice(4).map(b => [b.x, b.z])),
    chest: carriedChest(), nextNewcomerAt,
    hero: { hp: state.hp, dead: !!state.dead, deadTimer: state.deadTimer, floor: playerFloor, held: state.held },
    doorHp: DOORS.map(d => d.hp),
    nodes: NODES.map(n => [n.left, n.respawn]),
    newcomers: newcomers.map(c => [c.x, c.z, c.life]),
    enemies: enemies.map(e => ({ x: e.x, z: e.z, hp: e.hp, warned: e.warned, rival: !!e.rival, boss: !!e.boss,
      fleeing: !!e.fleeing, fleeT: e.fleeT || 0, hadFollowers: !!e.hadFollowers })),
    rival: { respawn: rival.respawn, nextAt: rival.nextAt, people: rival.people, beds: rival.beds,
      workers: rival.workers, wood: rival.wood, stone: rival.stone, thinkT: rival.thinkT },
    ground: groundBeds.map(g => [g.x, g.z]),
    npcs: NPCS.map(n => ({ x: n.mesh.position.x, z: n.mesh.position.z, job: n.job, hp: n.hp, plots: [...n.plots],
      home: [n.home.x, n.home.y], nextMeal: n.nextMeal, hungry: n.hungry, weak: n.weak, weakTime: n.weakTime,
      scout: n.scout ? n.scout.phase : null }))
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
}

// Yangi o'yinda: 2 dehqon, 1 o'tinchi, 1 konchi; qolgan 6 kishi kasbsiz
function giveStartJobs() {
  showMsg('Ovqat: 30 ta. 10 ta aholi uchun ovqat va kravat kerak.');
  ['dehqon', 'dehqon', 'yogoch', 'tosh'].forEach((job, i) => {
    const n = NPCS[i];
    n.job = job;
    if (job === 'dehqon') setFarmer(n.actor, true);
    else setLook(n.actor, job === 'tosh' ? 'konchi' : 'otinchi', true);
  });
}

function loadGame() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) {}
  canSave = true;
  if (!d) { if (!ZERO_START) giveStartJobs(); return; }   // yangi o'yin
  state.food = d.food; state.slots = d.slots; state.crafts = d.crafts;
  (d.broken || []).forEach((v, i) => { if (v && DOORS[i]) { DOORS[i].broken = true; DOORS[i].pivot.visible = false; } });
  renderInventory();   // ekrandagi inventarni ham yangilash
  gameTime = d.gameTime; nextEnemyAt = d.nextEnemyAt; wave = d.wave || 0;
  if (d.pos) player.position.set(d.pos[0], 0, d.pos[1]);
  d.built.forEach(b => makeBuilding(...b));
  for (const k of d.dug) {
    const [x, z] = k.split(',').map(Number);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x7a5230 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.03, z);
    scene.add(m);
    dugCells.set(k, m);
  }
  recomputeWater();
  for (const [k, f] of d.fields) { fieldState.set(k, f); setFieldVisual(k); }
  for (const [x, z] of d.beds) {
    const h = houseAt(x, z);
    if (h) { h.bedObjs.push(makeBed(scene, x, z)); h.beds++; }
  }
  Object.assign(CHEST, d.chest || {});
  nextNewcomerAt = d.nextNewcomerAt || gameTime + NEWCOMER_INTERVAL;
  // Yerdagi kravatlar aholidan oldin tiklanadi, ular joy topishi uchun
  for (const [x, z] of d.ground || []) groundBeds.push({ x, z, used: false, mesh: makeBed(scene, x, z) });
  while (NPCS.length > d.npcs.length) {
    const n = NPCS.pop();
    scene.remove(n.mesh);
    releaseBed(n);
  }
  d.npcs.forEach((q, i) => {
    let n = NPCS[i];
    if (!n) {
      const actor = makeActor(q.x, q.z);
      n = { actor, mesh: actor.sprite, home: new THREE.Vector2(q.x, q.z), target: new THREE.Vector2(q.x, q.z),
        wait: 0, hasBed: false, houseRef: null, hungry: false, weak: false, weakTime: 0, cool: 0, dead: false,
        nextMeal: Math.random() * DAY, job: null, plots: new Set(), hp: 20 };
      assignBed(n);
      pickTarget(n);
      NPCS.push(n);
    }
    n.mesh.position.set(q.x, 0, q.z);
    n.job = q.job; n.hp = q.hp; n.plots = new Set(q.plots);
    if (q.job === 'dehqon') setFarmer(n.actor, true);
    else if (q.job === 'tosh') setLook(n.actor, 'konchi', true);
    else if (q.job === 'qorovul') setLook(n.actor, 'guard', true);
    else if (q.job === 'askar') { setLook(n.actor, 'soldier', true); n.home.set(q.x, q.z); n.cd = 0; }
    else if (q.job === 'yogoch') setLook(n.actor, 'otinchi', true);
    if (q.home) {
      n.home.set(q.home[0], q.home[1]);
      n.nextMeal = q.nextMeal; n.hungry = q.hungry; n.weak = q.weak; n.weakTime = q.weakTime;
      pickTarget(n);
    }
    if (q.scout) n.scout = { phase: q.scout };
  });
  loadWorld(d);
}

// Qahramon, daraxt va toshlar, yovuzlar, raqib qirollik
function loadWorld(d) {
  const h = d.hero;
  if (h) {
    state.hp = h.hp; state.dead = h.dead; state.deadTimer = h.deadTimer; state.held = h.held;
    // Eski uy yo'q bo'lsa, faqat o'zingiz qurgan tom yoki zinada balandda qolasiz
    const x = player.position.x, z = player.position.z;
    const up = h.floor && (!ZERO_START || builtAt('tom', x, z) || builtAt('zina', x, z)) ? 1 : 0;
    playerFloor = up;
    player.position.y = up * STAIRS.rise;
    player.visible = !h.dead;
  }
  (d.doorHp || []).forEach((v, i) => { if (DOORS[i] && v != null) DOORS[i].hp = v; });
  (d.nodes || []).forEach(([left, respawn], i) => {
    const n = NODES[i];
    if (!n) return;
    n.left = left; n.respawn = respawn; n.mesh.visible = left > 0;
  });
  for (const [x, z, life] of d.newcomers || []) {
    spawnNewcomer();
    const c = newcomers[newcomers.length - 1];
    c.x = x; c.z = z; c.life = life;
    c.actor.sprite.position.set(x, 0, z);
  }
  if (d.rival) Object.assign(rival, d.rival);
  const followers = [];
  for (const q of d.enemies || []) {
    let u;
    if (q.rival) u = makeRivalUnit(q.x, q.z, q.boss);
    else { spawnEnemy(); u = enemies[enemies.length - 1]; }
    Object.assign(u, { x: q.x, z: q.z, hp: q.hp, warned: q.warned, fleeing: q.fleeing, fleeT: q.fleeT });
    u.actor.sprite.position.set(q.x, 0, q.z);
    if (q.rival && q.boss) { rival.boss = u; u.hadFollowers = q.hadFollowers; }
    else if (q.rival) followers.push(u);
  }
  if (rival.boss) {
    rival.boss.followers = followers;
    followers.forEach(f => { f.leader = rival.boss; });
  }
}

setInterval(saveGame, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
window.addEventListener('pagehide', saveGame);

init();
