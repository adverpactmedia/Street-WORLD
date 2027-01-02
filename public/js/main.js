import * as THREE from 'three';
import { rad, toLocal, offsetBy, distM, bearing, angDiff, cellKey } from './geo.js';
import { sfx } from './audio.js';
import { WorldMap } from './worldmap.js';
import { World3D } from './world3d.js';
import { createRenderPipeline } from './render-pipeline.js';

const $ = (id) => document.getElementById(id);
const CFG = { PANO_YAW: 0, MAX_VIS: 45, FLAT_HFOV: 90, WALK_SPEED: 2.8, RUN_SPEED: 4.6, DRIVE_SPEED: 22, STEER_RATE: 105, VEHICLE_INTERACT_RANGE: 45 };
let camH = parseFloat(localStorage.getItem('sw_camh')) || 2.0;
const SAVE = 'sw_save_v2';
const saved = JSON.parse(localStorage.getItem(SAVE) || '{}');
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- player + weapons ----------
const WP = {
  pistol: { mag: 12, dmg: 34, rate: 350, range: 60, pellets: 1, spread: 0, auto: false },
  shotgun: { mag: 6, dmg: 22, rate: 850, range: 28, pellets: 8, spread: 0.12, auto: false },
  rifle: { mag: 30, dmg: 24, rate: 110, range: 90, pellets: 1, spread: 0.015, auto: true },
};
const P = {
  name: saved.name || '', lat: 0, lon: 0, heading: 0, pitch: 0, hp: 100, armor: 0, money: saved.money ?? 20,
  wanted: 0, wantedT: 0, weapon: 'pistol', owned: new Set(saved.owned || ['pistol']), coffee: saved.coffee || 0,
  kills: saved.kills || 0, car: false, vehicleType: '', vehicleId: null, dead: false,
  ammo: { pistol: { mag: 12, res: saved.ammo?.pistol ?? 36 }, shotgun: { mag: 0, res: saved.ammo?.shotgun ?? 0 }, rifle: { mag: 0, res: saved.ammo?.rifle ?? 0 } },
};
function save() {
  localStorage.setItem(SAVE, JSON.stringify({ name: P.name, money: P.money, owned: [...P.owned], coffee: P.coffee, kills: P.kills,
    ammo: { pistol: P.ammo.pistol.res + P.ammo.pistol.mag, shotgun: P.ammo.shotgun.res + P.ammo.shotgun.mag, rifle: P.ammo.rifle.res + P.ammo.rifle.mag } }));
}
setInterval(save, 10000);

// ---------- three.js ----------
const canvas = $('c');
const renderPipeline = createRenderPipeline(canvas);
const { renderer, scene, sun } = renderPipeline;
const world3d = new World3D(scene);
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 200);
camera.rotation.order = 'YXZ'; camera.position.y = -0.6;
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const loader = new THREE.TextureLoader();
const sphereGeo = new THREE.SphereGeometry(50, 48, 24); sphereGeo.scale(-1, 1, 1);

// ---------- state ----------
let cfg, images = [], current = null, lastFetch = null, loading = false, started = false, storyMissions = [];
let faces = [], explored = new Set(), worldCells = [], worldTotal = 0, ctxInfo = { street: '', places: [] }, lastPlaces = null, worldMap = null;
const keys = {}, touchKeys = {};
let nextShot = 0, reloading = false, shopOpen = false, chatNpc = null, gchatOpen = false, copT = 0;
let currentMoveSpeed = 0;

const msg = (t, ms = 0) => { const m = $('msg'); m.textContent = t; m.classList.remove('hide'); if (ms) setTimeout(() => m.classList.add('hide'), ms); };
const feed = (t) => { const d = document.createElement('div'); d.textContent = t; $('feed').prepend(d); setTimeout(() => d.remove(), 7000); };

// ---------- imagery layers with crossfade ----------
const texCache = new Map();
function loadTex(img) {
  if (texCache.has(img.id)) return texCache.get(img.id);
  const p = new Promise((res, rej) => loader.load('/api/img?u=' + encodeURIComponent(img.url), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, rej));
  texCache.set(img.id, p); p.catch(() => texCache.delete(img.id));
  if (texCache.size > 16) {
    const k = texCache.keys().next().value;
    if (k !== current?.id && !layers.some((l) => l.userData.img.id === k)) { const old = texCache.get(k); texCache.delete(k); old.then((t) => t.dispose()).catch(() => {}); }
  }
  return p;
}
const layers = []; let fade = null;
function makeLayer(img, tex) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
  let mesh;
  if (img.pano) { mesh = new THREE.Mesh(sphereGeo, mat); mesh.rotation.y = -(rad(img.compass + CFG.PANO_YAW) + Math.PI / 2); }
  else {
    const d = 30, w = 2 * d * Math.tan(rad(camera.fov) / 2) * camera.aspect, asp = img.w && img.h ? img.w / img.h : 4 / 3, c = rad(img.compass);
    mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w / asp), mat);
    mesh.position.set(Math.sin(c) * d, 0, -Math.cos(c) * d); mesh.lookAt(0, 0, 0); mesh.userData.own = true;
  }
  mesh.renderOrder = -10; mesh.userData.img = img; mesh.visible = false; scene.add(mesh); layers.push(mesh); return mesh;
}
function finishFade() {
  if (!fade) return;
  fade.mesh.material.opacity = 1;
  for (const o of fade.old) { scene.remove(o); o.material.dispose(); if (o.userData.own) o.geometry.dispose(); layers.splice(layers.indexOf(o), 1); }
  fade = null;
}
const flat = () => false;

