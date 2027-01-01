// Road Star: arcade monster trucks with real suspension, a flying electric car, and seven different challenges.
import * as THREE from 'three';
import {
  $, clamp, lerp, damp, rand, ordinal, fmtTime, isTouch, setupRenderer, Sound, keys, down, bindTouch,
  Particles, store, banner, skyDome, starField, wireChrome, fitRows, Portal, onPortal, coach, wireSettings, dailyGoal,
} from '../shared.js';
import { OPTIONS, lookFor, setCustom, resetCustom, randomCustom, artUV, artTexture, numberTexture, lockOf, openPart, unlockedBetween } from './custom.js';
import { updateCrowd, setNight, addPeople, addWavers, thinCrowd, fullCrowd, clearCrowd } from './crowd.js';
import { ART, loadModels, repaint as repaintKit, has } from './models.js';
import { loadSfx, loadMusic, silence } from './sfx.js';
import { LEVELS, STAR_TIMES, SKINS, buildRoute, rng } from './levels.js';

/* ---------------- data ---------------- */
const G = 24, RW = 1.25, REST = 0.75, MAXC = 1.15;   // gravity, wheel radius, suspension travel
const SPRING = 68, DAMP = 11;
const MOUNTS = [[-1.45, -0.1, -2], [1.45, -0.1, -2], [-1.45, -0.1, 2], [1.45, -0.1, 2]];
const ROOF = [[-1.1, 1.9, -1], [1.1, 1.9, -1], [-1.1, 1.9, 1.6], [1.1, 1.9, 1.6], [0, 0.8, -2.8], [0, 0.9, 2.8]];
const KMH = 3.6;
const SIZE = 840, CELLS = 168, CELL = SIZE / CELLS;

const TRUCKS = [
  { name: 'Boulder', note: 'balanced bruiser', color: 0xff4a1c, trim: 0xffd23c, vmax: 56, acc: 30, spin: 1, smash: 1.15 },
  { name: 'Dust Devil', note: 'top speed', color: 0x1fa2ff, trim: 0xffffff, vmax: 61, acc: 28, spin: 0.9, smash: 1 },
  { name: 'Grasshopper', note: 'flips and big air', color: 0x53c41a, trim: 0x10240a, vmax: 54, acc: 33, spin: 1.35, smash: 1 },
];
const RIVALS = [
  { name: 'Mudslinger', color: 0x8e44ff, trim: 0xffe14d, art: 'camo', num: '13', vmax: 56, acc: 30, spin: 1, smash: 1 },
  { name: 'Tin Tornado', color: 0xf2c200, trim: 0x222222, art: 'checker', num: '8', vmax: 56, acc: 30, spin: 1, smash: 1 },
  { name: 'Red Rocket', color: 0xd91e3a, trim: 0xffffff, art: 'stars', num: '77', vmax: 56, acc: 30, spin: 1, smash: 1 },
];
const BOSS = { name: 'GOLIATH', color: 0x17171d, trim: 0xff2a1a, art: 'flames', glow: 0xff2a1a, topper: 'horns', vmax: 59, acc: 31, spin: 1, smash: 1.5, scale: 1.22 };

const DAY = { sky: [[0, '#1f6fc9'], [0.36, '#7fc0ee'], [0.5, '#ffe6bd'], [0.505, '#c58a55'], [1, '#8a5a38']], fog: 0xf0cfa4, hemi: [0xcfe6ff, 0xb98253, 1.5], sun: [0xfff0d0, 3.0], sunPos: [90, 130, 60], sand: 0xd9a066, dirt: 0x8a5a35, rock: 0xa85f3a };
const DUSK = { sky: [[0, '#2a1a5e'], [0.3, '#8b3a7a'], [0.44, '#f0704a'], [0.5, '#ffc46b'], [0.505, '#8a4a34'], [1, '#4a2620']], fog: 0xe08a5c, hemi: [0xffd0b0, 0x9a6258, 1.9], sun: [0xffa060, 2.8], sunPos: [-120, 60, -60], sand: 0xd69464, dirt: 0x9c6444, rock: 0x8c4632 };
const NIGHT = { sky: [[0, '#02040f'], [0.35, '#0a1436'], [0.5, '#2c3d74'], [0.505, '#10131f'], [1, '#05060c']], fog: 0x1a2548, hemi: [0x7f9cff, 0x2a2430, 1.0], sun: [0xb8ccff, 1.5], sunPos: [-80, 130, 60], sand: 0x8a7a78, dirt: 0x4c3c3a, rock: 0x5e4a52, night: true };

const CIRCUIT_A = [[0, 0, 0], [130, 0, 0], [235, 3, -35], [300, 8, 50], [255, 5, 140], [130, 0, 150], [60, 0, 215], [-60, 3, 235], [-210, 7, 215], [-270, 4, 110], [-215, 0, 20], [-110, 0, 0]];
const CIRCUIT_B = [[0, 0, 0], [120, 0, 15], [230, 6, -30], [285, 10, -130], [190, 6, -210], [70, 0, -165], [-40, 0, -210], [-160, 5, -255], [-265, 9, -170], [-205, 4, -70], [-250, 0, 35], [-130, 0, 45]];
const WILD = [[0, 0, 0], [110, 3, -60], [230, 9, -20], [265, 14, 100], [150, 6, 165], [40, 2, 100], [-70, 7, 190], [-210, 14, 190], [-265, 8, 60], [-180, 2, -40], [-230, 9, -160], [-90, 12, -220], [60, 5, -190], [40, 0, -100], [-60, 0, -60]];

const CHALS = [
  { id: 'race', name: 'Canyon Race', note: '3 laps vs 3 rivals', theme: DAY, map: 'track', pts: CIRCUIT_A, laps: 3, goal: 'Finish first! Nitro on the straights.' },
  { id: 'crush', name: 'Car Crush', note: 'smash it all · 60 s', theme: DUSK, map: 'arena', time: 60, stars: [4000, 9000, 16000], goal: 'Crush cars fast to build a combo.' },
  { id: 'air', name: 'Big Air Show', note: 'flips and rolls · 75 s', theme: DAY, map: 'arena', time: 75, stars: [4000, 10000, 18000], goal: 'Hit ramps. Hold brake in the air to backflip.' },
  { id: 'dash', name: 'Wild Dash', note: '18 gates, no road', theme: DUSK, map: 'wild', pts: WILD, gates: 18, time: 120, stars: [80, 63, 52], goal: 'Follow the arrow through every gate.' },
  { id: 'jump', name: 'Mega Jump', note: 'longest jump · 3 tries', theme: DAY, map: 'jump', stars: [130, 180, 210], goal: 'Full speed! Time your nitro for the ramp.' },
  { id: 'boss', name: 'Boss Duel', note: '1 vs 1 at night', theme: NIGHT, map: 'track', pts: CIRCUIT_B, laps: 3, goal: 'Beat GOLIATH, the undefeated giant.' },
  { id: 'sky', name: 'Sky Rush', note: 'fly the Volt Star · 20 rings', theme: DAY, map: 'sky', hoops: 20, time: 120, stars: [60, 46, 38], goal: 'Take off and fly through every ring!' },
];
// Sky Rush flight line (x, height, z): the rings are spread evenly along it.
const SKYP = [[0, 20, 235], [0, 30, 120], [50, 44, 25], [145, 56, -45], [245, 48, -30], [292, 36, 70], [250, 62, 170], [150, 78, 225], [45, 52, 150], [-60, 36, 40], [-165, 56, -40], [-262, 46, 35], [-285, 66, 165], [-190, 82, 245], [-95, 46, 290]];
const VOLT = { name: 'Volt Star', color: 0xf2f5fa, trim: 0x19d3ff };
const THEMES = { day: DAY, dusk: DUSK, night: NIGHT }, RING = 0x19d3ff, RING_BOOST = 0xff3fd0, RING_NEXT = 0xffc21c;

/* ---------------- scene ---------------- */
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2600);
const gfx = setupRenderer($('c'), scene, camera, { bloomStrength: 0.28, bloomRadius: 0.4, bloomThreshold: 0.95, exposure: 0.95, onLow: () => { sun.castShadow = false; thinCrowd(); }, onHigh: () => { sun.castShadow = shadows; fullCrowd(); } });
wireSettings(gfx);
gfx.renderer.toneMapping = THREE.NeutralToneMapping; // keeps the kit colours clean (ACES washes them orange)
scene.environmentIntensity = 0.35;
const shadows = !isTouch;
gfx.renderer.shadowMap.enabled = shadows;
gfx.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const sparks = new Particles(scene, 500, 0.6);
const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.castShadow = shadows;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 10, far: 360 });
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.06;
scene.add(hemi, sun, sun.target);

const bright = (c, k) => new THREE.Color(c).multiplyScalar(k);
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Soft dust that fades out (the shared particles are additive glow, wrong for daylight).
class Dust {
  constructor(max) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3).fill(-9999);
    this.col = new Float32Array(max * 4);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.full = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    const map = canvasTex(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); });
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 4.2, map, vertexColors: true, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, color, life = 0.9, alpha = 0.4) {
    const i = this.n++ % this.max;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.col.set([color.r, color.g, color.b, alpha], i * 4);
    this.life[i] = this.full[i] = life;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -9999; continue; }
      this.life[i] -= dt;
      for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt; this.vel[i * 3 + k] *= 1 - 1.5 * dt; }
      this.col[i * 4 + 3] *= 1 - Math.min(1, dt / Math.max(0.05, this.life[i] + dt));
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
const dust = new Dust(420);

/* ---------------- ground: height grid + ramps ---------------- */
let M = null;       // current map
let world = null;   // its scene group
const noise = (x, z) => Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.018) * 3.2 + Math.sin(x * 0.047 + z * 0.031) * 1.5 + Math.sin(z * 0.06 - x * 0.013) * 0.9;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Ramp height and slope at distance u along it. "kick" ends in a drop, "table" has a flat top and a way down.
function rampProfile(r, u) {
  if (u < 0 || u > r.len) return null;
  if (u <= r.up) { const t = u / r.up; return [r.h * Math.pow(t, r.pow), (r.h * r.pow * Math.pow(t, r.pow - 1)) / r.up]; }
  if (r.kind === 'kick') return null;
  if (u <= r.up + r.top) return [r.h, 0];
  const t = (r.len - u) / r.up;
  return [r.h * Math.pow(t, r.pow), (-r.h * r.pow * Math.pow(t, r.pow - 1)) / r.up];
}
const gOut = { h: 0, x: 0, y: 1, z: 0, ramp: null };
function ground(x, z) {
  const gx = clamp((x + SIZE / 2) / CELL, 0, CELLS - 0.001), gz = clamp((z + SIZE / 2) / CELL, 0, CELLS - 0.001);
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, W = CELLS + 1, H = M.H;
  const a = H[j * W + i], b = H[j * W + i + 1], c = H[(j + 1) * W + i], d = H[(j + 1) * W + i + 1];
  // same two triangles the mesh draws
  let h, sx, sz;
  if (fx + fz <= 1) { sx = b - a; sz = c - a; h = a + sx * fx + sz * fz; } else { sx = d - c; sz = d - b; h = d - sx * (1 - fx) - sz * (1 - fz); }
  sx /= CELL; sz /= CELL;
  gOut.ramp = null;
  for (const r of M.ramps) {
    const dx = x - r.x, dz = z - r.z;
    const v = dx * r.rx + dz * r.rz;
    if (Math.abs(v) > r.w / 2) continue;
    const p = rampProfile(r, dx * r.fx + dz * r.fz);
    if (!p) continue;
    h += p[0]; sx += p[1] * r.fx; sz += p[1] * r.fz; gOut.ramp = r;
  }
  const l = Math.hypot(sx, 1, sz);
  gOut.h = h; gOut.x = -sx / l; gOut.y = 1 / l; gOut.z = -sz / l;
  return gOut;
}
const heightAt = (x, z) => ground(x, z).h;

function addRamp(kind, x, z, heading, up, h, w, top = 0, pow = 1.5) {
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const r = { kind, x, z, fx, fz, rx: -fz, rz: fx, up, h, w, top, pow, len: kind === 'kick' ? up : up * 2 + top, heading };
  M.ramps.push(r);
  return r;
}
let woodTex = null;
function drawRamp(r) {
  woodTex ||= canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c9772e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#b96a26' : '#d5853a'; g.fillRect(0, i * 32, w, 30); g.fillStyle = '#6b3a12'; g.fillRect(0, i * 32 + 30, w, 2); }
    g.fillStyle = '#fff3d0'; for (let k = 0; k < 2; k++) { const y = 30 + k * 128; g.beginPath(); g.moveTo(58, y + 62); g.lineTo(128, y); g.lineTo(198, y + 62); g.lineTo(198, y + 88); g.lineTo(128, y + 28); g.lineTo(58, y + 88); g.fill(); }
  }, true);
  const n = Math.ceil(r.len / 1.2), pos = [], uv = [], idx = [], sp = [], si = [];
  const P = (u, v) => [r.x + r.fx * u + r.rx * v, r.z + r.fz * u + r.rz * v];
  for (let i = 0; i <= n; i++) {
    const u = Math.min(r.len - 1e-3, (i / n) * r.len + 1e-3);
    for (const s of [-1, 1]) {
      const [x, z] = P(u, s * (r.w / 2 - 1e-3)), h = heightAt(x, z) + 0.03, b = h - rampProfile(r, u)[0] - 0.6;
      pos.push(x, h, z); uv.push(s < 0 ? 0 : 1, u / 12);
      sp.push(x, h, z, x, b, z);
    }
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); for (const o of [0, 2]) { const q = i * 4 + o; si.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); } }
  }
  const e = n * 4; si.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); // closing face at the lip
  const mk = (p, ix, mat, t) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (t) g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = shadows; world.add(o); };
  mk(pos, idx, new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8, side: THREE.DoubleSide }), uv);
  mk(sp, si, new THREE.MeshStandardMaterial({ color: 0x5c3414, roughness: 0.9, side: THREE.DoubleSide }));
}

/* ---------------- map building ---------------- */
function buildPath(pts) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'centripetal');
  const N = Math.round(curve.getLength() / 2), P = curve.getSpacedPoints(N); P.pop();
  const H = [], R = [], K = [];
  for (let i = 0; i < N; i++) {
    const a = P[(i - 1 + N) % N], b = P[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z);
    const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
    H.push(Math.atan2(-tx, -tz)); R.push([-tz, tx]);
  }
  for (let i = 0; i < N; i++) K.push(Math.abs(wrap(H[(i + 5) % N] - H[i])));
  return { P, H, R, K, N };
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Free what a map or a vehicle made for itself (geometry, materials, canvas textures); the shared kit models stay.
const KEEP = new Set();
function keepArt() { for (const a of Object.values(ART)) { if (!a) continue; KEEP.add(a.geo); KEEP.add(a.mat); if (a.map) KEEP.add(a.map); a.wheels?.forEach((w) => KEEP.add(w.geo)); } }
function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry && !KEEP.has(o.geometry)) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
    for (const m of [].concat(o.material || [])) {
      if (KEEP.has(m)) continue;
      for (const k of ['map', 'emissiveMap', 'alphaMap']) if (m[k] && !KEEP.has(m[k])) m[k].dispose();
      m.dispose();
    }
  });
}
function buildMap(ch) {
  if (world) { scene.remove(world); disposeTree(world); }
  world = new THREE.Group();
  scene.add(world);
  const th = ch.theme;
  M = { ch, H: new Float32Array((CELLS + 1) ** 2), ramps: [], path: ch.pts ? buildPath(ch.pts) : null, props: [], rings: [], gates: [], knock: [], cans: [], people: [], balloons: [], hoops: [], spires: [], arches: [] };
  setNight(th.night); clearCrowd();
  scene.fog = new THREE.Fog(th.fog, 160, 900);
  hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2];
  sun.color.set(th.sun[0]); sun.intensity = th.sun[1];

  // Height grid
  const W = CELLS + 1, road = new Float32Array(W * W), path = M.path;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, rr = Math.hypot(x, z);
    let h = noise(x, z), rd = 0;
    if (path) {
      let bd = Infinity, bk = 0;
      for (let k = 0; k < path.N; k += 2) { const p = path.P[k], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; bk = k; } }
      const d = Math.sqrt(bd), y = path.P[bk].y;
      if (ch.map === 'track') { h = lerp(y, y + h * 1.3 + 1.5, smooth(15, 60, d)); rd = 1 - smooth(12, 17, d); } else h = y * 0.9 + h * 1.15;
      h += smooth(70, 170, d) * 16;
    } else if (ch.map === 'sky') {
      const run = smooth(110, 165, z) * (1 - smooth(22, 80, Math.abs(x)));
      h = (h * 1.4 + (Math.sin(x * 0.012 + 0.5) * Math.cos(z * 0.01) + 1) * 10) * (1 - run); rd = smooth(140, 160, z) * (1 - smooth(12, 16, Math.abs(x)));
    } else if (ch.map === 'arena') {
      h = h * 0.12 + smooth(150, 200, rr) * 34 + smooth(200, 330, rr) * 20; rd = 1 - smooth(120, 150, rr);
    } else {
      h = h * smooth(34, 90, Math.abs(x)) * 1.6 + smooth(60, 160, Math.abs(x)) * 20; rd = 1 - smooth(18, 26, Math.abs(x));
    }
    h += smooth(SIZE * 0.42, SIZE * 0.5, Math.max(Math.abs(x), Math.abs(z))) * 30;
    M.H[j * W + i] = h; road[j * W + i] = rd;
  }
  layout(ch);
  drawTerrain(th, road);
  M.ramps.forEach(drawRamp);
  drawRoad(ch, th);
  scenery(ch, th);
}

function drawTerrain(th, road) {
  const W = CELLS + 1, pos = new Float32Array(W * W * 3), col = new Float32Array(W * W * 3), uv = new Float32Array(W * W * 2), idx = [];
  const sand = new THREE.Color(th.sand), dirt = new THREE.Color(th.dirt), rock = new THREE.Color(th.rock), c = new THREE.Color();
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2;
    pos.set([x, M.H[k], z], k * 3); uv.set([x / 13, z / 13], k * 2);
    const sl = Math.hypot(M.H[j * W + Math.min(CELLS, i + 1)] - M.H[k], M.H[Math.min(CELLS, j + 1) * W + i] - M.H[k]) / CELL;
    const jit = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
    c.copy(sand).lerp(rock, clamp(sl * 2.2 - 0.25, 0, 1)).lerp(dirt, road[k] * 0.9).multiplyScalar(0.95 + 0.07 * (jit - Math.floor(jit)));
    col.set([c.r, c.g, c.b], k * 3);
    if (i < CELLS && j < CELLS) idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  m.receiveShadow = shadows;
  world.add(m);
}

// Painted road surface laid over the terrain: worn tarmac, wheel tracks, centre dashes and red/white curbs.
let roadTex = null;
function drawRoad(ch, th) {
  if (ch.map !== 'track' && ch.map !== 'jump' && ch.map !== 'sky') return;
  roadTex ||= canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#4b4f58'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { const v = 70 + Math.random() * 20; g.fillStyle = `rgba(${v},${v + 2},${v + 8},.18)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = '#f4f1ea'; g.fillRect(30, 0, 7, h); g.fillRect(w - 37, 0, 7, h);       // edge lines
    g.fillStyle = '#ffd23c'; g.fillRect(w / 2 - 5, 0, 10, h * 0.5);                      // centre dashes
    for (const x of [0, w - 22]) for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#f4f1ea' : '#e8401c'; g.fillRect(x, (k * h) / 8, 22, h / 8); }
  }, true);
  const rows = [], HW = 12.6, N = M.path?.N;
  if (ch.map === 'track') { const reps = Math.round(N / 8) / N; for (let i = 0; i <= N; i++) { const k = i % N; rows.push([M.path.P[k].x, M.path.P[k].z, ...M.path.R[k], i * reps]); } } else for (let z = 402; z >= (ch.map === 'sky' ? 140 : -330); z -= 2) rows.push([0, z, 1, 0, (402 - z) / 16]);
  const C = 12, pos = [], uv = [], idx = [], ramps = M.ramps;
  M.ramps = []; // lay the road on the bare ground, under the ramps
  rows.forEach(([x, z, rx, rz, v], i) => {
    for (let c = 0; c <= C; c++) { const o = (c / C - 0.5) * 2 * HW, px = x + rx * o, pz = z + rz * o; pos.push(px, heightAt(px, pz) + 0.07, pz); uv.push(c / C, v); }
    if (i < rows.length - 1) for (let c = 0; c < C; c++) { const a = i * (C + 1) + c, b = a + C + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  });
  M.ramps = ramps;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: roadTex, color: th.night ? 0xb8b8c8 : 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.receiveShadow = shadows; world.add(m);
}

