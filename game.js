// Qirollik o'yini: 1-bosqich. 3D xarita, qahramon harakati, kamera, devor to'qnashuvi.

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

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

// To'qnashadigan to'siqlar (devorlar)
const OBSTACLES = [];
const PLAYER_RADIUS = 0.4;

function makeHouse(x, z) {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(6, 4, 6),
    new THREE.MeshLambertMaterial({ color: 0xc8a27a })
  );
  walls.position.y = 2;
  g.add(walls);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5, 3, 4),
    new THREE.MeshLambertMaterial({ color: 0x8b3a2b })
  );
  roof.position.y = 5.5;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  g.position.set(x, 0, z);
  scene.add(g);
  OBSTACLES.push({ minX: x - 3, maxX: x + 3, minZ: z - 3, maxZ: z + 3 });
  return g;
}
makeHouse(10, -10);
makeHouse(-15, 12);

// Qahramon (vaqtincha kub)
const player = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1.8, 1),
  new THREE.MeshLambertMaterial({ color: 0x3d5afe })
);
player.position.y = 0.9;
scene.add(player);

// Nuqta devor ichida bo'lsa true (qahramon radiusi hisobga olinadi)
function blocked(x, z) {
  for (const o of OBSTACLES) {
    if (x > o.minX - PLAYER_RADIUS && x < o.maxX + PLAYER_RADIUS &&
        z > o.minZ - PLAYER_RADIUS && z < o.maxZ + PLAYER_RADIUS) {
      return true;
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
      pitch -= (t.clientY - lookLast.y) * 0.005; // ekranni yuqoriga surish = yuqoriga qarash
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

// Sozlama: FOV 60 va 80 o'rtasida almashadi
document.getElementById('settingsBtn').addEventListener('click', () => {
  fovValue = fovValue === 60 ? 80 : 60;
  camera.fov = fovValue;
  camera.updateProjectionMatrix();
});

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

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

const SPEED = 6;
let last = performance.now();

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

  if (move.lengthSq() > 0.0001) {
    if (move.length() > 1) move.normalize();
    const step = SPEED * dt;

    // X va Z ni alohida tekshiramiz: devor bo'ylab sirpanib yurish mumkin bo'ladi
    const px = player.position.x, pz = player.position.z;
    const nx = px + move.x * step;
    const nz = pz + move.z * step;
    if (!blocked(nx, pz)) player.position.x = nx;
    if (!blocked(player.position.x, nz)) player.position.z = nz;

    player.rotation.y = Math.atan2(move.x, move.z);
  }

  if (mode === 'third') {
    player.visible = true;
    const target = new THREE.Vector3(player.position.x, player.position.y + 1.2, player.position.z);
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * CAM_DIST,
      target.y + Math.sin(pitch) * CAM_DIST,
      target.z + Math.cos(yaw) * Math.cos(pitch) * CAM_DIST
    );
    camera.lookAt(target);
  } else {
    // Ko'z bilan: kamera qahramon boshida, tanasi ko'rinmaydi
    player.visible = false;
    const eye = new THREE.Vector3(player.position.x, 1.6, player.position.z);
    camera.position.copy(eye);
    const look = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    );
    camera.lookAt(eye.clone().add(look));
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  update(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