// ---------- movement between photos ----------
async function fetchImages(lat, lon) {
  const r = await fetch(`/api/images?lat=${lat}&lon=${lon}`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'image fetch failed');
  const { images: list } = await r.json();
  const seen = new Set(images.map((i) => i.id));
  for (const i of list) if (!seen.has(i.id)) images.push(i);
  lastFetch = { lat, lon };
  if (images.length > 2500) images = images.filter((i) => distM({ lat, lon }, i) < 600);
}
function pickNext(dir, from = current) {
  let best = null, bs = 1e9;
  for (const i of images) {
    if (i.id === from.id) continue;
    const d = distM(from, i); if (d < 3 || d > 45) continue;
    const diff = angDiff(bearing(from, i), dir); if (diff > 50) continue;
    if (!i.pano && angDiff(i.compass, dir) > 65) continue;
    let s = d + diff * 0.4; if (!i.pano) s += 10; if (i.seq && i.seq === from.seq) s -= 4;
    if (s < bs) { bs = s; best = i; }
  }
  return best;
}
async function goTo(img) {
  if (loading) return false;
  loading = true;
  try {
    const tex = await loadTex(img);
    finishFade();
    const prev = current;
    const l = makeLayer(img, tex); fade = { mesh: l, t: 0, old: layers.slice(0, -1) };
    current = img; P.lat = img.lat; P.lon = img.lon;
    currentMoveSpeed = 0;
    onArrive(img);
    loading = false; return true;
  } catch { loading = false; return false; }
}
function onArrive(img) {
  $('where').textContent = `${img.lat.toFixed(5)}, ${img.lon.toFixed(5)}`;
  const a = $('attr'); a.textContent = 'Imagery: ';
  const lk = (t, h) => { const e = document.createElement('a'); e.textContent = t; e.href = h; e.target = '_blank'; e.rel = 'noopener'; return e; };
  a.append(lk(img.user || 'Mapillary contributor', img.user ? 'https://www.mapillary.com/app/user/' + encodeURIComponent(img.user) : 'https://www.mapillary.com'), ' · CC BY-SA · ', lk('photo', 'https://www.mapillary.com/app/?pKey=' + encodeURIComponent(img.id) + '&focus=photo'));
  ensureActors(img);
  const k = cellKey(img.lat, img.lon);
  if (!explored.has(k)) { explored.add(k); net.send({ t: 'explore', lat: img.lat, lon: img.lon }); }
  if (!lastFetch || distM(lastFetch, img) > 120) fetchImages(img.lat, img.lon).catch(() => {});
  if (!lastPlaces || distM(lastPlaces, img) > 70) { lastPlaces = { lat: img.lat, lon: img.lon }; fetch(`/api/places?lat=${img.lat}&lon=${img.lon}`).then((r) => r.json()).then((j) => (ctxInfo = j)).catch(() => {}); }
  checkMission();
  const nx = pickNext(P.heading); if (nx) loadTex(nx).catch(() => {});
}

// ---------- sprites / actors ----------
const spriteTex = new Map();
function bodyTex(kind, variant = 0) {
  const key = kind + variant; if (spriteTex.has(key)) return spriteTex.get(key);
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const hue = (variant * 47) % 360;
  const top = kind === 'thug' ? '#2a2a2a' : kind === 'cop' ? '#1b3a73' : kind === 'vip' ? '#d4a017' : `hsl(${hue},45%,42%)`;
  g.fillStyle = top; g.fillRect(34, 90, 60, 100); g.fillRect(24, 94, 12, 70); g.fillRect(92, 94, 12, 70);
  g.fillStyle = kind === 'cop' ? '#0f2347' : '#223'; g.fillRect(40, 190, 20, 60); g.fillRect(68, 190, 20, 60);
  g.fillStyle = '#e0b090'; g.beginPath(); g.arc(64, 55, 32, 0, 7); g.fill();
  if (kind === 'thug') { g.fillStyle = '#111'; g.fillRect(36, 28, 56, 18); g.fillStyle = '#c22'; g.fillRect(42, 60, 44, 6); }
  else if (kind === 'cop') { g.fillStyle = '#0f2347'; g.fillRect(34, 20, 60, 14); g.fillStyle = '#fc0'; g.fillRect(56, 110, 14, 14); }
  else { g.fillStyle = '#000'; g.fillRect(50, 50, 6, 6); g.fillRect(72, 50, 6, 6); g.fillRect(54, 68, 20, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; spriteTex.set(key, t); return t;
}
function faceTex(url) { // body + user-submitted face (friendly VIP only)
  if (spriteTex.has(url)) return spriteTex.get(url);
  const base = bodyTex('vip', 1).image, c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d'); g.drawImage(base, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; spriteTex.set(url, t);
  const im = new Image(); im.onload = () => { g.save(); g.beginPath(); g.arc(64, 55, 32, 0, 7); g.clip(); g.drawImage(im, 32, 23, 64, 64); g.restore(); t.needsUpdate = true; }; im.src = url;
  return t;
}
function labelTex(text, bg = '#0008', fg = '#fff', w = 256, h = 64) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.roundRect?.(2, 2, w - 4, h - 4, 14); g.fill?.(); g.fillStyle = fg; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeCar(type = 'civilian') {
  const group = new THREE.Group();
  const paint = type === 'police' ? 0xe8edf5 : type === 'military' ? 0x65784a : new THREE.Color().setHSL(Math.random(), 0.52, 0.42);
  const bodyMat = new THREE.MeshStandardMaterial({ color: paint, roughness: 0.78, metalness: 0.08 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x182b3b, roughness: 0.25, metalness: 0.15 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 1 });
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); group.add(m); return m;
  };
  box(1.9, 0.62, 4.1, bodyMat, 0, 0.65, 0);
  box(1.55, 0.66, 2.05, bodyMat, 0, 1.23, -0.25);
  box(1.43, 0.48, 1.84, glassMat, 0, 1.25, -0.25);
  for (const x of [-0.98, 0.98]) for (const z of [-1.35, 1.35]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.2, 12), tireMat);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.42, z); group.add(wheel);
  }
  if (type === 'police') {
    box(0.42, 0.12, 0.22, new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0x661111 }), -0.25, 1.67, -0.25);
    box(0.42, 0.12, 0.22, new THREE.MeshStandardMaterial({ color: 0x3388ff, emissive: 0x112266 }), 0.25, 1.67, -0.25);
  }
  if (type === 'military') box(1.45, 0.16, 0.3, new THREE.MeshStandardMaterial({ color: 0x303b26 }), 0, 1.58, 0.45);
  group.userData.vehicleType = type;
  return group;
}