// Straightest stretches of a circuit, for ramps and nitro cans.
function straights(path, count, before, after, gap) {
  const s = [];
  for (let i = 30; i < path.N - 42; i += 3) { let k = 0; for (let j = -before; j <= after; j++) k += path.K[(i + j + path.N) % path.N]; s.push([k, i]); }
  s.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [, i] of s) { if (out.length >= count) break; if (out.every((o) => Math.min(Math.abs(o - i), path.N - Math.abs(o - i)) > gap)) out.push(i); }
  return out;
}
function layout(ch) {
  const path = M.path;
  if (ch.map === 'track') {
    for (const i of straights(path, 4, 8, 42, 70)) { const p = path.P[i]; addRamp('kick', p.x, p.z, path.H[i], 15, 2.7, 21, 0, 1.4); }
    for (let k = 0; k < 8; k++) { const i = Math.floor(((k + 0.5) / 8) * path.N), p = path.P[i], o = k % 2 ? 5 : -5; addCan(p.x + path.R[i][0] * o, p.z + path.R[i][1] * o); }
    // a few wrecks on the edges to crush on the way
    for (let k = 0; k < 10; k++) { const i = Math.floor(((k + 0.2) / 10) * path.N), p = path.P[i], o = (k % 2 ? 1 : -1) * 9.5; addProp('car', p.x + path.R[i][0] * o, p.z + path.R[i][1] * o, path.H[i] + 0.4); }
  } else if (ch.id === 'crush') {
    addRamp('table', 0, 55, 0, 13, 3.4, 13, 8); addRamp('kick', -78, 46, -0.75, 13, 3, 12); addRamp('kick', 78, 46, 0.75, 13, 3, 12);
    const row = (x, z, a, n, type = 'car') => { for (let i = 0; i < n; i++) addProp(type, x - Math.sin(a) * i * 5.4, z - Math.cos(a) * i * 5.4, a + (type === 'bus' ? Math.PI / 2 : Math.PI / 2 + rand(-0.15, 0.15))); };
    row(0, 98, 0, 4); row(0, 2, 0, 5); row(-55, 22, -0.75, 4); row(55, 22, 0.75, 4);
    row(-95, -20, 0, 5); row(95, -20, 0, 5); row(-40, -70, 1.57, 4); row(62, -70, 1.57, 4);
    row(0, -96, 0, 3, 'bus'); row(-75, 92, 0.8, 3); row(75, 92, -0.8, 3);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + 0.3; addProp('barrel', Math.cos(a) * 66, Math.sin(a) * 66, 0); }
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.8; addCan(Math.cos(a) * 118, Math.sin(a) * 118); }
  } else if (ch.id === 'air') {
    addRamp('table', 0, 62, 0, 17, 6.5, 16, 10, 1.7); addRamp('table', -18, 0, Math.PI / 2, 15, 5, 14, 8, 1.6); addRamp('table', 62, 0, Math.PI / 2 + Math.PI, 15, 5, 14, 8, 1.6);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.5, d = 96; addRamp('kick', Math.cos(a) * d, Math.sin(a) * d, Math.atan2(Math.cos(a), Math.sin(a)), 15, 5.2, 13, 0, 1.7); }
    for (const r of M.ramps) { const u = r.kind === 'kick' ? r.up + 20 : r.up + 16; M.rings.push({ x: r.x + r.fx * u, z: r.z + r.fz * u, y: r.h + 8, a: r.heading, t: 0 }); }
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; addCan(Math.cos(a) * 125, Math.sin(a) * 125); }
  } else if (ch.map === 'wild') {
    for (let k = 0; k < ch.gates; k++) {
      const i = Math.floor(((k + 1) / ch.gates) * (path.N - 12)), p = path.P[i], o = k === ch.gates - 1 ? 0 : [0, 17, -17, 9, -12][k % 5];
      M.gates.push({ x: p.x + path.R[i][0] * o, z: p.z + path.R[i][1] * o, a: path.H[i] });
    }
    for (const i of straights(path, 5, 6, 30, 60)) { const p = path.P[i]; addRamp('kick', p.x, p.z, path.H[i], 13, 2.8, 12, 0, 1.4); }
    for (let k = 0; k < 9; k++) { const i = Math.floor(((k + 0.4) / 9) * path.N), p = path.P[i]; addCan(p.x, p.z); }
  } else if (ch.map === 'sky') {
    const L = ch.lvl, size = 7 * (L?.scale || 1);
    let line, R = Math.random;
    if (!L || L.classic) { // the original Sky Rush line
      const curve = new THREE.CatmullRomCurve3((L?.cut ? SKYP.slice(0, L.cut) : SKYP).map((p) => new THREE.Vector3(...p)), false, 'centripetal');
      for (let k = 0; k < ch.hoops; k++) {
        const u = k / (ch.hoops - 1), p = curve.getPointAt(u), n = curve.getTangentAt(u);
        p.y = clamp(p.y, heightAt(p.x, p.z) + 16, 150);
        M.hoops.push({ p, p0: p.clone(), n, k, size });
      }
      line = curve.getSpacedPoints(240);
      R = rng(4);
    } else {
      const route = buildRoute(L, heightAt);
      route.rings.forEach((r, k) => { const p = new V(r.x, r.y, r.z); M.hoops.push({ p, p0: p.clone(), n: new V(r.tx, r.ty, r.tz).normalize(), k, size: r.boost ? size * 1.2 : size, boost: r.boost, arch: r.arch, move: r.move }); });
      line = route.line; R = rng(L.seed * 31 + 5);
    }
    for (const h of M.hoops) { h.side = new V(h.n.z, 0, -h.n.x).normalize(); h.up = new V().crossVectors(h.side, h.n).normalize(); if (h.up.y < 0) h.up.negate(); }
    // rock arches to fly under: two pillars and a slab across the top
    M.arches = [];
    for (const h of M.hoops) if (h.arch) {
      const half = size + 8, top = h.p.y + size + 2;
      for (const s of [-1, 1]) { const x = h.p.x + h.side.x * half * s, z = h.p.z + h.side.z * half * s, y = heightAt(x, z) - 3; M.spires.push({ x, z, w: 4.2, h: top + 5 - y, y, pillar: true }); }
      M.arches.push({ h, p: h.p.clone(), side: h.side, n: new V(h.n.x, 0, h.n.z).normalize(), half: half + 4, yb: top, yt: top + 6 });
    }
    // rock spires to weave between, kept off the runway and clear of the flight line
    const rr = (a, b) => a + R() * (b - a);
    for (let t = 0; t < 900 && M.spires.length < 24 + M.arches.length * 2; t++) {
      const x = rr(-340, 340), z = rr(-340, 340), w = rr(7, 13);
      if (Math.abs(x) < 70 && z > 60) continue;
      if (line.some((q) => Math.hypot(q.x - x, q.z - z) < w + 34)) continue;
      if (M.spires.some((o) => Math.hypot(o.x - x, o.z - z) < o.w + w + 24)) continue;
      M.spires.push({ x, z, w, h: rr(50, 125), y: heightAt(x, z) - 3 });
    }
  } else { // jump strip: run-up heads towards -z
    const r = addRamp('kick', 0, 105, 0, 42, 15, 20, 0, 1.7);
    M.lip = r.z - r.up;
    for (let k = 0; k < 24; k++) addProp('bus', 0, M.lip - 12 - k * 5.2, Math.PI / 2);
    addCan(0, 270);
  }
}

/* ---------------- props ---------------- */
const CARS = [0xe74c3c, 0x3498db, 0xf1c40f, 0x9b59b6, 0x1abc9c, 0xecf0f1, 0xe67e22];
const boxGeo = new THREE.BoxGeometry(1, 1, 1), wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 18).rotateZ(Math.PI / 2);
const glassMat = new THREE.MeshStandardMaterial({ color: 0x16222e, roughness: 0.15, metalness: 0.6 }), tyreMat = new THREE.MeshStandardMaterial({ color: 0x191919, roughness: 0.95 });
let carGeo = null;
const paintMats = new Map();
const paintMat = (c) => { if (!paintMats.has(c)) paintMats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.25 })); return paintMats.get(c); };
function box(g, mat, w, h, d, x, y, z) { const m = new THREE.Mesh(boxGeo, mat); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = shadows; g.add(m); return m; }
const CAR_MODELS = ['sedan', 'taxi', 'suv', 'van', 'hatch'];
function addProp(type, x, z, a) { M.props.push({ type, x, z, a, done: false, sq: 1, model: CAR_MODELS[Math.floor(Math.random() * CAR_MODELS.length)] }); }
function addCan(x, z) { M.cans.push({ x, z, off: 0 }); }
const vehMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.2 }), vehCache = new Map();
// list of [geometry, colour, x, y, z, sx, sy, sz] -> one merged geometry with vertex colours
function bake(list) {
  return mergeGeos(list.map(([geo, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1]) => {
    const q = geo.clone().scale(sx, sy, sz).translate(x, y, z), n = q.attributes.position.count, col = new Float32Array(n * 3), cc = new THREE.Color(c);
    for (let i = 0; i < n; i++) { col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; }
    q.setAttribute('color', new THREE.BufferAttribute(col, 3)); return q;
  }));
}
const GLASS = 0x16222e, DARK = 0x24262b, TYRE = 0x191919, LAMP = 0xfff4d0, TAIL = 0xd8202a, CAP = 0xc8ccd2;
function carParts(c) {
  carGeo ||= {
    body: taper(extrude([[-2.0, 0.35], [-2.05, 0.82], [-1.25, 0.9], [-0.65, 1.4], [0.75, 1.4], [1.2, 0.9], [2.0, 0.85], [2.05, 0.4]], 1.7, 0.1, 2), 0.95, 0.18),
    glass: taper(extrude([[-1.33, 0.96], [-0.8, 1.36], [0.9, 1.36], [1.3, 0.96]], 1.9, 0.03, 1), 0.95, 0.18),
    cap: new THREE.CylinderGeometry(0.2, 0.2, 0.34, 10).rotateZ(Math.PI / 2),
  };
  const L = [[carGeo.body, c], [carGeo.glass, GLASS], [boxGeo, DARK, 0, 0.42, 2.12, 1.9, 0.18, 0.16], [boxGeo, DARK, 0, 0.42, -2.12, 1.9, 0.18, 0.16]];
  for (const s of [-1, 1]) L.push([boxGeo, LAMP, s * 0.6, 0.7, 2.17, 0.34, 0.14, 0.06], [boxGeo, TAIL, s * 0.6, 0.72, -2.17, 0.34, 0.14, 0.06]);
  for (const [wx, wz] of [[-0.9, -1.3], [0.9, -1.3], [-0.9, 1.3], [0.9, 1.3]]) L.push([wheelGeo, TYRE, wx, 0.38, wz], [carGeo.cap, CAP, wx, 0.38, wz]);
  return bake(L);
}
function busParts(c) {
  const L = [[boxGeo, c, 0, 1.6, 0, 2.6, 2.2, 10], [boxGeo, GLASS, 0, 2, 0, 2.66, 0.75, 9], [boxGeo, 0xfafafa, 0, 2.75, 0, 2.5, 0.12, 9.8],
    [boxGeo, DARK, 0, 1.28, 0, 2.64, 0.12, 9.9], [boxGeo, DARK, 0, 0.95, 0, 2.64, 0.08, 9.9], [boxGeo, GLASS, 0, 2.05, 5.0, 2.2, 0.95, 0.06],
    [boxGeo, DARK, 0, 0.6, 5.05, 2.7, 0.3, 0.2], [boxGeo, DARK, 0, 0.6, -5.05, 2.7, 0.3, 0.2]];
  for (let k = -4; k <= 4; k++) L.push([boxGeo, c, 0, 2, k * 1.1, 2.7, 0.78, 0.16]);
  for (const s of [-1, 1]) L.push([boxGeo, LAMP, s * 0.95, 1.0, 5.03, 0.35, 0.25, 0.06], [boxGeo, TAIL, s * 1.0, 1.0, -5.03, 0.3, 0.3, 0.06]);
  for (const wz of [-3.2, 3.2]) for (const wx of [-1.15, 1.15]) L.push([wheelGeo, TYRE, wx, 0.5, wz, 1.4, 1.4, 1.4]);
  return bake(L);
}
function drawProp(p) {
  const g = new THREE.Group();
  p.color = type2color(p);
  if (p.type === 'car' || p.type === 'bus') {
    // Each vehicle is baked into one vertex-coloured mesh (one draw call), cached per type and colour.
    const kit = p.type === 'bus' ? ART.bus : ART[p.model];
    let o;
    if (kit) { o = new THREE.Mesh(kit.geo, kit.mat); p.color = kit.paint ?? p.color; } else {
      const key = p.type + p.color;
      if (!vehCache.has(key)) vehCache.set(key, p.type === 'car' ? carParts(p.color) : busParts(p.color));
      o = new THREE.Mesh(vehCache.get(key), vehMat);
    }
    o.castShadow = shadows; o.receiveShadow = shadows; g.add(o);
    if (p.type === 'car') { p.r = 3.1; p.pts = 200; p.tall = 2.2; } else { p.r = 3.6; p.pts = 500; p.tall = 3; }
  } else {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.7, 14), paintMat(0xd92b1c)); b.position.y = 0.85; b.castShadow = shadows; g.add(b);
    box(g, paintMat(0xffd23c), 1.34, 0.3, 1.34, 0, 0.9, 0).scale.set(1, 0.28, 1);
    p.r = 2.5; p.pts = 300; p.tall = 2;
  }
  g.position.set(p.x, heightAt(p.x, p.z), p.z);
  g.rotation.y = p.a;
  world.add(g);
  p.g = g; p.y = g.position.y;
}
const type2color = (p) => (p.type === 'bus' ? 0xf5a800 : CARS[Math.floor(Math.random() * CARS.length)]);

// Flying wreckage
const DEB = 90;
const debris = new THREE.InstancedMesh(boxGeo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), DEB);
debris.frustumCulled = false; scene.add(debris);
const bits = Array.from({ length: DEB }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), e: new THREE.Euler(), w: new THREE.Vector3(), s: 0.3, t: 0 }));
let bitN = 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
for (let i = 0; i < DEB; i++) debris.setColorAt(i, _c.set(0xffffff));
function throwBits(x, y, z, color, n, v) {
  for (let k = 0; k < n; k++) {
    const i = bitN++ % DEB, b = bits[i];
    b.p.set(x + rand(-1, 1), y + rand(0.3, 1.5), z + rand(-1, 1)); b.v.set(rand(-9, 9) + v.x * 0.35, rand(6, 15), rand(-9, 9) + v.z * 0.35);
    b.w.set(rand(-9, 9), rand(-9, 9), rand(-9, 9)); b.s = rand(0.2, 0.65); b.t = 2.6;
    debris.setColorAt(i, _c.set(k % 3 ? color : 0x333333));
  }
  debris.instanceColor.needsUpdate = true;
}
function updateBits(dt) {
  bits.forEach((b, i) => {
    if (b.t > 0) {
      b.t -= dt; b.v.y -= G * dt; b.p.addScaledVector(b.v, dt);
      b.e.x += b.w.x * dt; b.e.y += b.w.y * dt; b.e.z += b.w.z * dt;
      const h = heightAt(b.p.x, b.p.z) + 0.15;
      if (b.p.y < h) { b.p.y = h; b.v.y = Math.abs(b.v.y) * 0.35; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.5); }
    }
    const s = b.t > 0 ? b.s * Math.min(1, b.t * 2) : 0;
    debris.setMatrixAt(i, _m.compose(b.p, _q.setFromEuler(b.e), _s.set(s, s * 0.35, s * 1.3)));
  });
  debris.instanceMatrix.needsUpdate = true;
}