const NAMES = ['Mac', 'Josie', 'Dale', 'Renee', 'Tom', 'Aisha', 'Luc', 'Marnie', 'Gus', 'Priya', 'Angus', 'Shelly'];
const JOBS = ['a shopkeeper on a break', 'a taxi driver', 'a retired steelworker', 'a CBU student', 'a nervous tourist', 'a fiddle player', 'a delivery worker', 'a nurse heading home'];
const actors = [], seenCells = new Set();
function spawn(kind, lat, lon, o = {}) {
  const mat = new THREE.SpriteMaterial({ map: o.map || bodyTex(kind, o.variant ?? Math.floor(rnd(0, 8))), transparent: true });
  const sprite = new THREE.Sprite(mat); sprite.renderOrder = 5;
  const a = { kind, lat, lon, sprite, alive: true, hp: kind === 'cop' ? 90 : kind === 'thug' ? 70 : 40, name: o.name || pick(NAMES), persona: o.persona || pick(JOBS),
    history: [], dir: rnd(0, 360), turnT: 0, fear: 0, cool: rnd(0.5, 2), mission: !!o.mission, h: o.h || 1.8, w: o.w || 0.9, ...o.extra };
  sprite.scale.set(a.w, a.h, 1); sprite.userData.a = a; scene.add(sprite); actors.push(a); return a;
}
function removeActor(a) { scene.remove(a.sprite); a.sprite.material.dispose(); actors.splice(actors.indexOf(a), 1); }
function ensureActors(img) {
  const key = (img.lat / 0.001).toFixed(0) + ',' + (img.lon / 0.001).toFixed(0);
  if (seenCells.has(key)) return; seenCells.add(key);
  const around = (n) => offsetBy(img.lat, img.lon, rnd(0, 360), rnd(n, n + 12));
  for (let i = 0; i < 1 + Math.floor(rnd(0, 2)); i++) { const p = around(7); spawn('civilian', p.lat, p.lon); }
  if (faces.length && Math.random() < 0.3) { const p = around(8); spawn('vip', p.lat, p.lon, { map: faceTex(pick(faces)), name: pick(NAMES), persona: 'a well-known local who loves chatting', extra: { friendly: true } }); }
  if (Math.random() < 0.12 && distM(img, cfg.start) > 80) { const p = around(18); spawn('thug', p.lat, p.lon, { name: 'Thug' }); }
  while (actors.length > 70) { let far = null, fd = 0; for (const a of actors) { const d = distM(P, a); if (d > fd && !a.mission && !a.friendly) { fd = d; far = a; } } if (!far) break; removeActor(far); }
}
function move(a, brg, spd, dt) { const p = offsetBy(a.lat, a.lon, brg, spd * dt); a.lat = p.lat; a.lon = p.lon; }

// shop marker + greeter at Tim Hortons
let shopSprite, greeter, targetSprite;
function setupShop() {
  shopSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex('LOCAL MARKET — press E', '#c8102eDD', '#fff', 360, 64), transparent: true, depthTest: false }));
  shopSprite.scale.set(5, 0.9, 1); shopSprite.renderOrder = 8; scene.add(shopSprite);
  const p = offsetBy(cfg.start.lat, cfg.start.lon, 20, 7);
  greeter = spawn('vip', p.lat, p.lon, { name: 'Shopkeeper', persona: 'a friendly local shopkeeper', extra: { friendly: true, greeter: true } });
  targetSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex('★ DROP-OFF', '#1a7f37DD', '#fff', 300, 64), transparent: true, depthTest: false }));
  targetSprite.scale.set(4.5, 0.95, 1); targetSprite.renderOrder = 8; targetSprite.visible = false; scene.add(targetSprite);
}
function placeSprite(sp, lat, lon, y) {
  const p = toLocal(lat, lon, P.lat, P.lon), d = Math.hypot(p.x, p.z);
  sp.position.set(p.x, y, p.z); sp.visible = d < CFG.MAX_VIS && d > 1.5;
}

// ---------- combat ----------
const ray = new THREE.Raycaster();
function hurt(n) {
  if (P.dead) return;
  const ab = Math.min(P.armor, n * 0.6); P.armor -= ab; P.hp -= n - ab;
  sfx.hurt(); $('vignette').classList.add('hurt'); setTimeout(() => $('vignette').classList.remove('hurt'), 250);
  if (P.hp <= 0) die();
}
function die() {
  P.dead = true; $('wasted').hidden = false; net.send({ t: 'feed', kind: 'wasted' });
  P.money = Math.floor(P.money * 0.8); P.car = false; P.vehicleType = ''; P.vehicleId = null; $('dash').hidden = true; sfx.engine(null);
  setTimeout(async () => {
    for (const a of [...actors]) if (a.kind === 'cop' || a.kind === 'thug') removeActor(a);
    P.hp = 100; P.armor = 0; P.wanted = 0; P.dead = false; $('wasted').hidden = true;
    P.lat = cfg.start.lat; P.lon = cfg.start.lon; P.heading = 0; await world3d.load(P.lat, P.lon, true); world3d.update(P.lat, P.lon); save();
  }, 3000);
}
function reload() {
  const A = P.ammo[P.weapon], W = WP[P.weapon];
  if (reloading || A.mag >= W.mag || A.res <= 0) return;
  reloading = true; sfx.reload(); msg('Reloading…', 900);
  setTimeout(() => { const n = Math.min(W.mag - A.mag, A.res); A.mag += n; A.res -= n; reloading = false; }, 900);
}
function setWeapon(w) { if (P.owned.has(w) && !reloading) { P.weapon = w; sfx.click(); } }
function shoot() {
  if (P.dead || P.car || shopOpen || chatNpc || !started) return;
  const now = performance.now(), W = WP[P.weapon], A = P.ammo[P.weapon];
  if (now < nextShot || reloading) return;
  if (A.mag <= 0) { A.res > 0 ? reload() : sfx.click(); return; }
  nextShot = now + W.rate; A.mag--; sfx.shot(P.weapon); P.pitch += 0.012;
  $('flash').style.opacity = 0.25; setTimeout(() => ($('flash').style.opacity = 0), 50);
  const targets = actors.filter((a) => a.alive && a.sprite.visible).map((a) => a.sprite);
  let hitAny = false;
  for (let i = 0; i < W.pellets; i++) {
    ray.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * 2 * W.spread, (Math.random() - 0.5) * 2 * W.spread), camera);
    const h = ray.intersectObjects(targets)[0];
    if (!h || h.distance > W.range) continue;
    const a = h.object.userData.a; hitAny = true;
    if (a.friendly) { a.fear = 6; feed(`${a.name} ducks: "Hey! Not cool!"`); continue; }
    a.hp -= W.dmg * (1 - 0.5 * (h.distance / W.range)); a.fear = 8;
    if (a.hp <= 0) kill(a);
  }
  if (hitAny) { $('crosshair').classList.add('hit'); setTimeout(() => $('crosshair').classList.remove('hit'), 110); }
}
function kill(a) {
  a.alive = false; a.sprite.material.rotation = Math.PI / 2; a.sprite.scale.set(a.h, a.w, 1); P.kills++;
  if (a.kind === 'civilian') { P.money += Math.floor(rnd(5, 20)); crime(1); }
  else if (a.kind === 'cop') { crime(2); }
  else if (a.kind === 'thug') { P.money += 40; net.send({ t: 'feed', kind: 'kill' }); if (a.mission && M.cur?.type === 'bounty') { M.cur.left--; if (M.cur.left <= 0) completeMission(); } }
  sfx.cash(); setTimeout(() => removeActor(a), 12000);
}
function crime(n) {
  P.wanted = Math.min(5, P.wanted + n); P.wantedT = 25;
  for (const a of actors) if (a.kind === 'civilian' && distM(P, a) < 45) a.fear = 8;
}
function actorFire(a, d) {
  sfx.shot('npc');
  if (Math.random() < Math.max(0.1, 0.5 - d / 80)) hurt(a.kind === 'cop' ? 6 : 8);
}
function updateActors(dt) {
  for (const a of actors) {
    const p = toLocal(a.lat, a.lon, P.lat, P.lon), d = Math.hypot(p.x, p.z), toP = ((Math.atan2(-p.x, p.z) * 180) / Math.PI + 360) % 360;
    if (a.alive) {
      a.turnT -= dt; if (a.turnT <= 0) { a.turnT = rnd(2, 5); a.dir = rnd(0, 360); }
      if (a.kind === 'civilian') {
        if (a.fear > 0 || P.wanted > 0 && d < 20) { a.fear -= dt; move(a, (toP + 180) % 360, 3.2, dt); } else move(a, a.dir, 0.8, dt);
      } else if (a.kind === 'vip') { if (a.fear > 0) { a.fear -= dt; move(a, (toP + 180) % 360, 2.5, dt); } else if (!a.greeter) move(a, a.dir, 0.4, dt); }
      else if ((a.kind === 'thug' || a.kind === 'cop') && !P.dead) {
        const leave = a.kind === 'cop' && P.wanted === 0;
        if (leave) move(a, (toP + 180) % 360, 2.5, dt);
        else if (d < 70) {
          if (d > 9) move(a, toP, a.kind === 'cop' ? 3 : 2.2, dt);
          a.cool -= dt; if (a.cool <= 0 && d < 32) { a.cool = rnd(1.1, 2); actorFire(a, d); }
        }
        if (!a.mission && d > 110 || leave && d > 60) { removeActor(a); continue; }
      }
    }
    if (a.kind === 'car') continue;
    a.sprite.position.set(p.x, a.alive ? -camH + a.h / 2 : -camH + 0.25, p.z); a.sprite.visible = d < CFG.MAX_VIS && d > 1.2;
  }
}