/* ---------------- scenery ---------------- */
function scenery(ch, th) {
  M.sky = skyDome(world, th.sky, 1900);
  if (th.night) M.stars = starField(world, 900, 1700, 0.08);
  M.props.forEach(drawProp);
  const path = M.path, up = new THREE.Vector3(0, 1, 0);
  const nearPath = (x, z) => { if (!path) return ch.map === 'arena' ? Math.max(0, Math.hypot(x, z) - 150) : Math.max(0, Math.abs(x) - 18); let b = Infinity; for (let k = 0; k < path.N; k += 4) b = Math.min(b, (path.P[k].x - x) ** 2 + (path.P[k].z - z) ** 2); return Math.sqrt(b); };
  const scatter = (geo, mat, count, minD, maxR, scale, sink) => {
    const im = new THREE.InstancedMesh(geo, mat, count); let n = 0;
    for (let t = 0; t < count * 12 && n < count; t++) {
      const x = rand(-maxR, maxR), z = rand(-maxR, maxR);
      if (nearPath(x, z) < minD) continue;
      const s = scale();
      im.setMatrixAt(n++, _m.compose(new THREE.Vector3(x, heightAt(x, z) - sink * s[1], z), _q.setFromAxisAngle(up, rand(0, 6)), _s.set(...s)));
    }
    im.count = n; im.castShadow = shadows; world.add(im);
  };
  const rockMat = new THREE.MeshStandardMaterial({ color: th.rock, roughness: 0.95, flatShading: true });
  // layered mesas on the horizon
  const mesa = new THREE.LatheGeometry([[0, 1], [0.62, 1], [0.66, 0.8], [0.78, 0.74], [0.8, 0.5], [0.9, 0.42], [0.93, 0.2], [1.25, 0]].map((p) => new THREE.Vector2(...p)), 9);
  const ring = new THREE.InstancedMesh(mesa, new THREE.MeshLambertMaterial({ color: th.rock, flatShading: true, side: THREE.DoubleSide }), 26);
  for (let k = 0; k < 26; k++) { const a = (k / 26) * Math.PI * 2 + rand(-0.08, 0.08), d = rand(500, 680), w = rand(45, 100); ring.setMatrixAt(k, _m.compose(new THREE.Vector3(Math.cos(a) * d, 10, Math.sin(a) * d), _q.setFromAxisAngle(up, rand(0, 6)), _s.set(w, rand(70, 170), w))); }
  world.add(ring);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1900, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: th.sand }));
  floor.position.y = -14; world.add(floor);
  const minD = ch.map === 'track' ? 22 : ch.map === 'wild' ? 30 : 4;
  const kit = (k) => ART[k] && [ART[k].geo, ART[k].mat];
  if (has('rockA', 'rockB', 'rockC', 'cactusTall', 'cactusShort')) {
    // Kenney nature kit: boulders, pebbles, cacti and a few palms, all one instanced draw call per model
    for (const k of ['rockA', 'rockB', 'rockC']) scatter(...kit(k), 44, minD, 380, () => { const s = rand(2.5, 8); return [s, s * rand(0.7, 1.1), s]; }, 0.12);
    for (const k of ['pebbleA', 'pebbleB']) if (ART[k]) scatter(...kit(k), 40, minD * 0.6, 300, () => { const s = rand(0.8, 2); return [s, s, s]; }, 0.1);
    scatter(...kit('cactusTall'), isTouch ? 60 : 90, minD, 370, () => { const s = rand(5, 9); return [s, s, s]; }, 0.02);
    scatter(...kit('cactusShort'), isTouch ? 50 : 80, minD, 370, () => { const s = rand(3, 6); return [s, s, s]; }, 0.02);
    if (ART.palm && !th.night) { scatter(...kit('palm'), 14, minD + 6, 260, () => { const s = rand(9, 13); return [s, s, s]; }, 0); scatter(...kit('palmBend'), 10, minD + 6, 260, () => { const s = rand(8, 12); return [s, s, s]; }, 0); }
  } else {
  scatter(new THREE.DodecahedronGeometry(1, 0), rockMat, 110, minD, 380, () => { const s = rand(1, 5); return [s, s * rand(0.6, 1.1), s]; }, 0.2);
  // cacti: trunk + two arms merged by hand
  const cactus = mergeGeos([new THREE.CylinderGeometry(0.45, 0.5, 6, 8).translate(0, 3, 0), new THREE.CylinderGeometry(0.3, 0.3, 1.6, 7).rotateZ(Math.PI / 2).translate(0.9, 2.6, 0), new THREE.CylinderGeometry(0.3, 0.3, 2.2, 7).translate(1.6, 3.6, 0), new THREE.CylinderGeometry(0.28, 0.28, 1.4, 7).rotateZ(Math.PI / 2).translate(-0.8, 3.6, 0), new THREE.CylinderGeometry(0.28, 0.28, 1.6, 7).translate(-1.4, 4.3, 0)]);
  scatter(cactus, new THREE.MeshStandardMaterial({ color: th.night ? 0x2f5a48 : 0x3f8a45, roughness: 0.9 }), 90, minD, 370, () => { const s = rand(0.7, 1.6); return [s, s, s]; }, 0.1);
  }

  // nitro cans
  M.cans.forEach((c) => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.8, 14), new THREE.MeshBasicMaterial({ color: bright(0x21c4ff, 1.5) })); g.add(b);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 0.5, 12), paintMat(0xffffff)); cap.position.y = 1.1; g.add(cap);
    c.y = heightAt(c.x, c.z) + 2; g.position.set(c.x, c.y, c.z); world.add(g); c.g = g;
  });
  // stunt rings
  const ringGeo = new THREE.TorusGeometry(5, 0.42, 10, 36);
  M.rings.forEach((r) => { r.mat = new THREE.MeshBasicMaterial({ color: bright(0xffb300, 1.5) }); r.g = new THREE.Mesh(ringGeo, r.mat); r.y += heightAt(r.x, r.z); r.g.position.set(r.x, r.y, r.z); r.g.rotation.y = r.a; world.add(r.g); });
  // Sky Rush: rings in the air and rock spires
  if (M.spires.length && has('spireA', 'spireB', 'spireC', 'spireD')) {
    // canyon spires from the nature kit, one instanced mesh per shape
    const kinds = ['spireA', 'spireB', 'spireC', 'spireD'], by = kinds.map(() => []);
    M.spires.forEach((o, i) => by[i % 4].push(o));
    by.forEach((list, k) => {
      if (!list.length) return;
      const sp = new THREE.InstancedMesh(ART[kinds[k]].geo, ART[kinds[k]].mat, list.length);
      list.forEach((o, i) => sp.setMatrixAt(i, _m.compose(new V(o.x, o.y, o.z), _q.setFromAxisAngle(up, rand(0, 6)), _s.set(o.w * 1.15, o.h, o.w * 1.15))));
      sp.castShadow = shadows; sp.receiveShadow = shadows; world.add(sp);
    });
  } else if (M.spires.length) {
    const sp = new THREE.InstancedMesh(mesa, new THREE.MeshLambertMaterial({ color: th.rock, flatShading: true }), M.spires.length);
    M.spires.forEach((o, i) => sp.setMatrixAt(i, _m.compose(new V(o.x, o.y, o.z), _q.setFromAxisAngle(up, rand(0, 6)), _s.set(o.w, o.h, o.w))));
    sp.castShadow = shadows; world.add(sp);
  }
  const hoopGeo = new THREE.TorusGeometry(7, 0.55, 12, 48), discGeo = new THREE.CircleGeometry(6.6, 40), innerGeo = new THREE.TorusGeometry(5.4, 0.22, 8, 40);
  const chevGeo = new THREE.ShapeGeometry(new THREE.Shape([[-1.6, -0.9], [0, 0.7], [1.6, -0.9], [1.6, 0.1], [0, 1.7], [-1.6, 0.1]].map(([x, y]) => new THREE.Vector2(x, y))));
  M.hoops.forEach((h) => {
    h.col = h.boost ? RING_BOOST : RING;
    h.mat = new THREE.MeshBasicMaterial({ color: bright(h.col, 1.6) });
    h.fill = new THREE.MeshBasicMaterial({ color: h.col, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    h.g = new THREE.Group(); h.g.position.copy(h.p); h.g.lookAt(_r.copy(h.p).add(h.n)); h.g.scale.setScalar(h.size / 7);
    h.spin = new THREE.Group(); h.g.add(h.spin);
    h.spin.add(new THREE.Mesh(hoopGeo, h.mat)); h.g.add(new THREE.Mesh(discGeo, h.fill));
    if (h.boost) { // boost ring: a second ring inside and forward chevrons
      h.spin.add(new THREE.Mesh(innerGeo, h.mat));
      for (const y of [-2.2, 1.2]) { const c = new THREE.Mesh(chevGeo, h.fill); c.position.y = y; c.rotation.x = Math.PI; h.g.add(c); }
    }
    world.add(h.g);
  });
  // arch slabs (the pillars are drawn with the spires)
  const slabKey = ['rockA', 'rockB', 'rockC'].find((k) => ART[k]);
  for (const a of M.arches) {
    const len = a.half * 2 + 8, mid = (a.yb + a.yt) / 2;
    const o = slabKey ? new THREE.Mesh(ART[slabKey].geo, ART[slabKey].mat) : new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: th.rock, flatShading: true }));
    const sz = slabKey ? ART[slabKey].size : new V(1, 1, 1);
    o.scale.set(len / sz.x, (a.yt - a.yb + 3) / sz.y, 9 / sz.z);
    o.position.set(a.p.x, slabKey ? a.yb - 1 : mid, a.p.z); o.rotation.y = Math.atan2(-a.side.z, a.side.x);
    o.castShadow = o.receiveShadow = shadows; world.add(o);
  }
  // checkpoint gates
  M.gates.forEach((g, i) => {
    g.y = heightAt(g.x, g.z);
    g.g = new THREE.Group(); g.g.position.set(g.x, g.y, g.z); g.g.rotation.y = g.a;
    g.mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 15, 10), g.mat); p.position.set(s * 8.5, 5, 0); g.g.add(p); }
    const t = canvasTex(512, 96, (c, w, h) => { const fin = i === M.gates.length - 1; c.fillStyle = fin ? '#111' : '#ff5a1f'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 66px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(fin ? 'FINISH' : `GATE ${i + 1}`, w / 2, h / 2 + 4); });
    const b = new THREE.Mesh(new THREE.BoxGeometry(17.5, 3, 0.4), new THREE.MeshBasicMaterial({ map: t })); b.position.y = 11.5; g.g.add(b);
    world.add(g.g);
  });

  if (ch.map === 'track') {
    // start arch + chequered line
    const chk = canvasTex(256, 32, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); } });
    const a = new THREE.Group(); a.position.copy(path.P[0]); a.rotation.y = path.H[0];
    const line = new THREE.Mesh(new THREE.PlaneGeometry(24, 3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: chk, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); line.position.y = 0.14; a.add(line);
    for (const s of [-1, 1]) box(a, paintMat(0xff5a1f), 1.6, 12, 1.6, s * 14, 6, 0);
    const sign = canvasTex(1024, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#ff5a1f'); gr.addColorStop(0.5, '#ffb300'); gr.addColorStop(1, '#ff5a1f'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#1a0d05'; g.font = '900 88px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ROAD  STAR', w / 2, h / 2 + 5); });
    const sg = new THREE.Mesh(new THREE.BoxGeometry(29.6, 3.6, 1), new THREE.MeshBasicMaterial({ map: sign })); sg.position.y = 12.6; a.add(sg);
    world.add(a);
    grandstand(path.P[6].x + path.R[6][0] * 27, path.P[6].z + path.R[6][1] * 27, path.H[6] - Math.PI / 2);
    // knock-down edge markers
    const n = Math.floor(path.N / 6) * 2, im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.34, 1.9, 8).translate(0, 0.95, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
    const posts = { im, list: [], r: 5 }; M.knock.push(posts);
    for (let k = 0; k < n; k++) {
      const i = Math.floor(k / 2) * 6, s = k % 2 ? 1 : -1, x = path.P[i].x + path.R[i][0] * s * 13.5, z = path.P[i].z + path.R[i][1] * s * 13.5, y = heightAt(x, z);
      posts.list.push({ x, y, z, down: false });
      im.setMatrixAt(k, _m.makeTranslation(x, y, z)); im.setColorAt(k, _c.set(Math.floor(k / 2) % 2 ? 0xffffff : 0xe02020).multiplyScalar(th.night ? 1.6 : 1));
    }
    world.add(im);
  } else if (ch.map === 'arena') {
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; grandstand(Math.cos(a) * 172, Math.sin(a) * 172, Math.atan2(Math.cos(a), Math.sin(a))); }
  } else if (ch.map === 'sky') {
    for (const s of [-1, 1]) grandstand(s * 46, 300, (s * Math.PI) / 2);
    dressRunway(396, 168, 356);
  } else if (ch.map === 'jump') {
    for (const s of [-1, 1]) grandstand(s * 46, M.lip - 60, (s * Math.PI) / 2);
    dressRunway(396, M.lip + 30, 360);
    for (let d = 50; d <= 300; d += 50) {
      const t = canvasTex(256, 96, (g, w, h) => { g.fillStyle = '#1a0d05'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd23c'; g.font = '900 72px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d + ' m', w / 2, h / 2 + 4); });
      for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(9, 3.4, 0.4), new THREE.MeshBasicMaterial({ map: t })); b.position.set(s * 19, 5 + heightAt(s * 19, M.lip - d), M.lip - d); world.add(b); }
      const l = new THREE.Mesh(new THREE.PlaneGeometry(30, 0.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(0, 0.1 + heightAt(0, M.lip - d), M.lip - d); world.add(l);
    }
  }
  roadside(ch, nearPath);
}
// A kit model placed once: width w along its long side, or uniform scale k.
function kitAt(key, x, z, rotY, { w, k = 1, y, sy = 1 } = {}) {
  const a = ART[key]; if (!a) return null;
  const o = new THREE.Mesh(a.geo, a.mat), long = Math.max(a.size.x, a.size.z);
  o.scale.setScalar(w ? w / long : k); o.scale.y *= sy;
  if (w && a.size.z > a.size.x) rotY += Math.PI / 2;
  o.position.set(x, y ?? heightAt(x, z), z); o.rotation.y = rotY; o.castShadow = o.receiveShadow = shadows;
  world.add(o); return o;
}
// Runway dressing for the straight maps: light posts, cones, start gantry, banner towers and team tents.
function dressRunway(z0, z1, zGantry) {
  if (!ART.lamp) return;
  const up = new THREE.Vector3(0, 1, 0), lamps = [], cones = [];
  for (let z = z0 - 6; z > z1; z -= 22) for (const s of [-1, 1]) lamps.push([s * 14.6, z, s > 0 ? -Math.PI / 2 : Math.PI / 2]);
  for (let z = z0 - 2; z > z1; z -= 8) for (const s of [-1, 1]) cones.push([s * 13.4, z]);
  const inst = (key, list, scale) => {
    if (!ART[key]) return;
    const im = new THREE.InstancedMesh(ART[key].geo, ART[key].mat, list.length);
    list.forEach(([x, z, a = 0], i) => im.setMatrixAt(i, _m.compose(new V(x, heightAt(x, z), z), _q.setFromAxisAngle(up, a), _s.setScalar(scale))));
    im.castShadow = shadows; world.add(im);
  };
  inst('lamp', lamps, 9);
  inst('pylon', cones, 0.9);
  kitAt('gantry', 0, zGantry, 0, { w: 31, sy: 0.62 });
  for (const s of [-1, 1]) {
    kitAt('tower', s * 19, zGantry - 4, 0, { k: 11 });
    kitAt('tower', s * 19, zGantry + 40, 0, { k: 9 });
    for (let k = 0; k < 3; k++) kitAt('tent', s * 30, zGantry - 30 - k * 9, s > 0 ? Math.PI / 2 : -Math.PI / 2, { w: 7.5 });
  }
}
// People, ad boards, flags, tube dancers and balloons around each map.
let boardTex = null;
function roadside(ch, nearPath) {
  const path = M.path, people = M.people, boards = [], flags = [], tubes = [], few = isTouch ? 0.55 : 1;
  const face = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
  // a bunch of fans around (x, z), all looking at (tx, tz)
  const group = (x, z, tx, tz, n, spread, minD = 0) => {
    const a = face(x, z, tx, tz), rx = Math.cos(a), rz = -Math.sin(a), bx = Math.sin(a), bz = Math.cos(a);
    for (let k = 0; k < Math.ceil(n * few); k++) { const u = rand(-spread, spread), b = rand(0, 3.2), px = x + rx * u + bx * b, pz = z + rz * u + bz * b; if (nearPath(px, pz) < minD) continue; people.push({ x: px, y: heightAt(px, pz), z: pz, a: face(px, pz, tx, tz) }); }
  };
  const put = (list, x, z, a) => list.push({ x, y: heightAt(x, z), z, a });
  if (ch.map === 'track') {
    const side = (i, s, o) => { const k = (i + path.N) % path.N, p = path.P[k], R = path.R[k]; return [p.x + R[0] * s * o, p.z + R[1] * s * o, k]; };
    for (let i = 10, k = 0; i < path.N - 8; i += 18, k++) for (const s of k % 3 === 2 ? [-1, 1] : [k % 2 ? 1 : -1]) {
      const p = path.P[i], [x, z] = side(i, s, 19);
      if (nearPath(x, z) < 17.5) continue;
      group(x, z, p.x, p.z, 11, 7, 17.5);
      for (let q = -2; q <= 2; q++) { const [bx, bz, m] = side(i + q * 2, s, 16.4); boards.push({ x: bx, z: bz, a: path.H[m] + (s * Math.PI) / 2 }); }
      const [fx, fz] = side(i, s, 23); if (k % 2) put(flags, fx, fz, rand(0, 6)); else if (k % 4 === 0) put(tubes, fx, fz, face(fx, fz, p.x, p.z));
    }
    for (const s of [-1, 1]) for (const o of [17.5, 20.5]) { const [x, z] = side(1, s, o), p = path.P[1]; put(o < 18 ? flags : tubes, x, z, face(x, z, p.x, p.z)); }
  } else if (ch.map === 'arena') {
    for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); if (k % 10 !== 5) group(c * 153, q * 153, 0, 0, 7, 9); if (k % 5 === 0) put(k % 2 ? tubes : flags, c * 150, q * 150, face(c, q, 0, 0)); }
    for (let k = 0; k < 110; k++) { const a = (k / 110) * Math.PI * 2; boards.push({ x: Math.cos(a) * 149, z: Math.sin(a) * 149, a: Math.atan2(Math.cos(a), Math.sin(a)) }); }
  } else if (ch.map === 'wild') {
    M.gates.forEach((g, i) => { for (const s of [-1, 1]) { const c = Math.cos(g.a) * s, q = -Math.sin(g.a) * s, x = g.x + c * 16, z = g.z + q * 16; group(x, z, g.x, g.z, 8, 4); put(i % 3 || s > 0 ? flags : tubes, g.x + c * 12, g.z + q * 12, face(x, z, g.x, g.z)); } });
  } else {
    for (let z = 370; z > (ch.map === 'sky' ? 180 : -250); z -= 26) for (const s of [-1, 1]) { group(s * 21, z, 0, z, 9, 10); put(Math.round(z / 26) % 3 ? flags : tubes, s * 18, z - 13, (s * Math.PI) / 2); for (let q = 0; q < 4; q++) boards.push({ x: s * 16.8, z: z + q * 4.2 - 6, a: (s * Math.PI) / 2 }); }
  }
  boardTex ||= canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#ffd23c'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a0d05'; for (let x = -1; x < 14; x++) { g.beginPath(); g.moveTo(x * 44, h); g.lineTo(x * 44 + 22, h); g.lineTo(x * 44 + 34, h - 22); g.lineTo(x * 44 + 12, h - 22); g.fill(); }
    g.font = '900 66px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ROAD STAR', w / 2, 56, w - 30);
  });
  if (boards.length) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(3.9, 1.1, 0.16).translate(0, 0.6, 0), new THREE.MeshLambertMaterial({ map: boardTex }), boards.length), up = new THREE.Vector3(0, 1, 0);
    boards.forEach((b, i) => { b.y = heightAt(b.x, b.z); b.down = false; im.setMatrixAt(i, _m.compose(new THREE.Vector3(b.x, b.y, b.z), _q.setFromAxisAngle(up, b.a), _s.set(1, 1, 1))); im.setColorAt(i, _c.set([0xffffff, 0xffa58a, 0xffffff][Math.floor(i / 5) % 3])); });
    im.castShadow = shadows; im.frustumCulled = false; world.add(im); M.knock.push({ im, list: boards, r: 8 });
  }
  addPeople(world, people.filter((p) => !p.seat), shadows); addPeople(world, people.filter((p) => p.seat), false); addWavers(world, 'flag', flags, shadows); addWavers(world, 'tube', tubes, shadows);
  // hot-air balloons
  const env = new THREE.SphereGeometry(13, 16, 12).translate(0, 17, 0), ep = env.attributes.position;
  for (let i = 0; i < ep.count; i++) { const f = clamp((ep.getY(i) - 1) / 14, 0.2, 1); ep.setX(i, ep.getX(i) * (0.5 + 0.5 * f)); ep.setZ(i, ep.getZ(i) * (0.5 + 0.5 * f)); }
  env.computeVertexNormals();
  for (let k = 0; k < 6; k++) {
    const t = canvasTex(256, 32, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = [['#ff4136', '#ffd23c'], ['#2e9bff', '#ffffff'], ['#9b5cff', '#ff8ac4']][k % 3][i % 2]; g.fillRect(i * 16, 0, 16, 32); } });
    const b = new THREE.Group(), a = (k / 6) * Math.PI * 2 + 0.6, d = rand(260, 400);
    b.add(new THREE.Mesh(env, new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: ch.theme.night ? 0.55 : 0.12 }))); box(b, paintMat(0x7a4a22), 4, 3, 4, 0, 0, 0).castShadow = false;
    b.position.set(Math.cos(a) * d, rand(70, 120), Math.sin(a) * d); b.userData = { y: b.position.y, ph: k * 1.7 }; world.add(b); M.balloons.push(b);
  }
}
function updateRoadside(dt) {
  updateCrowd(dt, trucks);
  for (const b of M.balloons) { b.userData.ph += dt; b.position.y = b.userData.y + Math.sin(b.userData.ph * 0.5) * 4; b.position.x += dt * 1.2; b.rotation.y += dt * 0.05; }
}
function mergeGeos(list) {
  const pos = [], nor = [], idx = [], col = []; let o = 0;
  for (const g of list) {
    const n = g.attributes.position.count; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); if (g.attributes.color) col.push(...g.attributes.color.array);
    if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < n; i++) idx.push(i + o);
    o += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (col.length === pos.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
function grandstand(x, z, a) {
  const g = new THREE.Group(); g.position.set(x, heightAt(x, z) - 0.5, z); g.rotation.y = a;
  for (let k = 0; k < 6; k++) { box(g, paintMat(k % 2 ? 0xd3d8df : 0xe9ecf0), 46, 1.4 + k * 1.4, 2.4, 0, (1.4 + k * 1.4) / 2, 4 + k * 2.4).receiveShadow = shadows; }
  box(g, paintMat(0xff5a1f), 46.4, 0.9, 0.3, 0, 1.0, 2.7);                                              // orange fascia
  // cantilever roof on posts at the back, in the kit's red/white
  for (let k = -2; k <= 2; k++) box(g, paintMat(0xe9ecf0), 0.6, 14, 0.6, k * 11, 7, 17.6);
  const roof = box(g, paintMat(0xe8401c), 48, 0.5, 16, 0, 14.2, 10); roof.rotation.x = -0.08;
  box(g, paintMat(0xf4f1ea), 48.2, 0.9, 0.3, 0, 13.6, 2.2);
  world.add(g); g.updateMatrixWorld(true);
  for (let k = 0; k < (isTouch ? 70 : 130); k++) { const q = k % 6, p = new THREE.Vector3(rand(-22, 22), 1.4 + q * 1.4, 4 + q * 2.4).applyMatrix4(g.matrixWorld); M.people.push({ x: p.x, y: p.y, z: p.z, a, seat: true }); }
}

/* ---------------- trucks ---------------- */
const V = THREE.Vector3;
// Tyre: a lathed balloon tyre with rounded shoulders and chevron lugs across the tread.
const tyreGeo = (() => {
  const prof = [[0.66, -0.47], [0.8, -0.52], [0.98, -0.535], [1.1, -0.52], [1.18, -0.48], [1.225, -0.42]];
  for (let k = 0; k <= 14; k++) prof.push([RW, -0.4 + (0.8 * k) / 14]);
  prof.push([1.225, 0.42], [1.18, 0.48], [1.1, 0.52], [0.98, 0.535], [0.8, 0.52], [0.66, 0.47]);
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 120), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 1.16) continue;
    const ph = (Math.atan2(x, z) / (Math.PI * 2)) * 20 + Math.abs(y) * 1.5 + (y > 0 ? 0.5 : 0); // chevrons, staggered per side
    const lug = Math.abs(y) < 0.05 ? 0 : ph - Math.floor(ph) < 0.55 ? 1 : 0;
    const k = (r + lug * 0.075 - 0.07) / r; p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals(); return g.rotateZ(Math.PI / 2);
})();
// Body panels lean in above the waist, like a real cab.
const taper = (g, from = 1.1, k = 0.15) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > from) p.setX(i, p.getX(i) * (1 - k * Math.min(1, (y - from) / 0.85))); } g.computeVertexNormals(); return g; };
function extrude(pts, w, bevel = 0.07, segs = 2) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
  return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: segs, curveSegments: 6 }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
}
const bodyGeo = taper(extrude([[-2.65, 0.25], [-2.72, 0.98], [-0.95, 1.02], [-0.78, 1.82], [0.35, 1.88], [1.02, 1.18], [2.55, 1.0], [2.75, 0.45], [2.55, 0.2]], 1.84, 0.13, 3));
artUV(bodyGeo);
const glassGeo = mergeGeos([
  taper(extrude([[-0.6, 1.2], [-0.53, 1.7], [0.3, 1.74], [0.74, 1.24]], 2.04, 0.04, 1)),          // side windows
  taper(extrude([[0.6, 1.83], [1.07, 1.33], [0.97, 1.33], [0.5, 1.83]], 1.5, 0.03, 1)),            // windscreen
  taper(extrude([[-1.07, 1.3], [-0.96, 1.76], [-0.9, 1.76], [-1.0, 1.3]], 1.4, 0.03, 1)),          // rear window
]);
const pillarGeo = taper(extrude([[-0.12, 1.15], [0.02, 1.15], [0.04, 1.8], [-0.1, 1.8]], 2.08, 0.03, 1));
const bedGeo = extrude([[-2.6, 1.1], [-2.6, 1.165], [-1.08, 1.165], [-1.08, 1.1]], 1.52, 0.02, 1);
const rollGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V(-0.82, 0.98, 0), new V(-0.8, 1.72, 0), new V(-0.55, 1.95, 0), new V(0.55, 1.95, 0), new V(0.8, 1.72, 0), new V(0.82, 0.98, 0)]), 24, 0.07, 8);
// Wheel: deep dish rim, beadlock ring with bolts on both faces.
const hubGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.98, 30).rotateZ(Math.PI / 2), capGeo = new THREE.CylinderGeometry(0.2, 0.24, 1.14, 12).rotateZ(Math.PI / 2);
const lockGeo = (() => {
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(new THREE.TorusGeometry(0.66, 0.055, 8, 32).rotateY(Math.PI / 2).translate(s * 0.5, 0, 0));
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; parts.push(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 6).rotateZ(Math.PI / 2).translate(s * 0.54, Math.cos(a) * 0.66, Math.sin(a) * 0.66)); }
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; parts.push(new THREE.BoxGeometry(0.05, 0.42, 0.11).translate(0, 0.38, 0).rotateX(a).translate(s * 0.5, 0, 0)); }
  }
  return mergeGeos(parts);
})();
// Coil-over shock: spring wound round a shaft, both one unit tall so it can stretch with the suspension.
const coilGeo = (() => {
  const pts = []; for (let k = 0; k <= 160; k++) { const a = (k / 160) * Math.PI * 2 * 7; pts.push(new V(Math.cos(a) * 0.16, -0.45 + (0.9 * k) / 160, Math.sin(a) * 0.16)); }
  return mergeGeos([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.032, 6), new THREE.CylinderGeometry(0.06, 0.06, 1, 8)]);
})();
const axleGeo = mergeGeos([new THREE.CylinderGeometry(0.12, 0.12, 2.9, 10).rotateZ(Math.PI / 2), new THREE.SphereGeometry(0.32, 14, 10).scale(1, 0.9, 1.1)]);
const mirrorGeo = new THREE.BoxGeometry(0.08, 0.2, 0.28);
const starGeo = new THREE.ExtrudeGeometry(new THREE.Shape(Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * Math.PI * 2, q = k % 2 ? 0.3 : 0.64; return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q); })), { depth: 1.12, bevelEnabled: false }).translate(0, 0, -0.56).rotateY(Math.PI / 2);
const spikeGeo = new THREE.ConeGeometry(0.1, 0.5, 7).rotateZ(-Math.PI / 2).translate(0.78, 0, 0), bigSpike = new THREE.ConeGeometry(0.24, 0.75, 9).rotateZ(-Math.PI / 2).translate(0.9, 0, 0);
const rimGeo = new THREE.TorusGeometry(0.74, 0.07, 8, 28).rotateY(Math.PI / 2), numGeo = new THREE.PlaneGeometry(1, 1);
const finGeo = extrude([[-1.1, 0], [-0.75, 1.15], [-0.35, 1.05], [0.5, 0]], 0.16);
const crownGeo = (() => { const g = new THREE.CylinderGeometry(0.68, 0.55, 0.75, 20, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, (i % 21) % 4 < 2 ? 0.5 : 0.02); g.computeVertexNormals(); return g; })();
let glowTex = null;
function makeTruck(look) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const paint = new THREE.MeshStandardMaterial({ map: artTexture(look), ...({ metal: { roughness: 0.22, metalness: 0.85 }, matte: { roughness: 0.95, metalness: 0 }, neon: { roughness: 0.4, metalness: 0.1, emissive: 0xffffff, emissiveMap: artTexture(look), emissiveIntensity: 0.65 } }[look.finish] || { roughness: 0.28, metalness: 0.35 }) }), trim = new THREE.MeshStandardMaterial({ color: look.trim, roughness: 0.4 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd5dae0, roughness: 0.2, metalness: 0.95 }), dark = new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.7 });
  const m = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = shadows; g.add(o); return o; };
  m(bodyGeo, paint); m(glassGeo, glassMat); m(pillarGeo, dark);
  m(bedGeo, dark); m(rollGeo, chrome).position.z = 1.15;                                         // open bed + roll bar
  if (look.art === 'stripes') box(g, trim, 2.05, 0.16, 5.3, 0, 0.62, 0);
  box(g, dark, 1.5, 0.35, 4.6, 0, 0, 0);                                                        // chassis
  for (const s of [-1, 1]) box(g, dark, 0.14, 0.14, 4.2, s * 0.62, -0.25, 0);                     // frame rails
  box(g, chrome, 2.2, 0.32, 0.25, 0, 0.36, -2.88); box(g, dark, 1.6, 0.42, 0.1, 0, 0.74, -2.86);   // bumper, grille
  for (let k = -3; k <= 3; k++) box(g, chrome, 0.05, 0.36, 0.06, k * 0.21, 0.74, -2.92);          // grille bars
  box(g, chrome, 2.2, 0.28, 0.22, 0, 0.36, 2.82);                                                // rear bumper
  box(g, chrome, 0.8, 0.45, 0.8, 0, 1.33, -1.75); box(g, dark, 0.62, 0.12, 0.62, 0, 1.62, -1.75); // blower + scoop
  const head = new THREE.MeshBasicMaterial({ color: bright(0xfff2c0, 2) }), tail = new THREE.MeshBasicMaterial({ color: bright(0xff2010, 1.8) });
  for (const s of [-1, 1]) {
    const st = m(new THREE.CylinderGeometry(0.11, 0.11, 1.6, 12), chrome); st.position.set(s * 0.95, 1.75, 0.95); // stacks
    const cap = m(new THREE.CylinderGeometry(0.15, 0.12, 0.14, 12), dark); cap.position.set(s * 0.95, 2.58, 0.95);
    const hl = m(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 16).rotateX(Math.PI / 2), head); hl.position.set(s * 0.68, 0.8, -2.83);
    box(g, chrome, 0.5, 0.06, 0.06, s * 0.68, 1.03, -2.8);
    box(g, tail, 0.34, 0.24, 0.08, s * 0.78, 0.74, 2.78);
    box(g, trim, 0.09, 0.12, 1.55, s * 0.84, 1.22, 1.82);                                           // bed rails
    const mi = m(mirrorGeo, dark); mi.position.set(s * 1.05, 1.32, -0.62);
  }
  for (let k = -2; k <= 2; k++) box(g, head, 0.26, 0.2, 0.14, k * 0.34, 2.03, -0.15);            // roof light bar
  box(g, dark, 1.9, 0.08, 0.22, 0, 1.92, -0.15);
  if (look.num) { // race number on both doors and the tailgate
    const mat = new THREE.MeshLambertMaterial({ map: numberTexture(look.num), transparent: true, alphaTest: 0.4 });
    for (const [x, y, z, a, d] of [[1.065, 0.64, 0.2, Math.PI / 2, 0.8], [-1.065, 0.64, 0.2, -Math.PI / 2, 0.8], [0, 0.74, 2.87, 0, 0.6]]) { const o = new THREE.Mesh(numGeo, mat); o.position.set(x, y, z); o.rotation.y = a; o.scale.setScalar(d); g.add(o); }
  }
  const extra = {}, top = look.topper;
  if (top === 'horns') for (const s of [-1, 1]) { const h = m(new THREE.ConeGeometry(0.22, 1.1, 10), trim); h.position.set(s * 0.8, 2.35, 0.1); h.rotation.z = -s * 0.5; }
  if (top === 'fin') m(finGeo, trim).position.set(0, 1.9, 0.2);
  if (top === 'crown') m(crownGeo, new THREE.MeshStandardMaterial({ color: 0xffc933, roughness: 0.3, metalness: 0.6, side: THREE.DoubleSide })).position.set(0, 2.3, 0.3);
  if (top === 'wing') { box(g, trim, 2.5, 0.12, 0.8, 0, 2.35, 2.35); for (const s of [-1, 1]) { box(g, dark, 0.1, 1.3, 0.3, s * 0.8, 1.7, 2.35); box(g, trim, 0.1, 0.5, 1, s * 1.25, 2.4, 2.35); } }
  if (top === 'flag') {
    const pole = m(new THREE.CylinderGeometry(0.04, 0.05, 2.8, 6), chrome); pole.position.set(0.75, 2.5, 2.1);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.95, 8, 1).rotateY(-Math.PI / 2).translate(0, 0, 0.87), new THREE.MeshLambertMaterial({ color: look.trim, side: THREE.DoubleSide }));
    f.position.set(0.75, 3.4, 2.1); f.castShadow = shadows; g.add(f); extra.flag = f;
  }
  if (look.glow) {
    glowTex ||= canvasTex(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 8, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.5, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: look.glow, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    o.position.y = -1.55; g.add(o);
    box(g, new THREE.MeshBasicMaterial({ color: bright(look.glow, 1.6) }), 1.7, 0.08, 4.2, 0, -0.22, 0).castShadow = false;
  }
  const wheels = MOUNTS.map(([x, y, z]) => {
    const p = new THREE.Group(); p.position.set(x, y - REST, z); g.add(p);
    const w = new THREE.Group(); p.add(w);
    const t = new THREE.Mesh(tyreGeo, tyreMat); t.castShadow = shadows; w.add(t);
    const part = (geo, mat) => { const o = new THREE.Mesh(geo, mat); w.add(o); return o; }, out = x > 0 ? 0 : Math.PI;
    part(lockGeo, chrome);
    if (look.hub === 'star') { part(hubGeo, dark); part(starGeo, trim); } else part(hubGeo, look.hub === 'light' ? new THREE.MeshBasicMaterial({ color: bright(look.trim, 0.7) }) : trim);
    if (look.hub === 'spikes') { part(bigSpike, chrome).rotation.y = out; for (let k = 0; k < 6; k++) { const o = part(spikeGeo, chrome), a = (k / 6) * Math.PI * 2; o.rotation.y = out; o.position.set(0, Math.cos(a) * 0.48, Math.sin(a) * 0.48); } } else part(capGeo, chrome);
    if (look.hub === 'light') for (const s of [-1, 1]) part(rimGeo, new THREE.MeshBasicMaterial({ color: bright(look.trim, 1.8) })).position.x = s * 0.55;
    const sh = new THREE.Mesh(coilGeo, trim); sh.castShadow = shadows; g.add(sh);
    return { p, w, sh, x, y, z, c: 0, spin: 0 };
  });
  for (const z of [-2, 2]) { const a = new THREE.Mesh(axleGeo, dark); a.position.set(0, 0, z); a.castShadow = shadows; a.userData.axle = z; g.add(a); }
  const axles = g.children.filter((o) => o.userData.axle);
  if (look.scale) g.scale.setScalar(look.scale);
  scene.add(root);
  return {
    look, name: look.name, root, g, wheels, axles, extra, flagT: 0, pos: new V(), vel: new V(), q: new THREE.Quaternion(), w: new V(),
    up: new V(0, 1, 0), fwd: new V(0, 0, -1), right: new V(1, 0, 0), steer: 0, nitro: 100, boosting: false, grounded: true, airT: 0, hold: 0, roofT: 0,
    flip: 0, roll: 0, peak: 0, takeoff: new V(), idx: 0, lap: -1, prog: 0, finished: false, time: 0, off: 0, lane: 0, stuck: 0, isPlayer: false, skill: 1, speed: 0,
  };
}
function place(t, x, z, heading) {
  t.pos.set(x, heightAt(x, z) + RW + REST - 0.2, z);
  t.q.setFromAxisAngle(new V(0, 1, 0), heading); t.vel.set(0, 0, 0); t.w.set(0, 0, 0);
  Object.assign(t, { steer: 0, grounded: true, airT: 0, roofT: 0, flip: 0, roll: 0, hold: 0, off: 0, stuck: 0, boosting: false });
  basis(t); syncTruck(t, 0);
}
const headingOf = (t) => Math.atan2(-t.fwd.x, -t.fwd.z);
function basis(t) { t.up.set(0, 1, 0).applyQuaternion(t.q); t.fwd.set(0, 0, -1).applyQuaternion(t.q); t.right.set(1, 0, 0).applyQuaternion(t.q); }

const _r = new V(), _pv = new V(), _n = new V(), _f = new V(), _t = new V(), _tq = new V(), _avg = new V(), _a = new V();
const dq = new THREE.Quaternion();
function stepTruck(t, dt, inp) {
  const L = t.look;
  basis(t);
  _avg.set(0, 0, 0); _tq.set(0, 0, 0); _t.set(0, 0, 0);
  let contacts = 0, deep = 0, deepN = null, rampHit = null;
  if (t.up.y > 0.15) for (const w of t.wheels) {
    _r.set(w.x, w.y, w.z).applyQuaternion(t.q);
    const px = t.pos.x + _r.x, pz = t.pos.z + _r.z, g = ground(px, pz);
    const c = g.h - (t.pos.y + _r.y - (REST + RW) * t.up.y);
    w.c = clamp(c, 0, MAXC);
    if (c <= 0) continue;
    contacts++;
    _n.set(g.x, g.y, g.z); _avg.add(_n); if (g.ramp) rampHit = g.ramp;
    _pv.crossVectors(t.w, _r).add(t.vel);
    const f = clamp(SPRING * w.c - DAMP * _pv.dot(_n), 0, 150) / 4;
    _t.addScaledVector(_n, f);
    _tq.add(_f.crossVectors(_r, _n).multiplyScalar(f));
    if (c > MAXC && c - MAXC > deep) { deep = c - MAXC; deepN = _a.copy(_n); }
  } else t.wheels.forEach((w) => { w.c = 0; });
  // hard floor: never sink through, and redirect speed along steep ramps
  if (deepN) { t.pos.y += Math.min(deep, 3 * dt * 10 + 0.15); const vn = t.vel.dot(deepN); if (vn < 0) t.vel.addScaledVector(deepN, -vn); }
  // roof / nose contact
  let roof = 0;
  for (const p of ROOF) {
    _r.set(...p).applyQuaternion(t.q);
    const g = ground(t.pos.x + _r.x, t.pos.z + _r.z), c = g.h - (t.pos.y + _r.y);
    if (c <= 0 || c > 4) continue;
    roof++;
    _n.set(g.x, g.y, g.z); _pv.crossVectors(t.w, _r).add(t.vel);
    const f = clamp(90 * Math.min(c, 1) - 9 * _pv.dot(_n), 0, 160) / 4;
    _t.addScaledVector(_n, f); _tq.add(_f.crossVectors(_r, _n).multiplyScalar(f));
  }
  t.vel.addScaledVector(_t, dt); t.vel.y -= G * dt;
  t.w.addScaledVector(_tq, dt / 5.5);

  const grounded = contacts >= 2;
  t.steer = damp(t.steer, inp.steer, 9, dt);
  t.boosting = inp.nitro && t.nitro > 0 && !frozen;
  if (t.boosting) t.nitro = Math.max(0, t.nitro - 34 * dt); else t.nitro = Math.min(100, t.nitro + 3.5 * dt);
  if (grounded) {
    _avg.normalize();
    _f.copy(t.fwd).addScaledVector(_avg, -t.fwd.dot(_avg)).normalize();
    _r.crossVectors(_f, _avg).normalize();
    const vF = t.vel.dot(_f), vL = t.vel.dot(_r), vmax = (t.boosting ? L.vmax + 19 : L.vmax) * t.skill;
    let a = 0;
    if (inp.gas) a += L.acc * 1.5 * Math.max(0, 1 - vF / vmax);
    if (t.boosting) a += 26 * Math.max(0, 1 - vF / vmax);
    if (inp.brake) a -= vF > 1 ? 46 : vF > -14 ? 16 : 0;
    if (!inp.gas && !inp.brake) a -= vF * 0.5;
    if (vF > vmax) a -= (vF - vmax) * 1.2;
    t.vel.addScaledVector(_f, a * dt);
    t.vel.addScaledVector(_r, -vL * (1 - Math.exp(-(inp.brake && vF > 12 ? 2.6 : 6.5) * dt)));
    // steering sets a target turn rate around the ground normal
    const want = -t.steer * 1.75 * clamp(Math.abs(vF) / 11, 0, 1) * (1 - 0.42 * clamp(Math.abs(vF) / 70, 0, 1)) * Math.sign(vF || 1);
    const now = t.w.dot(_avg);
    t.w.addScaledVector(_avg, (want - now) * (1 - Math.exp(-9 * dt)));
    const yaw = t.w.dot(_avg); // damp pitch/roll wobble only
    t.w.addScaledVector(_avg, -yaw).multiplyScalar(Math.exp(-3.2 * dt)).addScaledVector(_avg, yaw);
    t.speed = vF;
    for (const w of t.wheels) w.spin -= ((vF + (t.boosting ? 14 : 0)) / RW) * dt;
  } else {
    // air control: backflip with brake, barrel roll with steer, otherwise self-level
    const steady = Math.abs(inp.steer) > 0.5 && !inp.ai;
    t.hold = steady || (inp.brake && !inp.ai) ? t.hold + dt : 0;
    const pitchR = t.w.dot(t.right), rollR = t.w.dot(t.fwd);
    if (!inp.ai && inp.brake && t.airT > 0.08) t.w.addScaledVector(t.right, (5.6 * L.spin - pitchR) * (1 - Math.exp(-6 * dt)));
    if (steady && t.hold > 0.14 && t.airT > 0.2) t.w.addScaledVector(t.fwd, (inp.steer * 5.2 * L.spin - rollR) * (1 - Math.exp(-5 * dt)));
    if (!(inp.brake && !inp.ai) && !steady) {
      // level towards the landing slope
      const g = ground(t.pos.x + t.vel.x * 0.3, t.pos.z + t.vel.z * 0.3); _n.set(g.x * 0.7, 1, g.z * 0.7).normalize();
      _f.crossVectors(t.up, _n);
      if (t.up.dot(_n) < -0.92) _f.copy(t.right);
      t.w.addScaledVector(_f, 17 * dt); t.w.multiplyScalar(Math.exp(-2.6 * dt));
    }
    t.flip += pitchR * dt; t.roll += rollR * dt;
    for (const w of t.wheels) w.spin -= 30 * dt;
    t.speed = Math.hypot(t.vel.x, t.vel.z);
  }
  if (roof) { const k = Math.exp(-1.6 * dt); t.vel.x *= k; t.vel.z *= k; t.w.multiplyScalar(Math.exp(-2 * dt)); }
  const wl = t.w.length(); if (wl > 9) t.w.multiplyScalar(9 / wl);
  t.pos.addScaledVector(t.vel, dt);
  if (wl > 1e-4) { dq.setFromAxisAngle(_f.copy(t.w).normalize(), t.w.length() * dt); t.q.premultiply(dq).normalize(); }

  // blind side of a kicker ramp is a wall
  for (const r of M.ramps) if (r.kind === 'kick') {
    const dx = t.pos.x - r.x, dz = t.pos.z - r.z, u = dx * r.fx + dz * r.fz, v = dx * r.rx + dz * r.rz, vu = t.vel.x * r.fx + t.vel.z * r.fz;
    if (vu < 0 && u > r.up - 1 && u < r.up + 3.2 && Math.abs(v) < r.w / 2 + 1 && t.pos.y < heightAt(r.x + r.fx * (r.up + 1), r.z + r.fz * (r.up + 1)) + r.h + 0.8) {
      const push = r.up + 3.2 - u; t.pos.x += r.fx * push; t.pos.z += r.fz * push;
      t.vel.x -= r.fx * vu * 1.4; t.vel.z -= r.fz * vu * 1.4;
      if (t.isPlayer && vu < -8) { Sound.hit(1); shake = 0.5; }
    }
  }
  // world edge
  const lim = SIZE / 2 - 14;
  for (const k of ['x', 'z']) if (Math.abs(t.pos[k]) > lim) { t.pos[k] = Math.sign(t.pos[k]) * lim; t.vel[k] *= -0.3; }

  // take-off and landing
  if (!grounded && !roof) {
    if (t.airT === 0) { t.takeoff.copy(t.pos); t.flip = t.roll = 0; t.peak = 0; t.ramp = t.lastRamp; }
    t.airT += dt; t.peak = Math.max(t.peak, t.pos.y - heightAt(t.pos.x, t.pos.z) - RW - REST);
  } else {
    t.lastRamp = rampHit || null;
    if (t.airT > 0) { const a = t.airT; t.airT = 0; landed(t, a, grounded && t.up.y > 0.35); }
  }
  t.roofT = roof && !grounded && t.vel.length() < 9 ? t.roofT + dt : 0;
  if (t.roofT > 0.9) { const h = headingOf(t); t.pos.y += 1.6; t.q.setFromAxisAngle(_f.set(0, 1, 0), h); t.w.set(0, 0, 0); t.vel.multiplyScalar(0.3); t.roofT = 0; }
  t.grounded = grounded;
}

function syncTruck(t, dt) {
  t.root.position.copy(t.pos); t.root.quaternion.copy(t.q);
  t.wheels.forEach((w, i) => {
    w.vis = dt ? damp(w.vis ?? 0, w.c, 22, dt) : w.c;
    w.p.position.y = w.y - REST + w.vis;
    if (i < 2) w.p.rotation.y = -t.steer * 0.42; else w.p.rotation.y = t.steer * 0.14;
    w.w.rotation.x = w.spin;
    const top = 0.55, bot = w.p.position.y; w.sh.position.set(w.x * 0.72, (top + bot) / 2, w.z); w.sh.scale.y = top - bot;
  });
  t.axles.forEach((a) => { const o = a.userData.axle < 0 ? 0 : 2, l = t.wheels[o].p.position.y, r = t.wheels[o + 1].p.position.y; a.position.y = (l + r) / 2; a.rotation.z = Math.atan2(r - l, 2.9); });
  if (!dt) return;
  if (t.extra.flag) {
    t.flagT += dt * (5 + t.vel.length() * 0.25); const p = t.extra.flag.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, Math.sin(p.getZ(i) * 3.6 - t.flagT * 2) * 0.16 * p.getZ(i));
    p.needsUpdate = true;
  }
  const sp = t.vel.length(), th = M.ch.theme;
  if (t.grounded && sp > 9) for (const i of [2, 3]) if (Math.random() < 0.6) {
    _r.set(MOUNTS[i][0], -1.9, 2.6).applyQuaternion(t.q).add(t.pos);
    dust.emit(_r.x, _r.y, _r.z, t.vel.x * 0.25 + rand(-2, 2), rand(1, 4), t.vel.z * 0.25 + rand(-2, 2), _c.set(th.sand), rand(0.5, 1.1), 0.34);
  }
  if (t.boosting) for (const s of [-1, 1]) {
    _r.set(s * 0.95, 2.5, 1.1).applyQuaternion(t.q).add(t.pos);
    sparks.emit(_r, _f.copy(t.vel).multiplyScalar(0.6).addScaledVector(t.up, 7), Math.random() < 0.5 ? 0xff7a1a : 0x2aa8ff, 0.25, 2);
  }
}