// ---------- traffic ----------
const cars = [];
function spawnCar() {
  if (cars.filter((c) => !c.stolen).length >= 3) return;
  const groups = new Map();
  for (const i of images) if (i.seq && distM(P, i) < 130) (groups.get(i.seq) || groups.set(i.seq, []).get(i.seq)).push(i);
  const ok = [...groups.values()].filter((g) => g.length >= 4);
  let route;
  if (ok.length) route = pick(ok).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
  else {
    const mappedRoute = world3d.randomRoadRoute(P.lat, P.lon, 35);
    if (mappedRoute) route = mappedRoute;
  }
  if (!route) {
    const heading = rnd(0, 360), start = offsetBy(P.lat, P.lon, rnd(0, 360), rnd(18, 48));
    route = Array.from({ length: 7 }, (_, i) => {
      const p = offsetBy(start.lat, start.lon, heading, (i - 3) * 13);
      return { lat: p.lat, lon: p.lon, id: `traffic-${Math.random()}`, t: i };
    });
  }
  // Spawn each vehicle at the route point nearest the player so it is reachable at game start.
  const idx = route.reduce((best, point, i) => distM(P, point) < distM(P, route[best]) ? i : best, 0);
  const typeRoll = Math.random(); const type = typeRoll < 0.68 ? 'civilian' : typeRoll < 0.91 ? 'police' : 'military';
  const sprite = makeCar(type); sprite.renderOrder = 5; scene.add(sprite);
  cars.push({ id: Math.random().toString(36).slice(2), route, idx, dir: Math.random() < 0.5 ? 1 : -1, frac: 0, sprite, type, stolen: false, lat: route[idx].lat, lon: route[idx].lon });
}
function updateCars(dt) {
  if (Math.random() < dt * 0.3) spawnCar();
  for (const c of [...cars]) {
    if (c.stolen) {
      if (P.car && P.vehicleId === c.id) { c.lat = P.lat; c.lon = P.lon; }
      const parked = toLocal(c.lat, c.lon, P.lat, P.lon), pd = Math.hypot(parked.x, parked.z);
      c.sprite.position.set(parked.x, -2.28, parked.z); c.sprite.visible = pd < CFG.MAX_VIS && pd > 1.5;
      continue;
    }
    const a = c.route[c.idx], b = c.route[c.idx + c.dir];
    if (!b || distM(a, b) > 60) { c.dir *= -1; c.frac = 0; if (!c.route[c.idx + c.dir]) { c.idx += c.dir; } continue; }
    c.frac += (13 * dt) / Math.max(3, distM(a, b));
    if (c.frac >= 1) { c.idx += c.dir; c.frac = 0; }
    c.lat = a.lat + (b.lat - a.lat) * c.frac; c.lon = a.lon + (b.lon - a.lon) * c.frac;
    const p = toLocal(c.lat, c.lon, P.lat, P.lon), d = Math.hypot(p.x, p.z);
    if (d > 140) { scene.remove(c.sprite); cars.splice(cars.indexOf(c), 1); continue; }
    c.sprite.position.set(p.x, -2.28, p.z);
    const next = c.route[c.idx + c.dir]; if (next) c.sprite.rotation.y = -rad(bearing(c, next));
    c.sprite.visible = d < CFG.MAX_VIS && d > 1.5;
  }
}

// ---------- missions ----------
const M = { cur: null, target: null, stops: [], index: 0 };
function newMission(first = false) {
  const far = images.filter((i) => { const d = distM(P, i); return d > 90 && d < 420; });
  if (!far.length) for (let n = 0; n < 8; n++) {
    const p = offsetBy(P.lat, P.lon, rnd(0, 360), rnd(110, 420));
    far.push({ lat: p.lat, lon: p.lon, id: `mission-${n}`, compass: bearing(P, p) });
  }
  if (!far.length) { setTimeout(() => newMission(first), 4000); return; }
  const story = storyMissions.length ? pick(storyMissions) : null;
  if (story) {
    const count = Math.min(story.objectives.length, Math.max(2, Math.min(3, far.length)));
    const chosen = [];
    for (const candidate of [...far].sort(() => Math.random() - 0.5)) {
      if (!chosen.some((x) => distM(x, candidate) < 35)) chosen.push(candidate);
      if (chosen.length >= count) break;
    }
    if (chosen.length >= 2) {
      M.stops = chosen.map((i) => ({ lat: i.lat, lon: i.lon })); M.index = 0; M.target = M.stops[0];
      M.cur = { type: 'story', id: story.id, title: story.title, text: story.objectives[0], objectives: story.objectives.slice(0, chosen.length), reward: story.reward, source: story.source, sourceLabel: story.sourceLabel, inspiration: story.inspiration };
      updateMissionSource(); feed(`New story mission: ${story.title}`); return;
    }
  }
  // Safe fallback for sparse photo coverage.
  M.stops = []; M.index = 0;
  const t = pick(far); M.target = { lat: t.lat, lon: t.lon };
  M.cur = { type: 'delivery', title: 'Local delivery', text: 'Deliver the package to the ★', reward: 80 };
  updateMissionSource(); feed('New mission: ' + M.cur.text);
}
function updateMissionSource() {
  const el = $('mission-source'); if (!el) return; el.replaceChildren();
  if (M.cur?.source) {
    const a = document.createElement('a'); a.href = M.cur.source; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = 'Mission background · ' + M.cur.title; el.append(a);
  }
}
function checkMission() {
  if (!M.cur || !M.target || distM(P, M.target) >= 18) return;
  if (M.cur.type === 'coffee' && P.coffee <= 0) { msg('You need a coffee first — back to Tim Hortons!', 2500); return; }
  if (M.cur.type === 'story' && M.index < M.stops.length - 1) {
    M.index++; M.target = M.stops[M.index]; M.cur.text = M.cur.objectives[M.index];
    feed(`Objective ${M.index + 1}/${M.stops.length}: ${M.cur.text}`); return;
  }
  if (M.cur.type === 'coffee') P.coffee--;
  completeMission();
}

function completeMission() {
  P.money += M.cur.reward; sfx.cash(); feed(`Mission complete! +$${M.cur.reward}`);
  M.cur = null; M.target = null; M.stops = []; M.index = 0; updateMissionSource(); targetSprite.visible = false; setTimeout(() => newMission(), 3500); save();
}

// ---------- shop ----------
const ITEMS = [
  { n: 'Coffee to go (double-double)', c: 3, f: () => { P.coffee++; } },
  { n: 'Drink a coffee now (+40 HP)', c: 3, f: () => { P.hp = Math.min(100, P.hp + 40); } },
  { n: 'Pistol ammo x24', c: 15, f: () => (P.ammo.pistol.res += 24) },
  { n: 'Body armor', c: 120, f: () => (P.armor = 60) },
  { n: 'Shotgun (+12 shells)', c: 250, f: () => { P.owned.add('shotgun'); P.ammo.shotgun.res += 12; }, once: 'shotgun' },
  { n: 'Shells x12', c: 30, f: () => (P.ammo.shotgun.res += 12), need: 'shotgun' },
  { n: 'Rifle (+60 rounds)', c: 450, f: () => { P.owned.add('rifle'); P.ammo.rifle.res += 60; }, once: 'rifle' },
  { n: 'Rifle rounds x30', c: 40, f: () => (P.ammo.rifle.res += 30), need: 'rifle' },
];
function openShop() {
  shopOpen = true; document.exitPointerLock(); $('shop').hidden = false; drawShop();
}
function drawShop() {
  const box = $('shopitems'); box.innerHTML = '';
  for (const it of ITEMS) {
    if (it.once && P.owned.has(it.once)) continue; if (it.need && !P.owned.has(it.need)) continue;
    const row = document.createElement('div'); row.className = 'item'; row.append(`${it.n} — $${it.c}`);
    const b = document.createElement('button'); b.textContent = 'Buy'; b.disabled = P.money < it.c;
    b.onclick = () => { if (P.money >= it.c) { P.money -= it.c; it.f(); sfx.cash(); save(); drawShop(); if (M.cur?.type === 'coffee') M.cur.text = 'Deliver the coffee to the ★'; } };
    row.append(b); box.append(row);
  }
}
const closeShop = () => { shopOpen = false; $('shop').hidden = true; };
$('shopclose').onclick = closeShop;

// ---------- NPC chat ----------
function aimed(maxD = 18) {
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const h = ray.intersectObjects(actors.filter((a) => a.alive && a.sprite.visible).map((a) => a.sprite))[0];
  return h && h.distance < maxD ? h.object.userData.a : null;
}
const addLine = (who, text) => { const p = document.createElement('p'); p.textContent = who + ': ' + text; $('chatlog').appendChild(p); $('chatlog').scrollTop = 1e6; };
function interact() {
  if (P.car || P.dead) return;
  const n = aimed();
  if (n && n.kind !== 'thug' && n.kind !== 'cop') {
    chatNpc = n; document.exitPointerLock(); $('chat').hidden = false; $('chatname').textContent = `${n.name} (${n.persona})`; $('chatlog').innerHTML = '';
    n.history.forEach((m) => addLine(m.role === 'user' ? 'You' : n.name, m.content)); $('chatinput').focus(); return;
  }
  if (distM(P, cfg.start) < 35) openShop(); else msg('Nobody to talk to. Aim at someone (or walk to the Tim Hortons).', 1800);
}
$('chatform').addEventListener('submit', async (e) => {
  e.preventDefault(); const text = $('chatinput').value.trim(); if (!text || !chatNpc) return;
  $('chatinput').value = ''; addLine('You', text);
  const r = await fetch('/api/npc/chat', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ npc: { name: chatNpc.name, persona: chatNpc.persona }, history: chatNpc.history, message: text,
      ctx: { street: ctxInfo.street, places: ctxInfo.places, wanted: P.wanted, mission: M.cur?.text } }) }).then((x) => x.json()).catch(() => ({ reply: '...' }));
  chatNpc.history.push({ role: 'user', content: text }, { role: 'assistant', content: r.reply }); addLine(chatNpc.name, r.reply);
});
const closeChat = () => { $('chat').hidden = true; chatNpc = null; };