/* ---------------- Volt Star: the flying electric car ---------------- */
const voltBody = taper(extrude([[-2.32, 0.28], [-2.44, 0.6], [-2.36, 0.84], [-1.9, 0.93], [-1.2, 0.96], [0.9, 0.96], [1.6, 0.86], [2.15, 0.7], [2.42, 0.52], [2.46, 0.36], [2.3, 0.2]], 1.86, 0.14, 4), 0.7, 0.16);
const voltRoof = taper(extrude([[-1.7, 0.9], [-1.25, 1.22], [-0.6, 1.4], [0.2, 1.44], [0.8, 1.32], [1.5, 0.9]], 1.66, 0.1, 3), 0.95, 0.3);
const voltWing = new THREE.ExtrudeGeometry(new THREE.Shape([[0, -0.6], [2.7, 0.55], [2.75, 1.05], [0, 1.35]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }).rotateX(Math.PI / 2);
const voltTyre = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 24).rotateZ(Math.PI / 2), voltRim = new THREE.CylinderGeometry(0.3, 0.3, 0.32, 20).rotateZ(Math.PI / 2);
const voltRing = new THREE.TorusGeometry(0.31, 0.03, 6, 24).rotateY(Math.PI / 2), voltPad = new THREE.CircleGeometry(0.75, 24).rotateX(Math.PI / 2);
let padTex = null, voltPaint = null;
// Volt Star colours: the pearl body paint baked into the vertex colours is swapped for the chosen colour.
const PEARL = [0.66, 0.7, 0.76], skinGeos = new Map();
function skinGeo(geo, look) {
  if (look.paint.every((v, i) => Math.abs(v - PEARL[i]) < 0.005)) return geo;
  const key = geo.uuid + look.paint.join(); if (skinGeos.has(key)) return skinGeos.get(key);
  const out = geo.clone(), c = out.attributes.color;
  if (c) { out.setAttribute('color', c.clone()); const a = out.attributes.color.array; for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - PEARL[0]) < 0.01 && Math.abs(a[i + 1] - PEARL[1]) < 0.01 && Math.abs(a[i + 2] - PEARL[2]) < 0.01) a.set(look.paint, i); }
  skinGeos.set(key, out); return out;
}
// Volt Star built on the Kenney sports coupe: pearl paint, neon sills, twin thrusters, fold-out wings, wheels that turn into hover pads.
function makeKitFlyer(look) {
  const K = ART.coupe?.wheels?.length === 4 ? ART.coupe : ART.player, root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const L = K.size.z, W = K.size.x, H = K.size.y;
  let paint;
  if (K.map) { voltPaint ||= repaintKit(K); paint = new THREE.MeshStandardMaterial({ map: voltPaint, roughness: 0.28, metalness: 0.3 }); } else paint = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.3, metalness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.5, metalness: 0.4 }), wingMat = new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.25, metalness: 0.45 });
  const glow = new THREE.MeshBasicMaterial({ color: bright(look.trim, 2.2) });
  const m = (geo, mat, parent = g) => { const o = new THREE.Mesh(geo, mat); o.castShadow = shadows; parent.add(o); return o; };
  m(look.paint && !K.map ? skinGeo(K.geo, look) : K.geo, paint);
  for (const s of [-1, 1]) box(g, glow, 0.05, 0.05, L * 0.62, s * (W / 2 + 0.01), H * 0.2, 0).castShadow = false; // neon sills
  padTex ||= canvasTex(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.4, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
  const flameMat = new THREE.MeshBasicMaterial({ color: look.trim, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const ty = H * 0.34, tz = L / 2 - 0.05;
  const flames = [-W * 0.24, W * 0.24].map((x) => {
    const n = m(new THREE.CylinderGeometry(0.2, 0.25, 0.42, 18).rotateX(Math.PI / 2), dark); n.position.set(x, ty, tz);
    const c = m(new THREE.CircleGeometry(0.17, 18), glow); c.position.set(x, ty, tz + 0.22); c.castShadow = false;
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.19, 1, 14).rotateX(-Math.PI / 2).translate(0, 0, 0.5), flameMat); f.position.set(x, ty, tz + 0.23); g.add(f); return f;
  });
  const wings = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * W * 0.42, H * 0.3, 0.1); g.add(p); const w = m(voltWing, wingMat, p); w.scale.x = s; box(p, glow, 0.06, 0.08, 0.5, s * 2.72, 0, 0.8).castShadow = false; return p; });
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, color: look.trim, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const wheels = K.wheels.map(({ pos, geo }) => {
    const r = geo.boundingBox.max.y, p = new THREE.Group(); p.position.copy(pos); g.add(p);
    const w = new THREE.Group(); p.add(w);
    m(look.paint && !K.map ? skinGeo(geo, look) : geo, paint, w);
    const ring = m(voltRing, glow, w); ring.scale.setScalar(r / 0.36); ring.position.x = Math.sign(pos.x) * (geo.boundingBox.max.x - geo.boundingBox.min.x) * 0.52;
    const pad = new THREE.Mesh(voltPad, padMat); pad.scale.setScalar(r / 0.42); pad.position.set(pos.x, 0.05, pos.z); g.add(pad);
    return { p, w, x: pos.x, z: pos.z, y0: pos.y, spin: 0, c: 0 };
  });
  scene.add(root);
  return {
    look, name: look.name, root, g, wheels, axles: [], extra: {}, fly: true, wings, flames, padMat, wingT: 0, yaw: 0, pitch: 0, bank: 0, prevS: -1e9,
    pos: new V(), vel: new V(), q: new THREE.Quaternion(), w: new V(), up: new V(0, 1, 0), fwd: new V(0, 0, -1), right: new V(1, 0, 0),
    steer: 0, nitro: 100, boosting: false, grounded: true, airT: 0, flip: 0, roll: 0, idx: 0, lap: 0, prog: 0, finished: false, time: 0, off: 0, stuck: 0, isPlayer: false, skill: 1, speed: 0,
  };
}
function makeFlyer(look) {
  if (ART.coupe?.wheels?.length === 4 || ART.player?.wheels?.length === 4) try { return makeKitFlyer(look); } catch (e) { console.warn('Road Star: kit car failed, using built-in car', e); }
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const paint = new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.16, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1a2c, roughness: 0.03, metalness: 0.92 }), dark = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.5, metalness: 0.4 });
  const glow = new THREE.MeshBasicMaterial({ color: bright(look.trim, 2.2) }), tail = new THREE.MeshBasicMaterial({ color: bright(0xff1f3a, 2.2) });
  const m = (geo, mat, parent = g) => { const o = new THREE.Mesh(geo, mat); o.castShadow = shadows; parent.add(o); return o; };
  m(voltBody, paint); m(voltRoof, glass);
  box(g, dark, 1.7, 0.2, 4.5, 0, 0.22, 0);                                                       // floor pan
  box(g, glow, 1.8, 0.06, 0.06, 0, 0.66, -2.58).castShadow = false;                                // full-width light bar
  box(g, tail, 1.9, 0.08, 0.06, 0, 0.78, 2.56).castShadow = false;                                 // tail light bar
  box(g, paint, 1.9, 0.06, 0.34, 0, 1.06, 2.28); for (const s of [-1, 1]) box(g, dark, 0.06, 0.16, 0.2, s * 0.7, 0.98, 2.28); // ducktail spoiler
  for (const s of [-1, 1]) {
    box(g, glow, 0.04, 0.05, 3.3, s * 1.08, 0.42, 0).castShadow = false;                            // side neon line
    box(g, dark, 0.1, 0.1, 0.32, s * 1.02, 0.98, -0.55);                                            // camera mirrors
  }
  // rear thrusters with a flame that grows with speed and boost
  padTex ||= canvasTex(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.4, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
  const flameMat = new THREE.MeshBasicMaterial({ color: look.trim, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [-0.55, 0.55].map((x) => {
    const n = m(new THREE.CylinderGeometry(0.24, 0.28, 0.4, 18).rotateX(Math.PI / 2), dark); n.position.set(x, 0.5, 2.5);
    const c = m(new THREE.CircleGeometry(0.2, 18), glow); c.position.set(x, 0.5, 2.71); c.castShadow = false;
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1, 14).rotateX(-Math.PI / 2).translate(0, 0, 0.5), flameMat); f.position.set(x, 0.5, 2.72); g.add(f); return f;
  });
  // wings slide out of the sills
  const wings = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.95, 0.55, -0.1); g.add(p); const w = m(voltWing, paint, p); w.scale.x = s; box(p, glow, 0.06, 0.08, 0.5, s * 2.72, 0, 0.8).castShadow = false; return p; });
  // wheels turn flat into glowing hover pads
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, color: look.trim, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const wheels = [[-0.98, 1.45], [0.98, 1.45], [-0.98, -1.45], [0.98, -1.45]].map(([x, z]) => {
    const p = new THREE.Group(); p.position.set(x, 0.42, z); g.add(p);
    const w = new THREE.Group(); p.add(w);
    m(voltTyre, tyreMat, w); m(voltRim, dark, w); m(voltRing, glow, w).position.x = Math.sign(x) * 0.17;
    const pad = new THREE.Mesh(voltPad, padMat); pad.position.set(x, 0.05, z); g.add(pad);
    return { p, w, x, z, spin: 0, c: 0 };
  });
  scene.add(root);
  return {
    look, name: look.name, root, g, wheels, axles: [], extra: {}, fly: true, wings, flames, padMat, wingT: 0, yaw: 0, pitch: 0, bank: 0, prevS: -1e9,
    pos: new V(), vel: new V(), q: new THREE.Quaternion(), w: new V(), up: new V(0, 1, 0), fwd: new V(0, 0, -1), right: new V(1, 0, 0),
    steer: 0, nitro: 100, boosting: false, grounded: true, airT: 0, flip: 0, roll: 0, idx: 0, lap: 0, prog: 0, finished: false, time: 0, off: 0, stuck: 0, isPlayer: false, skill: 1, speed: 0,
  };
}
function placeFly(t, x, y, z, heading, speed, air) {
  t.pos.set(x, air ? y : heightAt(x, z), z); t.yaw = heading; t.pitch = 0; t.bank = 0; t.speed = speed; t.steer = 0;
  t.grounded = !air; t.wingT = air ? 1 : 0; t.prevS = -1e9; t.boosting = false; t.vel.set(0, 0, 0);
  t.q.setFromEuler(new THREE.Euler(0, heading, 0, 'YXZ')); basis(t); syncFly(t, 0);
}
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
function stepFly(t, dt, inp) {
  t.boosting = inp.nitro && t.nitro > 0 && !frozen && !t.grounded;
  if (t.boosting) t.nitro = Math.max(0, t.nitro - 30 * dt); else t.nitro = Math.min(100, t.nitro + 5 * dt);
  const hoop = M.hoops[Math.min(['play', 'count'].includes(state) ? gate : demoGate, M.hoops.length - 1)];
  if (t.grounded) {
    // runway: the motors spin up on their own, wings open, and it lifts off
    if (!frozen) t.speed = Math.min(t.speed + 21 * dt, 50);
    t.steer = damp(t.steer, inp.steer, 6, dt); t.yaw -= t.steer * 0.25 * dt * clamp(t.speed / 20, 0, 1);
    if (t.speed > 26) t.wingT = Math.min(1, t.wingT + dt * 2.2);
    if (t.speed > 36) {
      t.grounded = false; t.pitch = 0.16;
      if (t.isPlayer && state !== 'menu' && state !== 'done') { if (time < 1.1) setTimeout(() => pop('Lift off!'), (1.1 - time) * 1000); else pop('Lift off!'); Sound.boost(); shake = Math.max(shake, 0.35); }
      for (let k = 0; k < 18; k++) { const a = rand(0, 6.28); dust.emit(t.pos.x + Math.cos(a) * 2.2, t.pos.y + 0.2, t.pos.z + Math.sin(a) * 2.2, Math.cos(a) * 9, rand(0.5, 3), Math.sin(a) * 9, _c.set(M.ch.theme.sand), rand(0.6, 1.1), 0.4); }
    }
  } else {
    t.wingT = Math.min(1, t.wingT + dt * 2.2);
    t.kick = Math.max(0, (t.kick || 0) - dt); // boost rings: a short burst at full boost speed
    t.speed = t.kick > 0 ? Math.max(t.speed, damp(t.speed, 78, 3, dt)) : damp(t.speed, t.boosting ? 76 : 52, 0.9, dt);
    t.steer = damp(t.steer, inp.steer, 5, dt);
    t.yaw -= t.steer * 1.3 * dt;
    // up and down keys pitch; with no input, flight assist lines up with the next ring
    const pin = inp.ai ? 0 : (inp.up ? 1 : 0) - (inp.brake ? 1 : 0);
    let want = 0;
    if (pin) want = pin * 0.62;
    else if (hoop) want = clamp(Math.atan2(hoop.p.y - t.pos.y, Math.max(28, Math.hypot(hoop.p.x - t.pos.x, hoop.p.z - t.pos.z))), -0.55, 0.55) * (inp.ai ? 1.15 : 0.9);
    t.pitch = damp(t.pitch, want, 2.6, dt);
    t.bank = damp(t.bank, t.steer * 0.75, 5, dt);
  }
  const cp = Math.cos(t.pitch);
  t.vel.set(-Math.sin(t.yaw) * cp, Math.sin(t.pitch), -Math.cos(t.yaw) * cp).multiplyScalar(t.speed);
  t.pos.addScaledVector(t.vel, dt);
  const gh = heightAt(t.pos.x, t.pos.z);
  if (t.grounded) t.pos.y = gh;
  else if (t.pos.y < gh + 0.7) {
    t.pos.y = gh + 0.7;
    if (t.pitch < -0.1 && t.isPlayer && state === 'play') { Sound.hit(0.8); shake = Math.max(shake, 0.5); pop('Scrape!'); t.speed *= 0.75; }
    t.pitch = Math.max(t.pitch, 0.28);
  }
  if (t.pos.y > 165) { t.pos.y = 165; t.pitch = Math.min(t.pitch, 0); }
  for (const o of M.spires) {
    const dx = t.pos.x - o.x, dz = t.pos.z - o.z, d = Math.hypot(dx, dz), r = o.w * (t.pos.y - o.y < o.h * 0.75 ? 0.95 : 0.7) + 1.6;
    if (d >= r || t.pos.y > o.y + o.h + 1) continue;
    // push clear and glance off: the heading is mirrored across the rock's surface and points away from it
    const nx = dx / d, nz = dz / d; t.pos.x = o.x + nx * (r + 0.6); t.pos.z = o.z + nz * (r + 0.6);
    let hx = -Math.sin(t.yaw), hz = -Math.cos(t.yaw); const into = hx * nx + hz * nz;
    if (into < 0) { hx -= 2 * into * nx; hz -= 2 * into * nz; }
    hx += nx * 0.5; hz += nz * 0.5; t.yaw = Math.atan2(-hx, -hz); t.steer = 0;
    if (t.bumpT <= 0) { t.speed = Math.max(28, t.speed * 0.7); t.bumpT = 0.6; if (t.isPlayer && state === 'play') { Sound.hit(0.9); shake = Math.max(shake, 0.6); pop('Bonk!'); } }
  }
  for (const a of M.arches) { // the slab over an arch: glance off its underside (or its top)
    _f.copy(t.pos).sub(a.p); const along = _f.x * a.n.x + _f.z * a.n.z, side = _f.x * a.side.x + _f.z * a.side.z;
    if (Math.abs(along) > 5.5 || Math.abs(side) > a.half || t.pos.y < a.yb - 1.6 || t.pos.y > a.yt + 1.6) continue;
    const below = t.pos.y < (a.yb + a.yt) / 2;
    t.pos.y = below ? a.yb - 1.7 : a.yt + 1.7; t.pitch = below ? Math.min(t.pitch, -0.15) : Math.max(t.pitch, 0.15);
    if (t.bumpT <= 0) { t.speed = Math.max(28, t.speed * 0.75); t.bumpT = 0.6; if (t.isPlayer && state === 'play') { Sound.hit(0.9); shake = Math.max(shake, 0.6); pop('Bonk!'); } }
  }
  t.bumpT = (t.bumpT || 0) - dt;
  const lim = SIZE / 2 - 14;
  for (const k of ['x', 'z']) if (Math.abs(t.pos[k]) > lim) { // world edge: turn back towards the middle
    t.pos[k] = Math.sign(t.pos[k]) * lim; t.yaw += wrap(Math.atan2(t.pos.x, t.pos.z) - t.yaw) * Math.min(1, 4 * dt);
  }
  t.q.setFromEuler(_e.set(t.grounded ? 0 : t.pitch, t.yaw, -t.bank)); basis(t);
  t.w.set(0, 0, 0); t.airT = 0; t.flip = t.roll = 0;
}
function syncFly(t, dt) {
  t.root.position.copy(t.pos); t.root.quaternion.copy(t.q);
  const k = t.wingT, e = k * k * (3 - 2 * k);
  t.wings.forEach((w) => { w.scale.set(0.04 + 0.96 * e, 1, 0.4 + 0.6 * e); w.rotation.z = (w.position.x > 0 ? 1 : -1) * (1 - e) * 0.5; });
  t.wheels.forEach((w) => { w.p.rotation.z = Math.sign(w.x) * e * Math.PI / 2; w.p.position.y = (w.y0 ?? 0.42) + e * 0.05; w.spin -= (t.grounded ? t.speed / 0.42 : 4) * dt; w.w.rotation.x = w.spin; });
  t.padMat.opacity = e * (0.75 + 0.25 * Math.sin(performance.now() * 0.02));
  t.flames.forEach((f) => { f.scale.set(1, 1, 0.35 + (t.grounded ? 0.3 : 0.9) * clamp(t.speed / 52, 0, 1) + (t.boosting ? 1.5 : 0) + Math.random() * 0.25); });
  if (!dt) return;
  if (t.grounded && t.speed > 9) for (const s of [-1, 1]) { _r.set(s * 0.98, 0.1, 1.9).applyQuaternion(t.q).add(t.pos); dust.emit(_r.x, _r.y, _r.z, t.vel.x * 0.2 + rand(-2, 2), rand(0.5, 2.5), t.vel.z * 0.2 + rand(-2, 2), _c.set(M.ch.theme.sand), rand(0.4, 0.9), 0.3); }
  if (t.boosting) for (const s of [-1, 1]) { _r.set(s * 0.55, 0.5, 3).applyQuaternion(t.q).add(t.pos); sparks.emit(_r, _f.copy(t.vel).multiplyScalar(0.4), Math.random() < 0.5 ? 0x19d3ff : 0xffffff, 0.25, 1.6); }
}