// ---------- multiplayer ----------
const others = new Map();
const net = {
  ws: null, id: 0, ok: false,
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); },
  connect() {
    try { this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); } catch { return; }
    this.ws.onopen = () => { this.ok = true; this.send({ t: 'hello', name: P.name }); };
    this.ws.onclose = () => { this.ok = false; setTimeout(() => this.connect(), 3000); };
    this.ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'welcome') this.id = m.id;
      else if (m.t === 'players') {
        $('online').textContent = `Online: ${m.online} · World explored: ${m.explored} cells`;
        const seen = new Set();
        for (const p of m.list) {
          if (p.id === this.id) continue; seen.add(p.id);
          let o = others.get(p.id);
          if (!o) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: playerTex(p.name), transparent: true })); sp.scale.set(0.9, 2.1, 1); sp.renderOrder = 6; scene.add(sp); o = { sp }; others.set(p.id, o); }
          Object.assign(o, p);
        }
        for (const [id, o] of others) if (!seen.has(id)) { scene.remove(o.sp); others.delete(id); }
      } else if (m.t === 'chat') { const p = document.createElement('p'); p.textContent = `${m.from}: ${m.text}`; $('glog').append(p); setTimeout(() => p.remove(), 12000); }
      else if (m.t === 'feed') feed(m.text);
    };
  },
};
function playerTex(name) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 300; const g = c.getContext('2d'); g.drawImage(bodyTex('civilian', 3).image, 0, 44);
  g.fillStyle = '#000a'; g.fillRect(0, 4, 128, 30); g.fillStyle = '#7f7'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText(name.slice(0, 12), 64, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function updateOthers() {
  for (const o of others.values()) { placeSprite(o.sp, o.lat, o.lon, -camH + 1.05); if (distM(P, o) > CFG.MAX_VIS) o.sp.visible = false; }
}
setInterval(() => { if (started) net.send({ t: 'pos', lat: P.lat, lon: P.lon, h: P.heading, car: P.car }); }, 250);

// ---------- minimap ----------
const mini = $('mini').getContext('2d');
function drawMini() {
  const W = 160, R = 120, s = 80 / R; mini.clearRect(0, 0, W, W); mini.save(); mini.translate(80, 80);
  const h = rad(P.heading), fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
  const pt = (lat, lon) => { const p = toLocal(lat, lon, P.lat, P.lon); return [(p.x * rx + p.z * rz) * s, -(p.x * fx + p.z * fz) * s, Math.hypot(p.x, p.z)]; };
  mini.fillStyle = '#3b6'; for (const [ix, iy] of worldCells) { const [x, y, d] = pt(ix * 0.0005, iy * 0.0005); if (d < R) mini.fillRect(x - 3, y - 3, 6, 6); }
  mini.fillStyle = '#fff6'; for (const i of images) { const [x, y, d] = pt(i.lat, i.lon); if (d < R) mini.fillRect(x - 1, y - 1, 2, 2); }
  const dot = (lat, lon, c, r = 3) => { const [x, y, d] = pt(lat, lon); if (d > R) return; mini.fillStyle = c; mini.beginPath(); mini.arc(x, y, r, 0, 7); mini.fill(); };
  dot(cfg.start.lat, cfg.start.lon, '#e22', 5);
  if (M.target) dot(M.target.lat, M.target.lon, '#fc0', 5);
  for (const a of actors) if (a.alive) dot(a.lat, a.lon, a.kind === 'thug' ? '#f44' : a.kind === 'cop' ? '#48f' : a.friendly ? '#fc0' : '#aaa', 2);
  for (const o of others.values()) dot(o.lat, o.lon, '#7f7', 3);
  mini.fillStyle = '#fff'; mini.beginPath(); mini.moveTo(0, -7); mini.lineTo(5, 5); mini.lineTo(-5, 5); mini.fill(); mini.restore();
}
async function refreshWorld() { try { const j = await (await fetch(`/api/world?lat=${P.lat}&lon=${P.lon}&r=0.004`)).json(); worldCells = j.cells; worldTotal = j.total; } catch {} }
setInterval(() => started && refreshWorld(), 20000);

// ---------- input ----------
function lockOrShoot() {
  if (!started || shopOpen || chatNpc || gchatOpen) return;
  if (document.pointerLockElement !== canvas && !('ontouchstart' in window)) { canvas.requestPointerLock(); return; }
  shoot();
}
canvas.addEventListener('mousedown', lockOrShoot);
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  P.heading = (P.heading + e.movementX * 0.1 + 360) % 360; P.pitch = Math.max(-1.2, Math.min(1.2, P.pitch - e.movementY * 0.0025));
});
let tx = 0, ty = 0;
canvas.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
canvas.addEventListener('touchmove', (e) => { const t = e.touches[0]; P.heading = (P.heading + (t.clientX - tx) * 0.2 + 360) % 360; P.pitch = Math.max(-1.2, Math.min(1.2, P.pitch - (t.clientY - ty) * 0.004)); tx = t.clientX; ty = t.clientY; }, { passive: true });
addEventListener('keydown', (e) => {
  if (!started) return;
  if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') { $('ginput').hidden = true; gchatOpen = false; if (chatNpc) closeChat(); e.target.blur(); } return; }
  keys[e.code] = true;
  if (e.code === 'Enter') { gchatOpen = true; document.exitPointerLock(); $('ginput').hidden = false; $('ginput').focus(); e.preventDefault(); }
  else if (e.code === 'KeyE') interact();
  else if (e.code === 'KeyR') reload();
  else if (e.code === 'KeyF') toggleCar();
  else if (e.code === 'KeyM') { if (worldMap && !$('worldmap').hidden) worldMap.close(); else worldMap?.open(); }
  else if (e.code === 'KeyH') sfx.honk();
  else if (e.code === 'KeyQ') hop();
  else if (e.code === 'Digit1') setWeapon('pistol'); else if (e.code === 'Digit2') setWeapon('shotgun'); else if (e.code === 'Digit3') setWeapon('rifle');
  else if (e.code === 'BracketLeft' || e.code === 'BracketRight') { camH = Math.max(0.8, Math.min(4, camH + (e.code === 'BracketRight' ? 0.1 : -0.1))); localStorage.setItem('sw_camh', camH); msg(`Ground height ${camH.toFixed(1)} m`, 800); }
  else if (e.code === 'Escape') { if (shopOpen) closeShop(); if (chatNpc) closeChat(); }
});
addEventListener('keyup', (e) => (keys[e.code] = false));
$('ginput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const t = $('ginput').value.trim(); if (t) net.send({ t: 'chat', text: t }); $('ginput').value = ''; $('ginput').hidden = true; gchatOpen = false; $('ginput').blur(); }
});
function toggleCar() {
  if (P.dead) return;
  if (P.car) {
    const owned = cars.find((c) => c.id === P.vehicleId);
    if (owned) { const exit = offsetBy(P.lat, P.lon, (P.heading + 90) % 360, 2.4); owned.lat = exit.lat; owned.lon = exit.lon; }
    P.car = false; P.vehicleType = ''; P.vehicleId = null;
    $('dash').hidden = true; $('vehiclelabel').textContent = ''; sfx.engine(null);
    msg('You left the vehicle.', 1200); return;
  }
  const nearby = cars.filter((c) => !c.stolen && c.sprite.visible && distM(P, c) <= CFG.VEHICLE_INTERACT_RANGE).sort((a, b) => distM(P, a) - distM(P, b))[0];
  if (!nearby) { msg('No available vehicle in range. Approach any visible car and press F.', 1600); return; }
  nearby.stolen = true; P.car = true; P.vehicleType = nearby.type; P.vehicleId = nearby.id; P.lat = nearby.lat; P.lon = nearby.lon;
  $('dash').hidden = false; $('vehiclelabel').textContent = `· ${nearby.type.toUpperCase()}`;
  if (nearby.type === 'police') { P.wanted = Math.min(5, P.wanted + 2); P.wantedT = 35; msg('Police vehicle stolen. Wanted level increased!', 2600); }
  else if (nearby.type === 'military') { P.wanted = Math.min(5, P.wanted + 3); P.wantedT = 45; msg('Military vehicle stolen. Restricted-area response triggered!', 2800); }
  else { P.wanted = Math.min(5, P.wanted + 1); P.wantedT = 25; msg('Civilian vehicle stolen. Wanted level increased.', 2200); }
  sfx.engine(0.3);
}
async function hop() {
  const p = offsetBy(P.lat, P.lon, rnd(0, 360), rnd(90, 180));
  P.lat = p.lat; P.lon = p.lon; await world3d.load(P.lat, P.lon, true);
  msg('Moved to another block.', 900);
}
// touch buttons
const tmap = { fwd: 'fwd', back: 'back', left: 'left', right: 'right' };
document.querySelectorAll('#touch button').forEach((b) => {
  const k = b.dataset.k;
  const down = (e) => { e.preventDefault(); if (k === 'fwd' || k === 'back' || k === 'left' || k === 'right' || k === 'sprint') touchKeys[k] = true; else if (k === 'shoot') shoot(); else if (k === 'talk' || k === 'interact') interact(); else if (k === 'reload') reload(); else if (k === 'car') toggleCar(); else if (k === 'map') worldMap?.open(); };
  const up = (e) => { e.preventDefault(); touchKeys[k] = false; };
  b.addEventListener('touchstart', down, { passive: false }); b.addEventListener('touchend', up, { passive: false });
});

// ---------- environment ----------
function applyTint() {
  const q = new URLSearchParams(location.search), h = q.has('hour') ? +q.get('hour') : new Date().getHours();
  const t = h >= 22 || h < 5 ? 'rgb(25,35,90)' : h < 7 ? 'rgb(255,200,150)' : h < 17 ? 'rgb(255,255,255)' : h < 19 ? 'rgb(255,200,160)' : 'rgb(80,100,170)';
  $('tint').style.background = t;
}
function startImage() {
  const near = images.map((i) => ({ i, d: distM(cfg.start, i) })).sort((a, b) => a.d - b.d);
  return near.length ? (near.find((x) => x.i.pano && x.d < 40) || near[0]).i : null;
}

// ---------- HUD + main loop ----------
function hud() {
  $('hpbar').style.width = Math.max(0, P.hp) + '%'; $('armbar').style.width = P.armor + '%';
  $('money').textContent = P.money; $('stars').textContent = '★'.repeat(P.wanted);
  const A = P.ammo[P.weapon]; $('weapon').textContent = P.weapon.toUpperCase(); $('ammo').textContent = `${A.mag}/${A.res}` + (reloading ? ' …' : '');
  if (M.cur) {
    let extra = '';
    if (M.target) { const rel = (bearing(P, M.target) - P.heading + 360) % 360; extra = ` — ${Math.round(distM(P, M.target))} m ${'↑↗→↘↓↙←↖'[Math.round(rel / 45) % 8]}`; }
    else if (M.cur.type === 'bounty') extra = ` (${M.cur.left} left)`;
    $('mission').textContent = (M.cur.title ? M.cur.title + ': ' : '') + M.cur.text + (M.cur.type === 'story' ? ` (${M.index + 1}/${M.stops.length})` : '') + extra;
  }
  $('dash').hidden = !P.car; $('vehiclelabel').textContent = P.car ? `· ${P.vehicleType.toUpperCase()}` : ''; $('kmh').textContent = P.car ? Math.round(Math.abs(currentMoveSpeed) * 3.6) : 0;
}
let last = performance.now(), miniT = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (fade) { fade.t += dt / 0.22; fade.mesh.material.opacity = Math.min(1, fade.t); if (fade.t >= 1) finishFade(); }
  // camera
  // Fixed field of view: forward movement is never represented as camera zoom.
  if (flat()) {
    const dlt = ((P.heading - current.compass + 540) % 360) - 180;
    if (Math.abs(dlt) > 14) P.heading = (current.compass + Math.sign(dlt) * 14 + 360) % 360;
    P.pitch = Math.max(-0.12, Math.min(0.12, P.pitch));
  }
  camera.rotation.y = -rad(P.heading); camera.rotation.x = P.pitch;
  if (started) {
    // Continuous movement in geographic world coordinates; photos do not control movement.
    const fwd = keys.KeyW || keys.ArrowUp || touchKeys.fwd;
    const back = keys.KeyS || keys.ArrowDown || touchKeys.back;
    const steering = (keys.KeyD || keys.ArrowRight || touchKeys.right ? 1 : 0) -
      (keys.KeyA || keys.ArrowLeft || touchKeys.left ? 1 : 0);
    if (steering) P.heading = (P.heading + steering * (P.car ? CFG.STEER_RATE : 125) * dt + 360) % 360;
    const active = started && !P.dead && !shopOpen && !chatNpc && !gchatOpen;
    if (active && (fwd || back)) {
      const speed = P.car ? CFG.DRIVE_SPEED : (keys.ShiftLeft || keys.ShiftRight || touchKeys.sprint ? CFG.RUN_SPEED : CFG.WALK_SPEED);
      currentMoveSpeed = speed * (back ? -1 : 1);
      const travel = currentMoveSpeed * dt;
      const travelBearing = back ? (P.heading + 180) % 360 : P.heading;
      const radius = P.car ? 1.75 : 0.35;
      // Substep fast vehicle movement so a frame cannot skip through a narrow building.
      // Roads guide traffic; they do not fence the player in. Open yards and lawns remain drivable.
      const steps = Math.max(1, Math.ceil(Math.abs(travel) / 0.55));
      for (let step = 0; step < steps; step++) {
        const next = offsetBy(P.lat, P.lon, travelBearing, travel / steps);
        if (!world3d.canOccupy(next.lat, next.lon, radius)) {
          currentMoveSpeed = 0;
          break;
        }
        P.lat = next.lat; P.lon = next.lon;
      }
    } else currentMoveSpeed = 0;
    world3d.update(P.lat, P.lon);
    if (P.car) sfx.engine(Math.min(1, Math.abs(currentMoveSpeed) / CFG.DRIVE_SPEED));
    // auto fire for rifle
    if (WP[P.weapon].auto && mouseDown && document.pointerLockElement === canvas) shoot();
    // actors
    updateActors(dt); updateCars(dt); updateOthers();
    placeSprite(shopSprite, cfg.start.lat, cfg.start.lon, 1.2);
    if (M.target) { placeSprite(targetSprite, M.target.lat, M.target.lon, 1.2); checkMission(); }
    // wanted / cops
    if (P.wanted > 0) {
      P.wantedT -= dt; if (P.wantedT <= 0) { P.wanted--; P.wantedT = 20; }
      copT -= dt; const cops = actors.filter((a) => a.kind === 'cop' && a.alive).length;
      if (copT <= 0 && cops < P.wanted + 1) { copT = Math.max(3, 9 - P.wanted * 1.5); const p = offsetBy(P.lat, P.lon, rnd(0, 360), rnd(32, 44)); spawn('cop', p.lat, p.lon, { name: 'Officer', persona: 'a police officer' }); }
    }
    sfx.siren(P.wanted > 0, t / 1000);
    miniT += dt; if (miniT > 0.1) { miniT = 0; drawMini(); hud(); }
  }
  renderPipeline.update(P.lat, P.lon, t / 1000, new Date());
  renderer.render(scene, camera);
}
let mouseDown = false;
addEventListener('mousedown', () => (mouseDown = true)); addEventListener('mouseup', () => (mouseDown = false));