/* ---------------- game state ---------------- */
let state = 'menu', chIdx = clamp(store.get('mt-ch', 6), 0, CHALS.length - 1), truckIdx = clamp(store.get('mt-truck', 0), 0, 2);
let trucks = [], player = null, time = 0, count = 0, lastBeep = 9, paused = false, shake = 0, frozen = false, auto = false, endT = 0;
let skyT = 0, fovKick = 0, demoGate = 0, hits = 0, score = 0, combo = 0, comboT = 0, crushed = 0, gate = 0, best = 0, jumps = [], jumpWait = 0, bestTrick = 0;
const daily = dailyGoal('mt', [
  { text: 'Win a Canyon Race', ch: 0, test: (q) => q.id === 'race' && q.stars === 3 },
  { text: 'Score 8,000 in Car Crush', ch: 1, test: (q) => q.id === 'crush' && q.v >= 8000 },
  { text: 'Jump 170 m in Mega Jump', ch: 4, test: (q) => q.id === 'jump' && q.v >= 170 },
  { text: 'Finish Wild Dash in 75 seconds', ch: 3, test: (q) => q.id === 'dash' && q.v && q.v <= 75 },
  { text: 'Score 7,000 in the Big Air Show', ch: 2, test: (q) => q.id === 'air' && q.v >= 7000 },
  { text: 'Beat Goliath', ch: 5, test: (q) => q.id === 'boss' && q.stars === 3 },
  { text: 'Smash 18 things in Car Crush', ch: 1, test: (q) => q.id === 'crush' && crushed >= 18 },
  { text: 'Fly Sky Rush level 4 in under 28 seconds', ch: 6, lvl: 4, test: (q) => q.lvl === 4 && q.v && q.v <= 28 },
  { text: 'Get all 3 stars on Sky Rush level 3', ch: 6, lvl: 3, test: (q) => q.lvl === 3 && q.stars === 3 },
]);
const chalStars = () => Object.values(store.get('mt-best', {})).reduce((n, v) => n + (v.stars || 0), 0);
const totalStars = () => chalStars() + daily.bonus; // daily goals count towards garage parts
// Line icons, drawn the same on every system (no emoji).
const svgI = (d, fill) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
const I = {
  star: svgI('<path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.2l-5.8 3.2 1.2-6.5L2.6 9.4l6.5-.8z"/>', true),
  play: svgI('<path d="M7 4.5v15l12.5-7.5z"/>', true),
  retry: svgI('<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4"/><path d="M4.5 3.8v4.6h4.6"/>'),
  grid: svgI('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
  lock: svgI('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>'),
  gear: svgI('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5"/>'),
  paint: svgI('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.8-.9 1.5-1.9-.4-1.2.2-2.3 1.6-2.3H17a3.5 3.5 0 0 0 3.5-3.5C20.5 7.3 16.7 3.5 12 3.5z"/><circle cx="8" cy="11" r="1.1" fill="currentColor"/><circle cx="11.5" cy="7.6" r="1.1" fill="currentColor"/><circle cx="15.6" cy="9" r="1.1" fill="currentColor"/>'),
  home: svgI('<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/>'),
  back: svgI('<path d="M15 5l-7 7 7 7"/>'),
  left: svgI('<path d="M15.5 4.5 8 12l7.5 7.5"/>'), right: svgI('<path d="M8.5 4.5 16 12l-7.5 7.5"/>'),
  ring: svgI('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>'),
  clock: svgI('<circle cx="12" cy="12.5" r="8"/><path d="M12 8v4.8l3 1.8M9.5 2.8h5"/>'),
  flag: svgI('<path d="M5.5 21V4M5.5 4.5h12l-2.5 4 2.5 4h-12"/>'),
  trophy: svgI('<path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0zM7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13.5V17M8.5 20.5h7M9.5 17h5v3.5h-5z"/>'),
  car: svgI('<path d="M3.5 15.5v-3l2.2-4.5h12.6l2.2 4.5v3z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>'),
  crash: svgI('<path d="M12 2.5l2 5.5 5.5-2-2.5 5 4.5 3-5.7.7.7 5.8-4.5-3.8-4.5 3.8.7-5.8-5.7-.7 4.5-3-2.5-5 5.5 2z"/>'),
  flip: svgI('<path d="M5 14a7 7 0 1 1 12.3 4.5"/><path d="M17.5 14.5v4.3h-4.3"/>'),
  bus: svgI('<rect x="3.5" y="5.5" width="17" height="11" rx="2"/><path d="M3.5 11h17M8 5.5V11M13 5.5V11"/><circle cx="7.5" cy="18" r="1.6"/><circle cx="16.5" cy="18" r="1.6"/>'),
  skull: svgI('<path d="M12 3a7.5 7.5 0 0 0-4.5 13.5V20h9v-3.5A7.5 7.5 0 0 0 12 3z"/><circle cx="9.3" cy="11" r="1.5" fill="currentColor"/><circle cx="14.7" cy="11" r="1.5" fill="currentColor"/>'),
  rocket: svgI('<path d="M12 2.8c3.5 2.5 5 6 5 10l-2.2 3.2H9.2L7 12.8c0-4 1.5-7.5 5-10z"/><circle cx="12" cy="9.5" r="1.8"/><path d="M9.5 18.5 12 21.5l2.5-3"/>'),
  cal: svgI('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
  fire: svgI('<path d="M12 21.5c-3.9 0-6.5-2.6-6.5-6.2 0-3.9 3.3-5.6 3.9-9.8 2.3 1.4 3.5 3.3 3.6 5.6 1-.7 1.6-1.8 1.8-3.2 2.2 1.8 3.7 4.4 3.7 7.4 0 3.6-2.6 6.2-6.5 6.2z"/>'),
  check: svgI('<path d="M4.5 12.5 9.5 17.5 19.5 6.5"/>'),
  off: svgI('<path d="M6 6l12 12M18 6 6 18"/>'),
};
const CH_ICON = { race: I.flag, crush: I.crash, air: I.flip, dash: I.car, jump: I.bus, boss: I.skull, sky: I.rocket };
const starRow = (n, of = 3) => `<span class="srow">${Array.from({ length: of }, (_, k) => `<span class="${k < n ? 'on' : ''}">${I.star}</span>`).join('')}</span>`;
const skyGuide = coach('mt-sky', [
  { keys: ['A', 'D'], touch: `${I.left}${I.right}`, text: 'Steer to the next ring', when: () => !player.grounded, done: () => down('ArrowLeft', 'KeyA', 'TouchL', 'ArrowRight', 'KeyD', 'TouchR') },
  { keys: ['W', 'S'], touch: 'DIVE', text: isTouch ? 'Hold to drop lower' : 'Climb and dive', when: () => !player.grounded && gate >= 2, done: () => down('ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'TouchB') },
  { keys: ['Space'], touch: 'NITRO', text: 'Boost', when: () => !player.grounded && gate >= 3, done: () => player.boosting },
]);
const coachFor = () => (CH().id === 'sky' ? skyGuide : guide);
const guide = coach('mt', [
  { keys: ['W', '↑'], text: 'Hold for gas', done: () => player.speed > 14 },
  { keys: ['A', 'D'], touch: `${I.left}${I.right}`, text: 'Steer', done: () => down('ArrowLeft', 'KeyA', 'TouchL', 'ArrowRight', 'KeyD', 'TouchR') },
  { keys: ['Space'], touch: 'NITRO', text: 'Nitro boost', done: () => player.boosting },
  { keys: ['S'], touch: 'FLIP', text: 'Hold in the air to backflip', when: () => player.airT > 0.12, done: () => Math.abs(player.flip) > 1.5, max: 5 },
]);
/* ---------------- Sky Rush ladder: progress, stars, unlocks ---------------- */
// Saved as 'mt-sky': s = stars per level, t = best time per level, skin = Volt Star colour. Level 4 is the original
// Sky Rush route, so its result still goes into 'mt-best'.sky too (the 7-challenge stars keep working).
const SKY = 6, NL = LEVELS.length;
function skyData() {
  let d = store.get('mt-sky', null);
  if (!d) { const old = store.get('mt-best', {}).sky; d = { s: [], t: [] }; if (old?.stars) { d.s[3] = old.stars; d.t[3] = old.v ?? null; } }
  return { s: LEVELS.map((_, i) => d.s?.[i] || 0), t: LEVELS.map((_, i) => d.t?.[i] ?? null), skin: d.skin || 0 };
}
const skyStars = (d = skyData()) => d.s.reduce((a, b) => a + b, 0);
const skyOpen = (d = skyData()) => Math.min(NL, d.s.reduce((m, v, i) => (v > 0 ? i + 2 : m), 1)); // highest level you may play
function skyNext(d = skyData()) { // next unplayed level, else the first one short of three stars
  const open = skyOpen(d);
  for (let n = 1; n <= open; n++) if (!d.s[n - 1]) return n;
  for (let n = 1; n <= NL; n++) if (d.s[n - 1] < 3) return n;
  return NL;
}
const skinOf = (d = skyData()) => { const k = SKINS[d.skin] && skyStars(d) >= SKINS[d.skin].need ? d.skin : 0; return SKINS[k]; };
let skyLvl = skyNext();
const starTimes = (L) => STAR_TIMES[L.n - 1] || [Math.round(L.rings * (L.gap || 100) / 46 + 8), Math.round(L.rings * (L.gap || 100) / 56 + 5)];
const TIPS = {
  steer: ['Steer through the rings with A D. Height is automatic.', 'Steer through the rings with the arrows. Height is automatic.'],
  climb: ['High and low rings: W climbs, S dives under the arch.', 'High and low rings: hold DIVE to drop under the arch.'],
  spires: ['Weave between the rock spires. Let go and flight assist lines up each ring.'],
  boost: ['Pink rings give a free boost. Space boosts too.', 'Pink rings give a free boost. NITRO boosts too.'],
  arch: ['Stay low and fly under the rock arch!'],
  move: ['Some rings slide. Aim where they are going.'],
  night: ['Night flight: follow the glowing rings and the arrow.'],
};
const skyCache = {};
function skyChal(n) {
  return (skyCache[n] ||= (() => {
    const L = LEVELS[n - 1], st = starTimes(L), tip = TIPS[L.tip] || ['3 stars: beat the time and fly through every ring.'];
    return { ...CHALS[SKY], name: `Level ${n}`, lvl: L, theme: THEMES[L.theme], hoops: L.rings, time: Math.max(90, Math.ceil(st[0] * 2)), stars: st, goal: tip[isTouch && tip[1] ? 1 : 0] };
  })());
}
const CH = () => (state === 'garage' ? CHALS[0] : chIdx === SKY ? skyChal(skyLvl) : CHALS[chIdx]);
function pop(html) { if (state === 'menu') return; const d = document.createElement('div'); d.textContent = html; $('pop').prepend(d); setTimeout(() => d.remove(), 1500); while ($('pop').children.length > 3) $('pop').lastChild.remove(); }

function landed(t, air, clean) {
  const hard = air > 0.35;
  if (hard) {
    for (let k = 0; k < 14; k++) { const a = rand(0, 6.28); dust.emit(t.pos.x + Math.cos(a) * 2, t.pos.y - 1.7, t.pos.z + Math.sin(a) * 2, Math.cos(a) * 7, rand(1, 4), Math.sin(a) * 7, _c.set(M.ch.theme.sand), rand(0.7, 1.3), 0.42); }
    if (t.isPlayer && state !== 'menu') { Sound.land(clamp(air / 1.5, 0.3, 1)); shake = Math.max(shake, clamp(air * 0.35, 0.1, 0.8)); }
  }
  if (!t.isPlayer || state !== 'play') return;
  const flips = Math.floor(Math.abs(t.flip) / 6.283 + 0.22), rolls = Math.floor(Math.abs(t.roll) / 6.283 + 0.22);
  const ch = CH();
  if (ch.id === 'jump') {
    if (t.ramp && t.takeoff.z < M.lip + 6 && jumpWait <= 0) {
      const d = Math.max(0, M.lip - t.pos.z);
      jumps.push(d); const rec = d > best; best = Math.max(best, d);
      banner(d.toFixed(1) + ' m', false); pop(rec && jumps.length > 1 ? 'Best so far!' : clean ? 'Clean landing' : 'Crash landing!'); Sound.win(); jumpWait = 3;
    }
    return;
  }
  if (!clean) { if (flips + rolls || air > 1.2) pop('Wiped out! No points'); return; }
  if (flips || rolls) t.nitro = Math.min(100, t.nitro + 35 * (flips + rolls));
  if (ch.id !== 'air') { if (flips || rolls) pop(`${flips ? `${flips}× flip` : `${rolls}× roll`}: nitro up!`); return; }
  if (air < 0.7) return;
  const pts = Math.round((air * 250 + t.peak * 30 + flips * 1000 * flips + rolls * 800 * rolls) / 10) * 10;
  score += pts; bestTrick = Math.max(bestTrick, pts);
  if (t.isPlayer && state === 'play' && air > 0.9) Sound.crowd(clamp(air / 2, 0.4, 1));
  pop(`${[flips && (flips > 1 ? `${flips}× backflip` : 'Backflip'), rolls && (rolls > 1 ? `${rolls}× barrel roll` : 'Barrel roll')].filter(Boolean).join(' + ') || 'Big air'}  +${pts}`);
  if (flips + rolls) Sound.pickup();
}

function hitProps(t) {
  for (const p of M.props) {
    if (p.done) { if (p.sq > p.to) { p.sq = Math.max(p.to, p.sq - 0.09); p.g.scale.y = p.sq; } continue; }
    const dx = t.pos.x - p.x, dz = t.pos.z - p.z;
    // buses are long: measure along and across
    const ca = Math.cos(p.a), sa = Math.sin(p.a), along = Math.abs(dx * sa + dz * ca), across = Math.abs(dx * ca - dz * sa);
    if (p.type === 'bus' ? along > 6.6 || across > 3.2 : dx * dx + dz * dz > p.r * p.r) continue;
    if (t.pos.y - RW - REST - p.y > p.tall || t.vel.length() < 4) continue;
    p.done = true; p.to = p.type === 'barrel' ? 0.05 : 0.32;
    throwBits(p.x, p.y, p.z, p.color, p.type === 'bus' ? 16 : 9, t.vel);
    t.vel.multiplyScalar(0.97); t.vel.y = Math.max(t.vel.y, p.type === 'bus' ? 5.5 : 3.6);
    if (p.type === 'barrel') {
      _r.set(p.x, p.y + 1, p.z); sparks.burst(_r, 0xff7a1a, 60, 17, 0.8, 6); t.vel.y = Math.max(t.vel.y, 9); t.nitro = 100; p.g.visible = false;
    }
    if (!t.isPlayer || state !== 'play') continue;
    crushed++;
    p.type === 'barrel' ? Sound.boom() : Sound.crush(); shake = Math.max(shake, 0.35);
    t.nitro = Math.min(100, t.nitro + 10);
    if (CH().id === 'crush') {
      combo++; comboT = 2.6; const mul = Math.min(6, combo), pts = Math.round(p.pts * mul * t.look.smash / 10) * 10; score += pts;
      pop(`${p.type === 'barrel' ? 'KABOOM' : p.type === 'bus' ? 'BUS FLAT' : 'CRUSH'} +${pts}${mul > 1 ? `  ×${mul}` : ''}`);
    }
  }
}

/* ---------------- drivers ---------------- */
function playerInput() {
  let s = 0;
  if (down('ArrowLeft', 'KeyA', 'TouchL')) s--;
  if (down('ArrowRight', 'KeyD', 'TouchR')) s++;
  const brake = down('ArrowDown', 'KeyS', 'TouchB');
  return { steer: s, brake, up: down('ArrowUp', 'KeyW'), gas: isTouch ? !brake : down('ArrowUp', 'KeyW'), nitro: down('Space', 'ShiftLeft', 'ShiftRight', 'TouchN') };
}
function driveTo(t, x, z, vWant, nitro) {
  const d = wrap(Math.atan2(-(x - t.pos.x), -(z - t.pos.z)) - headingOf(t)), far = Math.abs(d) > 1.2;
  const v = far ? Math.min(vWant, 16) : vWant;
  return { steer: clamp(-d * 2.6, -1, 1), gas: t.speed < v, brake: t.speed > v + 7, nitro: nitro && Math.abs(d) < 0.15 && t.speed < v, ai: true };
}
function aiInput(t, dt) {
  const ch = M.ch, path = M.path;
  if (ch.map === 'track') {
    const i = t.idx, sp = Math.max(0, t.speed);
    let k = 0; for (let j = 4; j < 14 + sp * 0.75; j += 3) k = Math.max(k, path.K[(i + j) % path.N]);
    const vWant = Math.min(90, Math.sqrt(30 * 10 / Math.max(0.02, k)) * t.skill);
    const la = (i + 7 + Math.floor(sp * 0.32)) % path.N, p = path.P[la];
    t.laneT = (t.laneT || 0) - dt; if (t.laneT <= 0) { t.laneT = rand(2, 5); t.laneTo = rand(-5, 5); }
    t.lane = damp(t.lane, t.laneTo, 0.8, dt);
    return driveTo(t, p.x + path.R[la][0] * t.lane, p.z + path.R[la][1] * t.lane, vWant, k < 0.05 && t.nitro > 30);
  }
  if (ch.map === 'wild') { const g = M.gates[Math.min(gate, M.gates.length - 1)]; return driveTo(t, g.x, g.z, 46, true); }
  if (ch.map === 'sky') { const h = M.hoops[Math.min(['play', 'count'].includes(state) ? gate : demoGate, M.hoops.length - 1)].p, d = wrap(Math.atan2(-(h.x - t.pos.x), -(h.z - t.pos.z)) - headingOf(t));
    if (t.isPlayer && auto === 'human') { // test stand-in for a keyboard player: on/off steering, a reaction delay, flight assist, no nitro
      t.hT = (t.hT || 0) - dt; if (t.hT <= 0) { t.hT = 0.18; t.hS = Math.abs(d) < 0.06 ? 0 : -Math.sign(d); }
      return { steer: t.hS || 0, nitro: false, ai: false };
    } return { steer: clamp(-d * 2.4, -1, 1), nitro: Math.abs(d) < 0.12 && t.nitro > 45, ai: true }; }
  if (ch.map === 'jump') { const i = driveTo(t, 0, t.pos.z - 40, 120, t.pos.z < 250); i.nitro = t.pos.z < 250; return i; }
  // arenas: pick a target and line up with it
  if (ch.id === 'crush') {
    let b = null, bd = 1e9; for (const p of M.props) if (!p.done) { const dx = p.x - t.pos.x, dz = p.z - t.pos.z, d = Math.hypot(dx, dz) * (1.6 - (dx * t.fwd.x + dz * t.fwd.z) / (Math.hypot(dx, dz) || 1)); if (d < bd) { bd = d; b = p; } }
    return b ? driveTo(t, b.x, b.z, 30, false) : driveTo(t, 0, 0, 20, false);
  }
  t.rk ??= 0; const r = M.ramps[t.rk % M.ramps.length];
  t.wp ??= 0;
  const sx = r.x - r.fx * 34, sz = r.z - r.fz * 34;
  if (t.wp === 0) { if (Math.hypot(sx - t.pos.x, sz - t.pos.z) < 12) t.wp = 1; return driveTo(t, sx, sz, 26, false); }
  if (t.airT > 0.25 || Math.hypot(r.x - t.pos.x, r.z - t.pos.z) > 70) { t.wp = 0; t.rk++; }
  const o = driveTo(t, r.x + r.fx * 12, r.z + r.fz * 12, 60, true);
  return o;
}

/* ---------------- flow ---------------- */
function setup(menu) {
  const old = trucks.map((t) => t.root);
  const ch = CH();
  buildMap(ch);
  trucks = [];
  if (ch.id === 'race' && state !== 'garage') RIVALS.forEach((r, i) => { const t = makeTruck(r); t.skill = [0.91, 0.945, 0.975][i]; trucks.push(t); });
  if (ch.id === 'boss') { const t = makeTruck(BOSS); t.skill = 0.965; trucks.push(t); }
  trucks.sort(() => Math.random() - 0.5);
  player = ch.id === 'sky' && state !== 'garage' ? makeFlyer({ ...VOLT, ...skinOf(), name: VOLT.name }) : makeTruck(lookFor(TRUCKS, truckIdx)); player.isPlayer = true; trucks.push(player);
  old.forEach((r) => { scene.remove(r); disposeTree(r); }); // after the new ones exist, so their shaders are still warm
  if (ch.map === 'track') {
    const p = M.path;
    trucks.forEach((t, i) => { const back = 7 + Math.floor(i / 2) * 6, k = p.N - back, o = i % 2 ? 5 : -5; place(t, p.P[k].x + p.R[k][0] * o, p.P[k].z + p.R[k][1] * o, p.H[k]); t.idx = k; t.lap = -1; t.prog = -back; t.lane = t.laneTo = o; });
  } else resetPlayer(true);
  score = combo = comboT = crushed = gate = demoGate = best = jumpWait = bestTrick = hits = skyT = 0; jumps = []; time = 0; endT = 0;
  if (menu) orbit = 0;
  snapCam();
}
function resetPlayer(start) {
  const t = player, p = M.path, ch = CH();
  if (ch.map === 'sky') {
    if (start || !gate) return placeFly(t, 0, 0, 340, 0, 0, false);
    const a = M.hoops[gate - 1].p, b = M.hoops[Math.min(gate, M.hoops.length - 1)].p;
    return placeFly(t, a.x, a.y, a.z, Math.atan2(-(b.x - a.x), -(b.z - a.z)), 44, true);
  }
  if (ch.map === 'track') { const i = t.idx; place(t, p.P[i].x, p.P[i].z, p.H[i]); } else if (ch.map === 'wild') {
    if (start) place(t, p.P[0].x, p.P[0].z, p.H[0]); else { const a = gate ? M.gates[gate - 1] : { x: p.P[0].x, z: p.P[0].z }, b = M.gates[Math.min(gate, M.gates.length - 1)]; place(t, a.x, a.z, Math.atan2(-(b.x - a.x), -(b.z - a.z))); }
  } else if (ch.map === 'jump') { place(t, 0, 385, 0); t.nitro = 100; } else if (start) place(t, 0, 128, 0); else place(t, t.pos.x, t.pos.z, headingOf(t));
}
function start() {
  Sound.setHold(false); silence(false); Sound.ensure(); Portal.playStart();
  paused = false; state = 'count'; setup();
  count = 3; lastBeep = 9;
  for (const id of ['menu', 'garage', 'levels', 'result', 'pause']) $(id).hidden = true;
  $('hud').hidden = $('pauseBtn').hidden = false;
  $('touch').classList.add('on'); $('pop').innerHTML = '';
  const ch = CH();
  $('goal').innerHTML = ch.lvl ? `<b>Level ${ch.lvl.n} · ${ch.lvl.name}</b><br>${ch.goal}` : ch.goal;
  Sound.engineOff(); Sound.engineOn(engineKind()); Sound.startMusic();
  $('tBrake').innerHTML = CH().id === 'sky' ? 'DIVE' : 'BRAKE<br>FLIP';
}
const engineKind = () => (CH().id === 'sky' ? 'jet' : 'truck');
const starsFor = (n) => starRow(n);
function dailyHtml() {
  const n = daily.streak, g = daily.goal;
  const locked = g.lvl && !daily.done && g.lvl > skyOpen();
  return `<b>${I.cal} Today</b><span>${g.text}</span><i>${daily.done ? `${I.check} Done` : locked ? `${I.lock} Unlock level ${g.lvl} first` : `+1 ${I.star}`}${n > 0 ? ` · ${I.fire} ${n}` : ''}</i>`;
}
function showMenu() {
  Sound.setHold(false); silence(false); Portal.playStop(); guide.hide(); skyGuide.hide();
  state = 'menu'; paused = false;
  $('menu').hidden = false; $('garage').hidden = $('levels').hidden = true; $('result').hidden = $('pause').hidden = $('hud').hidden = $('pauseBtn').hidden = true;
  $('touch').classList.remove('on'); $('pop').innerHTML = '';
  Sound.engineOff();
  setup(true);
  renderMenu();
}
const fmtSec = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
const fmtBest = (ch, v) => (ch.id === 'jump' ? v.toFixed(1) + ' m' : ['crush', 'air'].includes(ch.id) ? v.toLocaleString('en') + ' pts' : fmtTime(v));
function renderMenu() {
  const b = store.get('mt-best', {}), d = skyData();
  $('total').innerHTML = `${I.star} ${skyStars(d)} / ${NL * 3} Sky Rush · ${chalStars() - (store.get('mt-best', {}).sky?.stars || 0)} / ${(CHALS.length - 1) * 3} challenges`; $('daily').innerHTML = dailyHtml();
  $('chalOpts').innerHTML = CHALS.map((c, i) => `<button class="opt ${i === chIdx ? 'on' : ''}" data-i="${i}" title="${c.note}"><span class="ci">${CH_ICON[c.id]}</span><b>${c.name}</b><span class="stars">${c.id === 'sky' ? `${starRow(1, 1)} ${skyStars(d)} / ${NL * 3}` : starsFor(b[c.id]?.stars || 0)}</span></button>`).join('');
  const ch = CHALS[chIdx], best = b[ch.id]?.v, sky = ch.id === 'sky';
  if (sky) { const n = skyNext(d), L = LEVELS[n - 1]; $('goName').textContent = 'Play Sky Rush'; $('goNote').textContent = `Level ${n} · ${L.name}${d.s[n - 1] ? ` · best ${fmtTime(d.t[n - 1])}` : ''}`; } else { $('goName').textContent = 'Play ' + ch.name; $('goNote').textContent = best != null ? `${ch.note} · best ${fmtBest(ch, best)}` : ch.note; }
  $('truckRow').hidden = sky; $('toLevels').hidden = !sky; $('toGarage').hidden = sky;
  const k = (s) => s.split(' ').map((x) => `<kbd>${x}</kbd>`).join('');
  $('keysDesk').innerHTML = sky ? `${k('A D')} steer · ${k('W')} climb · ${k('S')} dive · ${k('Space')} boost · ${k('P')} pause<br>Let go and flight assist lines you up with the next ring.`
    : `${k('W')} gas · ${k('S')} brake · ${k('A D')} steer · ${k('Space')} nitro · ${k('R')} reset · ${k('P')} pause<br>In the air: hold ${k('S')} to backflip, ${k('A')}/${k('D')} to roll. Let go before you land.`;
  $('keysTouch').innerHTML = sky ? 'Steer with the arrows. Flight assist finds the rings. DIVE drops you lower, NITRO boosts.' : 'Gas is automatic. In the air, hold FLIP to backflip or the arrows to roll. Let go before you land.';
  $('truckOpts').innerHTML = TRUCKS.map((t, i) => `<button class="opt ${i === truckIdx ? 'on' : ''}" data-i="${i}"><span class="dot" style="background:${hex(lookFor(TRUCKS, i).color)}"></span> ${t.name}<small>${t.note}</small></button>`).join('');
}
// Level select: 20 tiles (stars, lock), and the Volt Star colours the stars unlock.
function showLevels() {
  $('menu').hidden = $('result').hidden = true; $('levels').hidden = false;
  renderLevels();
}
function renderLevels(msg) {
  const d = skyData(), open = skyOpen(d), next = skyNext(d), total = skyStars(d), skin = skinOf(d);
  $('lvTotal').innerHTML = `${I.star} ${total} / ${NL * 3}`;
  $('lvGrid').innerHTML = LEVELS.map((L) => {
    const n = L.n, lk = n > open, st = d.s[n - 1];
    return `<button title="${lk ? 'Locked' : `${L.name}${d.t[n - 1] ? ' · best ' + fmtTime(d.t[n - 1]) : ''}`}" class="lv ${L.theme}${L.showcase ? ' show' : ''}${n === next ? ' next' : ''}${lk ? ' locked' : ''}" data-n="${n}" aria-label="Level ${n}: ${L.name}${lk ? ', locked' : `, ${st} stars`}">`
      + `<b>${n}${lk ? `<span class="lk">${I.lock}</span>` : ''}</b>${lk ? '' : starRow(st)}<small class="nm">${L.name}</small></button>`;
  }).join('');
  const up = SKINS.find((k) => k.need > total);
  $('lvSkins').innerHTML = SKINS.map((k, i) => { const lk = total < k.need; return `<button class="sk${k === skin ? ' on' : ''}${lk ? ' locked' : ''}" data-k="${i}" style="--c:${hex(k.color)};--t:${hex(k.trim)}" aria-label="${k.name}${lk ? `, needs ${k.need} stars` : ''}" title="${k.name}${lk ? ` · ${k.need} ★` : ''}">${lk ? I.lock : ''}</button>`; }).join('');
  $('lvNote').innerHTML = msg || (up ? `<b>${skin.name}</b> · next colour at ${up.need} ${I.star} (you have ${total})` : `<b>${skin.name}</b> · every colour unlocked!`);
}
$('levels').addEventListener('click', (e) => {
  const t = e.target.closest('[data-n]'), k = e.target.closest('[data-k]');
  Sound.ensure();
  if (t) {
    const n = +t.dataset.n;
    if (n > skyOpen()) { Sound.hit(0.3); t.classList.remove('nope'); void t.offsetWidth; t.classList.add('nope'); return renderLevels(`Finish level ${n - 1} to unlock level ${n}`); }
    Sound.pick(); skyLvl = n; chIdx = SKY; store.set('mt-ch', SKY); $('levels').hidden = true; start();
  } else if (k) {
    const i = +k.dataset.k, d = skyData(), total = skyStars(d);
    if (total < SKINS[i].need) { Sound.hit(0.3); return renderLevels(`Earn ${SKINS[i].need} ${I.star} in Sky Rush to unlock <b>${SKINS[i].name}</b> (you have ${total})`); }
    Sound.pick(); saveSky({ ...d, skin: i }); renderLevels();
    if (state === 'menu' && CH().id === 'sky') { const old = player; scene.remove(old.root); disposeTree(old.root); player = makeFlyer({ ...VOLT, ...skinOf(), name: VOLT.name }); player.isPlayer = true; trucks = [player]; Object.assign(player, { pos: old.pos, q: old.q, yaw: old.yaw, pitch: old.pitch, bank: old.bank, speed: old.speed, grounded: old.grounded, wingT: old.wingT, vel: old.vel, nitro: old.nitro }); }
  }
});
$('lvBack').addEventListener('click', () => { Sound.ensure(); Sound.pick(); $('levels').hidden = true; showMenu(); });
$('toLevels').addEventListener('click', () => { Sound.ensure(); Sound.pick(); showLevels(); });
const saveSky = (d) => store.set('mt-sky', { s: d.s, t: d.t, skin: d.skin });
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

/* ---------------- garage ---------------- */
let spinV = 0.35, drag = null;
function showGarage() {
  $('menu').hidden = true; $('garage').hidden = false;
  state = 'garage'; setup();
  // park on the stretch of road furthest from ramps and the start arch, so nothing blocks the view
  const P = M.path, far = (i) => Math.min(...[P.P[0], P.P[6], ...M.ramps, ...M.props].map((o, k) => Math.hypot(o.x - P.P[i].x, o.z - P.P[i].z) * (k < 2 ? 0.5 : 1)));
  let b = 0; for (let i = 0; i < P.N; i += 4) if (far(i) > far(b)) b = i;
  place(player, P.P[b].x, P.P[b].z, P.H[b]); player.idx = b;
  orbit = headingOf(player) + 2.2; spinV = 0.35;
  renderGarage();
}
function renderGarage() {
  const look = lookFor(TRUCKS, truckIdx), stars = totalStars();
  $('gLock').hidden = true;
  $('gTrucks').innerHTML = TRUCKS.map((t, i) => `<button class="opt ${i === truckIdx ? 'on' : ''}" data-t="${i}">${t.name}</button>`).join('');
  $('gOpts').innerHTML = OPTIONS.map((o) => `<div class="lbl">${o.label}</div><div class="${o.colors ? 'sw' : 'chips'}">` + (o.colors
    ? o.colors.map((c) => { const off = o.key === 'glow' && !c, lk = lockOf(o, c, stars); return `<button class="${look[o.key] === c ? 'on' : ''}${lk ? ' lock' : ''}" data-k="${o.key}" data-v="${c}" style="background:${off ? '#222' : hex(c)}" aria-label="${o.label} ${off ? 'off' : hex(c)}">${off ? I.off : lk ? I.lock : ''}</button>`; })
    : o.list.map(([v, n]) => { const lk = lockOf(o, v, stars); return `<button class="${look[o.key] === v ? 'on' : ''}${lk ? ' lock' : ''}" data-k="${o.key}" data-v="${v}">${lk ? `${I.lock} ${n} ${lk} ★` : n}</button>`; })).join('') + '</div>').join('');
  if (document.activeElement !== $('gNum')) $('gNum').value = look.num;
}
function repaint() { // swap the truck model in place
  const old = player; scene.remove(old.root); disposeTree(old.root);
  player = makeTruck(lookFor(TRUCKS, truckIdx)); player.isPlayer = true; player.idx = old.idx; trucks = [player];
  place(player, old.pos.x, old.pos.z, headingOf(old)); renderGarage();
}
$('garage').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  Sound.ensure(); Sound.pick();
  if (b.dataset.t != null) { truckIdx = +b.dataset.t; store.set('mt-truck', truckIdx); repaint(); } else if (b.dataset.k) { const o = OPTIONS.find((q) => q.key === b.dataset.k), v = o.colors ? +b.dataset.v : b.dataset.v, lk = lockOf(o, v, totalStars());
    if (lk) { // locked part: say how to earn it, and offer an ad when the portal has ads switched on
      $('gLock').hidden = false; $('gLockTxt').textContent = `Earn ${lk} ★ to unlock ${o.colors ? o.label : o.list.find((q) => q[0] === v)[1]} (you have ${totalStars()})`;
      $('gAd').hidden = !Portal.ads; $('gAd').onclick = async () => { $('gAd').hidden = true; if (await Portal.rewarded()) { openPart(o, v); setCustom(truckIdx, { [o.key]: v }); repaint(); } else $('gLockTxt').textContent = 'No ad available right now'; };
      return;
    }
    setCustom(truckIdx, { [o.key]: v }); repaint();
  }
});
$('gNum').addEventListener('input', () => { const v = $('gNum').value.replace(/\D/g, '').slice(0, 2); $('gNum').value = v; setCustom(truckIdx, { num: v }); repaint(); });
$('gRandom').addEventListener('click', () => { randomCustom(truckIdx, totalStars()); repaint(); });
$('gReset').addEventListener('click', () => { resetCustom(truckIdx); repaint(); });
$('gDone').addEventListener('click', showMenu);
$('toGarage').addEventListener('click', () => { Sound.ensure(); Sound.pick(); showGarage(); });
$('c').addEventListener('pointerdown', (e) => { if (state === 'garage') drag = e.clientX; });
addEventListener('pointermove', (e) => { if (drag == null) return; orbit -= (e.clientX - drag) * 0.01; drag = e.clientX; spinV = 0; });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { drag = null; });

function finish() {
  if (state !== 'play') return;
  state = 'over'; endT = 1.8;
  const ch = CH();
  if (['crush', 'air'].includes(ch.id)) { banner("TIME'S UP!", true); Sound.beep(true); }
}
function showResult() {
  state = 'done'; Portal.playStop(); guide.hide(); skyGuide.hide(); demoGate = Math.min(gate, M.hoops.length - 1);
  Sound.engineOff();
  $('hud').hidden = $('pauseBtn').hidden = true; $('touch').classList.remove('on');
  const ch = CH(); let stars = 0, v = null, rows = [], low = false, title;
  if (ch.map === 'track') {
    const est = (t) => (t.finished ? t.time : time + ((ch.laps * M.path.N - t.prog) * 2) / 42);
    const order = [...trucks].sort((a, b) => est(a) - est(b)), pl = order.indexOf(player) + 1;
    stars = ch.id === 'boss' ? (pl === 1 ? 3 : est(player) - est(order[0]) < 4 ? 1 : 0) : Math.max(0, 4 - pl);
    v = player.time; low = true;
    title = pl === 1 ? (ch.id === 'boss' ? 'Giant slayer!' : 'You win!') : ch.id === 'boss' ? 'Goliath wins' : ordinal(pl) + ' place';
    rows = order.map((t, i) => ({ place: `<span class="medal m${i}">${i + 1}</span>`, name: t.name + (t.isPlayer ? ' (you)' : ''), info: (t.finished ? '' : '≈ ') + fmtTime(est(t)), me: t.isPlayer }));
  } else if (ch.id === 'dash') {
    low = true; const ok = gate >= M.gates.length; v = ok ? time : null;
    stars = ok ? ch.stars.filter((s) => time <= s).length : 0; title = ok ? 'Finished!' : 'Out of time';
    rows = [{ place: I.flag, name: 'Gates', info: `${gate} / ${M.gates.length}` }, { place: I.clock, name: 'Time', info: ok ? fmtTime(time) : '—', me: true }];
  } else if (ch.id === 'sky') {
    low = true; const ok = gate >= M.hoops.length, all = hits === M.hoops.length; v = ok ? time : null;
    stars = ok ? 1 + (time <= ch.stars[0] ? 1 : 0) + (time <= ch.stars[1] && all ? 1 : 0) : 0;
    title = !ok ? 'Out of time' : ch.lvl?.finale ? 'Road Star champion!' : stars === 3 ? 'Perfect flight!' : 'Level complete!';
    rows = [{ place: I.ring, name: 'Rings', info: `${hits} / ${M.hoops.length}`, me: all }, { place: I.clock, name: 'Time', info: ok ? fmtTime(time) : '—', me: true }];
  } else if (ch.id === 'jump') {
    v = best; stars = ch.stars.filter((s) => best >= s).length; title = best.toFixed(1) + ' m';
    rows = jumps.map((j, i) => ({ place: i + 1, name: 'Jump ' + (i + 1), info: j.toFixed(1) + ' m', me: j === best }));
  } else {
    v = score; stars = ch.stars.filter((s) => score >= s).length; title = score.toLocaleString('en') + ' points';
    rows = ch.id === 'crush' ? [{ place: I.crash, name: 'Smashed', info: `${crushed} / ${M.props.length}`, me: true }] : [{ place: I.flip, name: 'Best trick', info: bestTrick.toLocaleString('en'), me: true }];
  }
  const before = totalStars(), all = store.get('mt-best', {}), L = ch.lvl;
  let old = all[ch.id], pb = false, notes = [];
  const skyBefore = skyData();
  if (L) { // ladder: per-level stars and times; level 4 (the original route) also keeps the old Sky Rush record
    const d = skyData(), i = L.n - 1, oldT = d.t[i];
    old = { v: oldT, stars: d.s[i] };
    pb = v != null && (oldT == null || v < oldT);
    d.s[i] = Math.max(stars, d.s[i]); if (pb) d.t[i] = v;
    saveSky(d);
    const o0 = skyOpen(skyBefore), o1 = skyOpen(d), t0 = skyStars(skyBefore), t1 = skyStars(d);
    if (o1 > o0 && o1 === L.n + 1) notes.push(`${I.flag} Level ${o1} unlocked: ${LEVELS[o1 - 1].name}`);
    for (const k of SKINS) if (k.need > t0 && k.need <= t1) notes.push(`${I.paint} New Volt Star colour: ${k.name}`);
    if (stars && L.finale && !skyBefore.s[i]) notes.unshift(`${I.trophy} All ${NL} levels flown! Go back for every star.`);
    if (!notes.length) { const up = SKINS.find((k) => k.need > t1); if (up) notes.push(`${I.paint} ${up.name} colour at ${up.need} ${I.star} · you have ${t1}`); }
  }
  if (!L || L.classic) {
    const ob = all[ch.id];
    const p2 = v != null && v > 0 && (ob?.v == null || (low ? v < ob.v : v > ob.v));
    if (!L) { pb = p2; old = ob; }
    all[ch.id] = { v: p2 ? v : ob?.v ?? null, stars: Math.max(stars, ob?.stars || 0) };
    store.set('mt-best', all);
  }
  const dayDone = daily.check({ id: ch.id, stars, v, lvl: L?.n }), parts = unlockedBetween(before, totalStars());
  $('resDay').hidden = !dayDone; $('resDay').innerHTML = `${I.cal} Daily goal done! +1 bonus ${I.star} · ${I.fire} ${daily.streak} day streak`;
  if (parts.length) notes.push(`${I.paint} New in the garage: ${parts.join(', ')}`);
  $('resNew').hidden = !notes.length; $('resNew').innerHTML = notes.join('<br>');
  if (stars === 3 && (old?.stars || 0) < 3) Portal.celebrate();
  $('resStars').innerHTML = [1, 2, 3].map((k) => `<span class="${k <= stars ? '' : 'off'}">${I.star}</span>`).join('');
  $('resTitle').textContent = title;
  let sub;
  if (L) {
    const t = ch.stars;
    sub = `Level ${L.n} · ${L.name}<br><span class="goals"><span class="${stars >= 1 ? 'met' : ''}">${starRow(1, 1)} finish</span><span class="${stars >= 2 ? 'met' : ''}">${starRow(2, 2)} under ${fmtSec(t[0])}</span><span class="${stars >= 3 ? 'met' : ''}">${starRow(3, 3)} under ${fmtSec(t[1])}, every ring</span></span>`;
  } else {
    const need = ch.stars && stars < 3 ? ch.stars[stars] : null;
    sub = `${ch.name}${need == null ? '' : ` · next star: ${ch.id === 'jump' ? need + ' m' : ch.id === 'dash' ? 'under ' + need + ' s' : need.toLocaleString('en') + ' points'}`}`;
  }
  $('resSub').innerHTML = `${sub}${pb ? ' <span class="pb">NEW RECORD</span>' : ''}`;
  $('resTable').innerHTML = fitRows(rows);
  // buttons: on a ladder level "Next level" leads; otherwise "Try again"
  const again = $('again'), next = $('next'), menu = $('toMenu'), box = again.parentNode;
  const canNext = L && stars > 0 && L.n < NL;
  if (L) {
    next.hidden = !canNext; next.innerHTML = `Next level ${I.play}`; again.innerHTML = `${I.retry} Retry`; menu.innerHTML = `${I.grid} Levels`;
    next.className = 'btn'; again.className = canNext ? 'btn ghost' : 'btn'; menu.className = 'btn ghost';
    canNext ? box.append(next, again, menu) : box.append(again, menu, next);
  } else {
    next.hidden = false; next.innerHTML = `${CHALS[(chIdx + 1) % CHALS.length].name} ${I.play}`; again.innerHTML = `${I.retry} Try again`; menu.innerHTML = 'Menu';
    again.className = 'btn'; next.className = menu.className = 'btn ghost'; box.append(again, next, menu);
  }
  $('result').hidden = false;
  if (ch.map !== 'track') stars ? Sound.win() : Sound.lose();
}
function setPaused(p) {
  if (!['play', 'count'].includes(state)) return;
  paused = p; $('pause').hidden = !p; keys.clear(); p ? Portal.playStop() : Portal.playStart();
  // the sound hold keeps audio off until Resume, even if the player taps the pause screen or comes back to the tab
  if (p) { Sound.engineOff(); Sound.stopMusic(); Sound.setHold(true); silence(true); } else { Sound.setHold(false); silence(false); Sound.engineOn(engineKind()); Sound.startMusic(); last = performance.now(); }
}
const pick = (id, fn) => $(id).addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; fn(+b.dataset.i); Sound.ensure(); Sound.pick(); showMenu(); });
$('daily').addEventListener('click', () => {
  const g = daily.goal; chIdx = g.ch; store.set('mt-ch', chIdx); Sound.ensure(); Sound.pick();
  if (g.lvl && !daily.done && g.lvl <= skyOpen()) { skyLvl = g.lvl; start(); return; } // a Sky Rush level goal: straight into that level
  showMenu();
});
pick('chalOpts', (i) => { chIdx = i; store.set('mt-ch', i); });
pick('truckOpts', (i) => { truckIdx = i; store.set('mt-truck', i); });
$('go').addEventListener('click', () => { if (chIdx === SKY) skyLvl = skyNext(); start(); });
$('restart').addEventListener('click', start);
// Between rounds a portal may show a short ad first.
let waiting = false;
async function replay(step) { if (waiting) return; waiting = true; try { await Portal.midgame(); } finally { waiting = false; } if (step && chIdx === SKY) skyLvl = Math.min(NL, skyLvl + 1); else if (step) { chIdx = (chIdx + step) % CHALS.length; store.set('mt-ch', chIdx); } start(); }
$('again').addEventListener('click', () => replay(0));
$('quit').addEventListener('click', showMenu);
$('toMenu').addEventListener('click', () => { if (CH().lvl) { Sound.ensure(); Sound.pick(); showMenu(); showLevels(); } else showMenu(); });
$('next').addEventListener('click', () => replay(1));
$('resume').addEventListener('click', () => setPaused(false));
wireChrome(() => setPaused(!paused));
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape' && onPortal) return; // Escape belongs to the portal's fullscreen
  if (e.code === 'Escape' && state === 'garage') return showMenu();
  if (e.code === 'KeyP' || e.code === 'Escape') setPaused(!paused);
  if (e.code === 'KeyR' && state === 'play' && !paused && !player.finished && jumpWait <= 0) resetPlayer();
  if (e.code === 'Enter' && e.target.tagName !== 'BUTTON' && !$('menu').hidden && $('settings').hidden) start();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!paused) setPaused(true); silence(true); } else if (!paused) silence(false); });
addEventListener('blur', () => { if (!paused) setPaused(true); silence(true); }); // clicking outside the game frame pauses too (Y8 rule), and goes silent
addEventListener('focus', () => { if (!paused) silence(false); });
// a portal that needs the game stopped (focus lost on Y8, or an ad) opens the pause screen mid-run
Portal.on('pause', () => { if (['play', 'count'].includes(state) && !paused) setPaused(true); });
document.querySelectorAll('[data-icon]').forEach((e) => e.insertAdjacentHTML('afterbegin', I[e.dataset.icon]));
$('tLeft').innerHTML = I.left; $('tRight').innerHTML = I.right; $('go').querySelector('.pi').innerHTML = I.play;
bindTouch($('tLeft'), 'TouchL'); bindTouch($('tRight'), 'TouchR'); bindTouch($('tBrake'), 'TouchB'); bindTouch($('tNitro'), 'TouchN');

/* ---------------- per-frame rules ---------------- */
function trackProgress(t, dt) {
  const { P, N } = M.path; let b = t.idx, bd = Infinity;
  for (let j = -8; j <= 30; j++) { const k = (t.idx + j + N) % N, d = (P[k].x - t.pos.x) ** 2 + (P[k].z - t.pos.z) ** 2; if (d < bd) { bd = d; b = k; } }
  const d = b - t.idx; t.idx = b;
  if (d < -N / 2) {
    t.lap++;
    if (t.lap >= CH().laps && !t.finished && state !== 'menu') {
      t.finished = true; t.time = time;
      if (t.isPlayer && state === 'play') { const pl = trucks.filter((o) => o.finished).length; banner(pl === 1 ? 'VICTORY!' : ordinal(pl).toUpperCase(), pl !== 1); pl === 1 ? Sound.win() : Sound.lose(); finish(); endT = 2.4; }
    } else if (t.isPlayer && state === 'play' && t.lap === CH().laps - 1) { banner('FINAL LAP', true); Sound.pickup(); }
  } else if (d > N / 2) t.lap--;
  t.prog = t.lap * N + t.idx;
  const far = Math.sqrt(bd) > 48;
  t.off = far ? t.off + dt : 0;
  t.stuck = t.speed < 3 && !frozen && (!t.isPlayer || auto) ? t.stuck + dt : 0;
  if (t.off > 2.5 || t.stuck > 2.5) { if (t.isPlayer && !auto) pop('Back on track!'); const i = t.idx; place(t, P[i].x, P[i].z, M.path.H[i]); }
}
function collideTrucks() {
  for (let i = 0; i < trucks.length; i++) for (let j = i + 1; j < trucks.length; j++) {
    const a = trucks[i], b = trucks[j]; _n.copy(b.pos).sub(a.pos); const d = _n.length();
    if (d > 4.1 || d < 0.01) continue;
    _n.multiplyScalar(1 / d); _n.y *= 0.3; const push = (4.1 - d) / 2, ma = a.look.scale ? 0.5 : 1, mb = b.look.scale ? 0.5 : 1;
    a.pos.addScaledVector(_n, -push * ma); b.pos.addScaledVector(_n, push * mb);
    const rel = _f.copy(b.vel).sub(a.vel).dot(_n);
    if (rel < 0) { a.vel.addScaledVector(_n, rel * 0.65 * ma); b.vel.addScaledVector(_n, -rel * 0.65 * mb); if ((a.isPlayer || b.isPlayer) && rel < -4 && state === 'play') { Sound.hit(clamp(-rel / 18, 0.2, 1)); shake = Math.max(shake, 0.3); } }
  }
}
function update(dt) {
  frozen = state === 'count' || state === 'garage';
  if (state === 'count') {
    count -= dt; const n = Math.ceil(count);
    if (n < lastBeep && n >= 1 && n <= 3) { lastBeep = n; banner(String(n)); Sound.beep(false); }
    if (count <= 0) { state = 'play'; frozen = false; banner('GO!'); Sound.beep(true); }
  } else if (state !== 'done') time += dt;
  const ch = CH(), n = Math.max(1, Math.ceil(dt / (1 / 120) - 1e-6)), h = dt / n;
  for (const t of trucks) {
    const ai = !t.isPlayer || auto || state === 'menu' || state === 'over' || state === 'done';
    let inp = frozen ? { steer: 0, ai: true } : ai ? aiInput(t, dt) : playerInput();
    if (t.isPlayer && state !== 'menu' && (state === 'over' || state === 'done') && ch.map !== 'track') inp = t.fly ? aiInput(t, dt) : { steer: 0, brake: t.speed > 2, ai: true };
    if (t.isPlayer && jumpWait > 0) inp = { steer: 0, brake: t.speed > 2, ai: true };
    if (t.isPlayer && auto === 'flip' && !t.grounded) inp = { steer: 0, brake: t.airT < 1.05, ai: false };
    if (ch.map === 'track' && !t.isPlayer && state === 'play') t.catchUp = clamp((player.prog - t.prog) / 500, -0.14, 0.05); else t.catchUp = 0;
    const sk = t.skill; t.skill = sk * (1 + t.catchUp);
    for (let k = 0; k < n; k++) t.fly ? stepFly(t, h, inp) : stepTruck(t, h, inp);
    t.skill = sk;
    hitProps(t);
    if (ch.map === 'track') trackProgress(t, dt);
    for (const c of M.cans) if (c.off <= 0 && (c.x - t.pos.x) ** 2 + (c.z - t.pos.z) ** 2 < 12 && Math.abs(c.y - t.pos.y) < 4 && t.nitro < 97) { c.off = 7; t.nitro = Math.min(100, t.nitro + 50); if (t.isPlayer && state === 'play') { Sound.nitroCan(); pop('+ Nitro'); } }
    t.fly ? syncFly(t, dt) : syncTruck(t, dt);
  }
  collideTrucks();
  // menu and result screen: the Volt Star flies the ring line on its own, then starts over from the runway
  if (M.ch.id === 'sky' && player.fly && M.hoops.length && !['play', 'count'].includes(state)) {
    const h = M.hoops[demoGate];
    if (h && h.p.distanceTo(player.pos) < 14) demoGate++;
    if (demoGate >= M.hoops.length) { demoGate = 0; if (state === 'menu') resetPlayer(true); }
  }
  for (const k of M.knock) {
    let hit = false;
    k.list.forEach((p, i) => { if (p.down) return; for (const t of trucks) if ((p.x - t.pos.x) ** 2 + (p.z - t.pos.z) ** 2 < k.r && t.pos.y - p.y < 3.6) { p.down = hit = true; k.im.setMatrixAt(i, _m.compose(_r.set(p.x, p.y + 0.3, p.z), _q.setFromEuler(new THREE.Euler(1.45, p.a ?? rand(0, 6), 0, 'YXZ')), _s.set(1, 1, 1))); break; } });
    if (hit) k.im.instanceMatrix.needsUpdate = true;
  }
  for (const c of M.cans) { c.off -= dt; c.g.visible = c.off <= 0; c.g.rotation.y += dt * 2.5; }
  skyT += dt;
  M.hoops.forEach((h, i) => {
    if (h.move) { const m = h.move, k = Math.sin(skyT * m.w + m.ph); h.p.copy(h.p0).addScaledVector(h.side, m.ax * k).addScaledVector(h.up, m.ay * Math.cos(skyT * m.w + m.ph)); h.g.position.copy(h.p); }
    const demo = !['play', 'count', 'over'].includes(state), now = i === gate && !demo, c = now && !h.boost ? RING_NEXT : h.col;
    h.g.visible = (i >= gate || demo || h.pulse > 0) && !(player.grounded && i > gate + 2) && !((state === 'done' || state === 'menu') && h.p.distanceTo(camera.position) < 90); // never let a ring fill the menu or result shot
    h.mat.color.copy(bright(c, now ? 1.9 : 1.4)); h.fill.color.set(c); h.fill.opacity = now ? 0.16 + 0.08 * Math.sin(skyT * 6) : 0.06; h.spin.rotation.z += dt * (h.boost ? 2 : 0.6);
    if (h.pulse > 0) { h.pulse -= dt; h.g.scale.setScalar((h.size / 7) * (1 + 0.28 * (1 - h.pulse / 0.35))); h.fill.opacity = h.pulse * 1.2; h.mat.color.copy(bright(c, 2.4 * h.pulse / 0.35)); if (h.pulse <= 0) h.g.scale.setScalar(h.size / 7); }
  });
  for (const r of M.rings) {
    r.t -= dt; r.mat.color.copy(bright(r.t > 0 ? 0x444444 : 0xffb300, 1.5));
    _n.set(Math.sin(r.a), 0, Math.cos(r.a)); _f.copy(player.pos).sub(r.g.position); const a = _f.dot(_n);
    if (r.t <= 0 && state === 'play' && Math.abs(a) < 2 && _f.addScaledVector(_n, -a).length() < 5.4) { r.t = 8; score += 1500; pop('THROUGH THE RING! +1500'); Sound.ring(); player.nitro = 100; }
  }
  if (state === 'play') {
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    if (ch.id === 'dash') {
      const g = M.gates[gate];
      if (g && Math.hypot(g.x - player.pos.x, g.z - player.pos.z) < 9.5) { gate++; Sound.pickup(); player.nitro = Math.min(100, player.nitro + 18); if (gate >= M.gates.length) { banner('FINISH!'); finish(); } else pop(`Gate ${gate} / ${M.gates.length}`); }
      if (auto && player.speed < 3) { player.stuck += dt; if (player.stuck > 2) resetPlayer(); } else player.stuck = 0;
    }
    if (ch.id === 'sky') {
      const hp = M.hoops[gate];
      if (hp) {
        _f.copy(player.pos).sub(hp.p); const along = _f.dot(hp.n), side = _f.addScaledVector(hp.n, -along).length(), dist = player.pos.distanceTo(hp.p);
        player.nearD = Math.min(player.nearD ?? 1e9, dist);
        // through the ring from either side counts (a player who loops back is never stuck); flying well past it is a miss
        if (Math.abs(along) <= 3.5 && side < hp.size * 1.086) {
          gate++; hits++; player.prevS = -1e9; player.nearD = 1e9; player.nitro = Math.min(100, player.nitro + 25); Sound.ring();
          // feedback: the ring flashes outwards, a spark burst, a small kick of the camera
          hp.pulse = 0.35; hp.g.visible = true; sparks.burst(hp.p, hp.boost ? 0xff3fd0 : 0x7fe8ff, 36, 16, 0.6); shake = Math.max(shake, 0.14); fovKick = 5;
          if (hp.boost) { player.kick = 1.1; player.nitro = 100; fovKick = 10; Sound.boost(); }
          if (gate >= M.hoops.length) { banner(CH().lvl ? 'LEVEL COMPLETE!' : 'FINISH!'); Sound.win(); finish(); } else pop(hp.boost ? 'BOOST!' : `Ring ${gate} / ${M.hoops.length}`);
        } else if ((along > 14 && player.prevS <= 14 && side < 70) || (player.nearD < 28 && dist > 60)) {
          gate++; time += 3; player.prevS = -1e9; player.nearD = 1e9; pop('Missed a ring! +3 s'); Sound.hit(0.3);
          if (gate >= M.hoops.length) { banner(CH().lvl ? 'LEVEL COMPLETE!' : 'FINISH!'); finish(); }
        } else player.prevS = along;
      }
    }
    if (ch.id === 'jump') {
      if (jumpWait > 0) { jumpWait -= dt; if (jumpWait <= 0) { if (jumps.length >= 3) finish(); else { M.props.forEach((p) => { p.done = false; p.sq = 1; p.g.scale.y = 1; }); resetPlayer(); snapCam(); banner('Try ' + (jumps.length + 1), true); } } } else if (player.pos.z < M.lip - 30 && player.grounded && !player.ramp) { jumps.push(0); pop('Missed the ramp'); jumpWait = 1.5; }
    }
    if (ch.time && time >= ch.time) finish();
    if (ch.id === 'crush' && crushed >= M.props.length) { score += Math.round((ch.time - time) * 100); banner('ALL SMASHED!', true); finish(); }
  } else if (state === 'over') { endT -= dt; if (endT <= 0) showResult(); }
}