// ---------- boot ----------
(async () => {
  try {
    cfg = await (await fetch('/api/config')).json();
    storyMissions = (await fetch('/api/missions').then((r) => r.ok ? r.json() : ({ missions: [] })).catch(() => ({ missions: [] }))).missions || [];
    $('tsub').textContent = 'Starting at ' + cfg.start.name;
    $('faceLink').hidden = !cfg.uploads;
    faces = (await (await fetch('/api/faces')).json()).faces;
    const q = new URLSearchParams(location.search);
    if (q.has('lat') && q.has('lon')) cfg.start = { ...cfg.start, lat: +q.get('lat'), lon: +q.get('lon'), name: 'custom start' };
    P.lat = cfg.start.lat; P.lon = cfg.start.lon; applyTint();
    if (cfg.hasMapillary) await fetchImages(cfg.start.lat, cfg.start.lon).catch(() => {});
    world3d.load(P.lat, P.lon, true).then(() => {
      if (started && cars.length < 2) { spawnCar(); spawnCar(); }
    }).catch(() => {});
    $('attr').textContent = '3D road/building data: © OpenStreetMap contributors';
    $('pname').value = P.name; $('play').disabled = false; $('play').textContent = 'PLAY';
    if ('ontouchstart' in window) $('touch').hidden = false;
  } catch (e) { $('play').textContent = 'Error: ' + e.message; }
})();
$('play').onclick = async () => {
  P.name = ($('pname').value || 'Visitor').slice(0, 16); sfx.init(); $('play').disabled = true;
  current = null; setupShop(); ensureActors({ lat: P.lat, lon: P.lon });
  if (world3d.origin) { spawnCar(); spawnCar(); }
  net.connect(); refreshWorld();
  worldMap = new WorldMap($('worldmap'), { info: () => ({ start: cfg.start, player: { lat: P.lat, lon: P.lon, h: P.heading }, others: [...others.values()], cars: cars.map((c) => ({ lat: c.lat, lon: c.lon, type: c.type, stolen: c.stolen })), target: M.target }), travel: async (lat, lon) => {
    P.lat = lat; P.lon = lon; current = null;
    await world3d.load(lat, lon, true);
    if (cfg.hasMapillary) fetchImages(lat, lon).catch(() => {});
    ensureActors({ lat, lon }); refreshWorld(); msg('Moved to the selected world location.', 1800);
    return true;
  } });
  $('mapopen').hidden = false; $('mapopen').onclick = () => worldMap?.open();
  $('title').hidden = true; started = true; newMission(true);
  msg(`Welcome to ${cfg.start.name.split(',')[0]}. WASD to move and steer. Press F to take any visible car. Driving is faster than walking.`, 5000);
  if (!('ontouchstart' in window)) canvas.requestPointerLock();
};
$('faceLink').onclick = (e) => { e.preventDefault(); $('facebox').hidden = !$('facebox').hidden; };
$('facesend').onclick = async () => {
  const f = $('facefile').files[0], out = $('facemsg'); if (!f) return (out.textContent = 'Choose a photo first.');
  const data = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
  const j = await fetch('/api/faces/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: data, name: $('pname').value, consent: $('c1').checked, adult: $('c2').checked }) }).then((r) => r.json()).catch(() => ({ error: 'Failed' }));
  out.textContent = j.message || j.error;
};
requestAnimationFrame(loop);