/* ---------------- camera + HUD ---------------- */
const camPos = new V(), camLook = new V(), camOff = new V(); let orbit = 0, camH = 0;
const arrowShape = new THREE.Shape([[0, 1.7], [1.3, 0.2], [0.5, 0.2], [0.5, -1.3], [-0.5, -1.3], [-0.5, 0.2], [-1.3, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)));
// Flat arrow pointing along -Z, tipped up so the chase camera sees its face.
const arrow = new THREE.Mesh(new THREE.ExtrudeGeometry(arrowShape, { depth: 0.25, bevelEnabled: false }).rotateX(-Math.PI / 2 + 0.7), new THREE.MeshBasicMaterial({ color: bright(0xffd23c, 1.4) }));
scene.add(arrow);
function snapCam() { camH = headingOf(player); camPos.set(player.pos.x + Math.sin(camH) * 12, player.pos.y + 5, player.pos.z + Math.cos(camH) * 12); camLook.copy(player.pos); }
function updateCamera(dt) {
  const t = player, tall = innerHeight > innerWidth;
  if ((state === 'menu' || state === 'done') && t.fly) {
    // low three-quarter front shot that drifts around the flying car
    orbit += dt * 0.18;
    // the offset is smoothed, not the position, so a 180 km/h car never outruns the camera
    const a = (t.grounded ? headingOf(t) : t.yaw) + 2.45 + Math.sin(orbit) * 0.4, d = tall ? 19 : state === 'done' ? 15 : 12.5;
    _r.set(Math.sin(a) * d, 2.4 + Math.sin(orbit * 0.7) * 0.8, Math.cos(a) * d);
    camOff.lerp(_r, 1 - Math.exp(-2.5 * dt)); if (camOff.lengthSq() < 1) camOff.copy(_r);
    camPos.copy(t.pos).add(camOff); camLook.set(t.pos.x, t.pos.y + 0.9, t.pos.z);
  } else if (state === 'menu') {
    orbit += dt * 0.22;
    _r.set(t.pos.x + Math.cos(orbit) * 15, t.pos.y + 5, t.pos.z + Math.sin(orbit) * 15);
    camPos.lerp(_r, 1 - Math.exp(-4 * dt)); camLook.lerp(t.pos, 1 - Math.exp(-8 * dt));
  } else if (state === 'garage') {
    orbit += dt * spinV; const d = tall ? 16 : 10;
    camPos.set(t.pos.x + Math.sin(orbit) * d, t.pos.y + 2.6, t.pos.z + Math.cos(orbit) * d); camLook.set(t.pos.x, t.pos.y + 0.2, t.pos.z);
  } else {
    if (t.fly && !t.grounded) {
      // chase from behind and a little above the flight path
      camH += wrap(t.yaw - camH) * (1 - Math.exp(-4 * dt));
      const cp = Math.cos(t.pitch * 0.6), d = 10.5 + (tall ? 5 : 0);
      _r.set(t.pos.x + Math.sin(camH) * cp * d, t.pos.y - Math.sin(t.pitch * 0.6) * d + 3, t.pos.z + Math.cos(camH) * cp * d);
      camPos.lerp(_r, 1 - Math.exp(-10 * dt));
      _f.set(t.pos.x - Math.sin(camH) * 10, t.pos.y + Math.sin(t.pitch) * 10 + 1, t.pos.z - Math.cos(camH) * 10);
      camLook.lerp(_f, 1 - Math.exp(-12 * dt));
    } else {
    // follow travel direction in the air so flips don't spin the view
    const want = t.vel.x ** 2 + t.vel.z ** 2 > 36 && (t.speed > 0 || !t.grounded) ? Math.atan2(-t.vel.x, -t.vel.z) : headingOf(t);
    camH += wrap(want - camH) * (1 - Math.exp(-5 * dt));
    const d = (t.grounded ? 10.5 : 13.5) + (tall ? 4 : 0), hh = t.grounded ? 4.6 : 5.4;
    _r.set(t.pos.x + Math.sin(camH) * d, t.pos.y + hh, t.pos.z + Math.cos(camH) * d);
    camPos.x = damp(camPos.x, _r.x, 14, dt); camPos.z = damp(camPos.z, _r.z, 14, dt); camPos.y = damp(camPos.y, _r.y, 6, dt);
    _f.set(t.pos.x - Math.sin(camH) * 8, t.pos.y + 1.4, t.pos.z - Math.cos(camH) * 8);
    camLook.lerp(_f, 1 - Math.exp(-13 * dt));
    }
  }
  camPos.y = Math.max(camPos.y, heightAt(camPos.x, camPos.z) + 1.6);
  for (const o of M.spires) { // never film from inside a rock spire
    const dx = camPos.x - o.x, dz = camPos.z - o.z, d = Math.hypot(dx, dz), r = o.w * 1.25 + 2;
    if (d < r && camPos.y < o.y + o.h + 2) { camPos.x = o.x + (dx / (d || 1)) * r; camPos.z = o.z + (dz / (d || 1)) * r; }
  }
  camera.position.copy(camPos);
  if (shake > 0) { camera.position.y += rand(-1, 1) * shake * 0.7; camera.position.x += rand(-1, 1) * shake * 0.4; shake = Math.max(0, shake - dt * 1.8); }
  camera.lookAt(camLook);
  fovKick = damp(fovKick, 0, 5, dt);
  camera.fov = damp(camera.fov, state === 'menu' || state === 'garage' ? 55 : 60 + 13 * clamp(t.speed / 60, 0, 1) + (t.boosting || t.kick > 0 ? 11 : 0), 4, dt) + fovKick * Math.min(1, dt * 20);
  // keep the truck in the part of the screen the garage panel leaves free
  if (state === 'garage') { const w = innerWidth, h = innerHeight; tall ? camera.setViewOffset(w, h, 0, h * 0.27, w, h) : camera.setViewOffset(w, h, Math.min(420, w * 0.5) / 2, 0, w, h); } else if ((state === 'menu' || (state === 'done' && innerWidth >= 900)) && !tall) { const w = innerWidth, h = innerHeight; camera.setViewOffset(w, h, -Math.min(300, w * 0.22), 0, w, h); } else if (camera.view?.enabled) camera.clearViewOffset();
  camera.updateProjectionMatrix();
  M.sky.position.set(camera.position.x, 0, camera.position.z);
  const s = M.ch.theme.sunPos; sun.target.position.copy(t.pos); sun.position.set(t.pos.x + s[0], t.pos.y + s[1], t.pos.z + s[2]);
  const g = ['play', 'count'].includes(state) ? (M.ch.id === 'dash' ? M.gates[gate] : M.ch.id === 'sky' && M.hoops[gate] ? M.hoops[gate].p : null) : null;
  arrow.visible = !!g;
  if (g) {
    arrow.position.set(t.pos.x, t.pos.y + 5.2, t.pos.z); arrow.lookAt(2 * t.pos.x - g.x, arrow.position.y, 2 * t.pos.z - g.z);
    if (M.ch.id === 'dash') M.gates.forEach((q, i) => q.mat.color.set(i < gate ? 0x555555 : i === gate ? 0xffd23c : 0xffffff));
  }
}
let hudT = 0;
function updateHud(dt) {
  hudT -= dt; if (hudT > 0) return; hudT = 0.08;
  const ch = CH(), t = player;
  let a, l;
  if (ch.map === 'track') {
    const o = [...trucks].sort((x, y) => (x.finished && y.finished ? x.time - y.time : x.finished ? -1 : y.finished ? 1 : y.prog - x.prog)), pl = o.indexOf(t) + 1;
    a = `${pl}<small>${ordinal(pl).slice(-2)}</small>`; l = `of ${trucks.length} · lap ${clamp(t.lap + 1, 1, ch.laps)} / ${ch.laps}`;
  } else if (ch.id === 'dash') { a = `${gate}<small> / ${M.gates.length}</small>`; l = 'gates'; } else if (ch.id === 'sky') { a = `${gate}<small> / ${M.hoops.length}</small>`; l = t.grounded ? 'take off!' : ch.lvl ? `rings · level ${ch.lvl.n}` : 'rings'; } else if (ch.id === 'jump') {
    const fly = !t.grounded && t.airT > 0.1 && t.ramp && jumpWait <= 0 ? Math.max(0, M.lip - t.pos.z) : 0; // live distance while flying
    a = (fly || best).toFixed(0) + '<small> m</small>'; l = fly ? 'flying…' : `best · try ${Math.min(3, jumps.length + (jumpWait > 0 ? 0 : 1))} of 3`;
  } else { a = score.toLocaleString('en'); l = ch.id === 'crush' ? `points${combo > 1 ? ` · combo ×${Math.min(6, combo)}` : ''}` : 'points'; }
  $('main').innerHTML = a; $('mainLbl').textContent = l;
  const left = ch.time && ch.id !== 'dash' && ch.id !== 'sky' ? Math.max(0, ch.time - time) : null;
  $('clockBox').hidden = ch.id === 'jump';
  $('clock').textContent = ch.id === 'jump' ? '' : left != null ? left.toFixed(left < 10 ? 1 : 0) : fmtTime(time);
  $('clock').style.color = left != null && left < 10 ? '#ff5a3c' : '';
  $('goal').hidden = time > 7;
  $('spd').textContent = Math.round(Math.abs(t.grounded ? t.speed : t.vel.length()) * KMH);
  $('nitro').style.width = t.nitro + '%';
}

let last = performance.now(), hold = false, wasBoost = false;
function tick(dt) { update(dt); sparks.update(dt); dust.update(dt); updateBits(dt); updateRoadside(dt); updateCamera(dt); }
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused) {
    if (dt > 0 && !hold) tick(dt);
    if (['count', 'play', 'over'].includes(state)) {
      updateHud(dt); if (state !== 'over') coachFor().update(dt); Sound.setEngine(clamp(Math.abs(player.speed) / 75, 0, 1), player.boosting ? 1 : 0);
      if (player.boosting && !wasBoost && state === 'play') Sound.boost();
      wasBoost = player.boosting;
    }
  }
  if (!hold) gfx.render(paused ? 0 : dt);
}
// models and sound effects first (both time out on a slow line); the music streams in after the menu is up
Promise.all([loadModels(), loadSfx()]).catch(() => {}).finally(() => { keepArt(); showMenu(); requestAnimationFrame(boot); loadMusic(); });
function boot(t) {
  frame(t); $('load')?.remove(); Portal.loaded();
  // On portals every player lands straight in gameplay (the CrazyGames QA check fails on a menu): new players in the
  // flying car (Sky Rush), returning players in the challenge they picked last. The home button opens the challenge menu.
  if (onPortal) start();
}

// Test hook: fast-forward without rendering.
window.__mt = {
  get state() { return state; }, get player() { return player; }, get trucks() { return trucks; }, get M() { return M; }, ground,
  get info() { return { score, crushed, gate, hits, time, best, jumps, props: M.props.length, bestTrick }; },
  set(i, t) { chIdx = i; if (t != null) truckIdx = t; }, start, arrow, showMenu, showGarage, camera, gfx, hold(v) { hold = v; }, step(dt, cam) { tick(dt); cam?.(camera, player); gfx.render(0); }, autopilot(v) { auto = v; },
  sim(sec, step = 1 / 60) { for (let t = 0; t < sec; t += step) tick(step); updateHud(1); },
  // Sky Rush ladder: level(n) starts level n (locked or not), sky = saved progress, levels = the level table
  level(n) { chIdx = SKY; skyLvl = clamp(n, 1, NL); start(); }, get lvl() { return skyLvl; }, get sky() { return skyData(); }, levels: LEVELS, skyChal, showLevels,
};
