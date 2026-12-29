// Vortex Pilot (was Tube Rush): race three AI ships through a twisting neon hyper-tube.
import * as THREE from 'three';
import {
  $, clamp, damp, rand, ordinal, fmtTime, setupRenderer, Sound, down, bindTouch,
  Particles, store, banner, wireChrome, fitRows, keys, Portal, onPortal, coach, wireSettings, dailyGoal, popText, autoNext,
} from '../shared.js';

const R_WALL = 7, R_SHIP = 5.7, R_IN = 3.3;
const COURSES = [
  { name: 'Neon Pipe', note: 'warm-up · 2.6 km', len: 2600, hue: 0.52, seed: 11, density: 0.8, spin: 0.15, glass: [[480, 820], [1500, 1850]], amp: 1 },
  { name: 'Crimson Core', note: 'spinners · 3.2 km', len: 3200, hue: 0.94, seed: 23, density: 1, spin: 0.35, glass: [[900, 1300], [2250, 2650]], amp: 1.25 },
  { name: 'Hyperspace', note: 'the big one · 4 km', len: 4000, hue: 0.75, seed: 37, density: 1.2, spin: 0.4, glass: [[380, 900], [1750, 2400], [3150, 3650]], amp: 1.45 },
  // later courses open with stars in the portal version (our own site has everything open)
  { name: 'Solar Flare', note: 'hot laps · 3.4 km', len: 3400, hue: 0.01, seed: 53, density: 1.1, spin: 0.3, glass: [[600, 1050], [2050, 2550]], amp: 1.3, need: 3, glow: 0.75 },
  { name: 'Venom Run', note: 'tight gaps · 3.8 km', len: 3800, hue: 0.33, seed: 71, density: 1.25, spin: 0.45, glass: [[1200, 1750], [2900, 3300]], amp: 1.5, need: 7, glow: 0.5 },
  { name: 'Event Horizon', note: 'the final · 4.8 km', len: 4800, hue: 0.62, seed: 97, density: 1.3, spin: 0.5, glass: [[500, 1100], [2100, 2700], [3600, 4300]], amp: 1.55, need: 12, glow: 0.85 },
];
const DIFFS = [
  { name: 'Rookie', note: 'cruise', skill: [0.9, 0.93, 0.95], acc: 0.7 },
  { name: 'Pro', note: 'fast', skill: [0.96, 0.98, 1.0], acc: 0.85 },
  { name: 'Elite', note: 'lightspeed', skill: [1.0, 1.02, 1.04], acc: 0.95 },
];
const RIVALS = [
  { name: 'Nova', color: 0xff3fd2 },
  { name: 'Comet', color: 0xffb02e },
  { name: 'Pulsar', color: 0x9b6bff },
];
// name, colour, stars needed in the portal version (our own site has everything open)
const SKINS = [['Ice', 0x2ef2ff, 0], ['Lime', 0x5cff3d, 0], ['Mint', 0x3dffb0, 0], ['Sky', 0x3d8bff, 2], ['Gold', 0xffe13d, 4], ['Red', 0xff2b4a, 6],
  ['Coral', 0xff7a5c, 8], ['Snow', 0xf2f6ff, 10], ['Toxic', 0xb4ff1a, 13], ['Ocean', 0x1a4dff, 16], ['Ruby', 0xc0103a, 20], ['Royal', 0xc77dff, 24]];
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
let opened = store.get('tr-open', []) || [];
let openedC = store.get('tr-openc', []) || [];
const MAX_STARS = COURSES.length * DIFFS.length * 3;
const raceStars = () => Object.values(store.get('tr-best', {})).reduce((n, b) => n + Math.max(0, 4 - (b.place || 9)), 0);
const daily = dailyGoal('tr', [
  { text: 'Win a race on Neon Pipe', course: 0, test: (q) => q.course === 0 && q.place === 1 },
  { text: 'Finish a race with 3 crashes or fewer', course: 0, test: (q) => q.hits <= 3 },
  { text: 'Grab 4 boost rings in one race', course: 1, test: (q) => q.rings >= 4 },
  { text: 'Finish top 2 on Crimson Core', course: 1, test: (q) => q.course === 1 && q.place <= 2 },
  { text: 'Slipstream for 3 seconds in one race', course: 0, test: (q) => q.draft >= 3 },
  { text: 'Reach the podium on Hyperspace', course: 2, test: (q) => q.course === 2 && q.place <= 3 },
]);
const allStars = () => raceStars() + daily.bonus;
const skinLock = (i) => (onPortal && SKINS[i][2] > allStars() && !opened.includes(i) ? SKINS[i][2] : 0);
const courseLock = (i) => (onPortal && (COURSES[i].need || 0) > allStars() && !openedC.includes(i) ? COURSES[i].need : 0);
let skinIdx = clamp(store.get('tr-skin', 0), 0, SKINS.length - 1);
const playerLook = () => ({ name: 'You', color: SKINS[skinIdx][1] });

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TAU = Math.PI * 2;
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const bright = (c, k) => new THREE.Color(c).multiplyScalar(k);

/* ---------------- scene ---------------- */
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 1400);
const gfx = setupRenderer($('c'), scene, camera, { bloomStrength: 0.8, bloomRadius: 0.4, bloomThreshold: 0.68 });
scene.environmentIntensity = 0.8;
scene.fog = new THREE.Fog(0x02010a, 60, 300);
const parts = new Particles(scene, 1500, 0.35);
scene.add(new THREE.HemisphereLight(0xb0a0ff, 0x200830, 1.3));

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

// Outer space, seen through the glass sections; follows the camera so it feels infinitely far.
const space = new THREE.Group();
scene.add(space);
{
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#02010a'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 9; i++) {
    const x = Math.random() * 1024, y = 120 + Math.random() * 280, r = 120 + Math.random() * 220;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const hue = [280, 200, 320, 240][i % 4];
    gr.addColorStop(0, `hsla(${hue},90%,55%,.35)`); gr.addColorStop(1, 'hsla(0,0%,0%,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  }
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.9})`; const s = Math.random() < 0.05 ? 2 : 1; g.fillRect(Math.random() * 1024, Math.random() * 512, s, s); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  space.add(new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })));
  const planetTex = canvasTex(512, 256, (g2, w, h) => {
    const gr = g2.createLinearGradient(0, 0, 0, h);
    ['#ff9a5c', '#ff5c8a', '#c24bff', '#6a3cff', '#ff7ab8', '#ffb36b', '#ff5c8a'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
    g2.fillStyle = gr; g2.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g2.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; g2.fillRect(0, Math.random() * h, w, Math.random() * 6); }
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(170, 48, 32), new THREE.MeshStandardMaterial({ map: planetTex, roughness: 1, fog: false }));
  planet.position.set(420, 160, -700);
  space.add(planet);
  const ring = new THREE.Mesh(new THREE.RingGeometry(220, 330, 96), new THREE.MeshBasicMaterial({ color: 0xffc4e8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, fog: false }));
  ring.position.copy(planet.position);
  ring.rotation.set(1.2, 0.3, 0.2);
  space.add(ring);
  const sun = new THREE.DirectionalLight(0xffe0d0, 2.5);
  sun.position.set(-1, 0.5, 0.3);
  space.add(sun);
}

/* ---------------- course ---------------- */
let C = null; // current course
let world = null;
function pathAt(s, out = new THREE.Vector3()) {
  const a = C.def.amp;
  return out.set(
    a * (22 * Math.sin(s * 0.0062) + 8 * Math.sin(s * 0.017 + 1)),
    a * (14 * Math.sin(s * 0.0081 + 2) + 5 * Math.cos(s * 0.021)),
    -s,
  );
}
const radial = (a, out = new THREE.Vector3()) => out.set(Math.cos(a), Math.sin(a), 0);
const inGlass = (s) => C.def.glass.some(([a, b]) => s > a && s < b);

function buildCourse(def) {
  if (world) { scene.remove(world); world.traverse((o) => o.geometry?.dispose?.()); }
  world = new THREE.Group();
  scene.add(world);
  C = { def, len: def.len, obs: [], boosts: [] };
  const rnd = mulberry(def.seed);
  const SIDES = 36, STEP = 3;
  const rings = Math.ceil((def.len + 400) / STEP);
  const p = new THREE.Vector3();

  // Neon grid lining (whole length) + opaque skin (solid sections only)
  const gridTex = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 4, h);
    g.globalAlpha = 0.25; g.fillRect(0, h / 2, w, 2); g.fillRect(w / 2, 0, 2, h);
  }, true);
  const gp = [], gc = [], guv = [], gi = [], sp = [], si = [], sc = [];
  const col = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const s = i * STEP - 60;
    pathAt(s, p);
    const zoneHue = def.hue + 0.08 * Math.sin(s * 0.004) + (Math.floor(s / 700) % 2) * 0.06;
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * TAU;
      const cx = Math.cos(a), cy = Math.sin(a);
      gp.push(p.x + cx * (R_WALL - 0.05), p.y + cy * (R_WALL - 0.05), p.z);
      guv.push((j / SIDES) * 12, s / 12);
      col.setHSL((zoneHue + (j / SIDES) * 0.12) % 1, 1, 0.55);
      const glow = (0.8 + 0.6 * Math.max(0, -cy)) * (def.glow || 1); // floor-side brighter; yellow/green courses toned down so walls stay readable
      gc.push(col.r * glow, col.g * glow, col.b * glow);
      sp.push(p.x + cx * (R_WALL + 0.1), p.y + cy * (R_WALL + 0.1), p.z);
      col.setHSL(zoneHue, 0.7, 0.05 + 0.03 * Math.max(0, -cy));
      sc.push(col.r, col.g, col.b);
    }
    if (i < rings) {
      for (let j = 0; j < SIDES; j++) {
        const a0 = i * (SIDES + 1) + j, b0 = a0 + SIDES + 1;
        gi.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
        if (!inGlass(s + STEP / 2)) si.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
      }
    }
  }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  gGeo.setAttribute('uv', new THREE.Float32BufferAttribute(guv, 2));
  gGeo.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
  gGeo.setIndex(gi);
  world.add(new THREE.Mesh(gGeo, new THREE.MeshBasicMaterial({ map: gridTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  sGeo.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  sGeo.setIndex(si);
  world.add(new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  // glass sections get a faint tint so you still read them as a tube
  for (const [a, b] of def.glass) {
    const gl = [], gli = [];
    let n = 0;
    for (let s = a; s <= b; s += STEP) {
      pathAt(s, p);
      for (let j = 0; j <= SIDES; j++) { const an = (j / SIDES) * TAU; gl.push(p.x + Math.cos(an) * (R_WALL + 0.1), p.y + Math.sin(an) * (R_WALL + 0.1), p.z); }
      if (s + STEP <= b) for (let j = 0; j < SIDES; j++) { const a0 = n * (SIDES + 1) + j, b0 = a0 + SIDES + 1; gli.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
      n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3));
    g.setIndex(gli);
    world.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(def.hue, 0.8, 0.5), transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })));
  }

  // Hoops
  const hoopCount = Math.floor(def.len / 45) + 4;
  const hoops = new THREE.InstancedMesh(new THREE.TorusGeometry(R_WALL - 0.15, 0.14, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }), hoopCount);
  const m = new THREE.Matrix4();
  for (let k = 0; k < hoopCount; k++) {
    const s = k * 45;
    pathAt(s, p);
    m.makeTranslation(p.x, p.y, p.z);
    hoops.setMatrixAt(k, m);
    hoops.setColorAt(k, new THREE.Color().setHSL((def.hue + k * 0.02) % 1, 1, 0.6).multiplyScalar(1.8));
  }
  world.add(hoops);

  // Obstacles
  const obsMat = new THREE.MeshStandardMaterial({ color: 0x3a0610, emissive: 0xff1838, emissiveIntensity: 0.32, metalness: 0.6, roughness: 0.3 });
  const edgeMat = new THREE.LineBasicMaterial({ color: bright(0xff8a5c, 2.2) });
  const sector = (a0, a1, depth) => {
    const sh = new THREE.Shape();
    sh.moveTo(Math.cos(a0) * R_WALL, Math.sin(a0) * R_WALL);
    sh.absarc(0, 0, R_WALL, a0, a1, false);
    sh.lineTo(Math.cos(a1) * R_IN, Math.sin(a1) * R_IN);
    sh.absarc(0, 0, R_IN, a1, a0, true);
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 10 });
  };
  // A hidden "safe line" winds through the course; every fixed obstacle leaves it open, and it only
  // moves as far between obstacles as a ship can actually spin in that time - so every course is fair.
  let s = 170, safe = -Math.PI / 2, prevGap = 60, lastSpin = false;
  while (s < def.len - 90) {
    const prog = s / def.len;
    const r = rnd();
    const depth = 1.6;
    const reach = Math.min(Math.PI, 1.6 * prevGap / (62 + 24 * prog));
    safe += (rnd() * 2 - 1) * reach * 0.85;
    let sectors, spin = 0;
    if (r < def.spin * (0.4 + prog) && !lastSpin) {
      // spinner: two blades rotating together - time your pass
      const w = 0.75 + rnd() * 0.35, a = rnd() * TAU;
      sectors = [[a, a + w], [a + Math.PI, a + Math.PI + w]];
      spin = (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.7 + prog * 0.5);
    } else if (r < 0.45) {
      const w = 1.4 + rnd() * 1.4 + prog * 0.6;
      const a = safe + 0.55 + rnd() * (TAU - w - 1.1);
      sectors = [[a, a + w]];
    } else if (r < 0.75) {
      const w = 1.0 + rnd() * 0.8;
      const a = safe - (w + 0.45) - rnd() * (Math.PI - w - 0.9);
      sectors = [[a, a + w], [a + Math.PI, a + Math.PI + w]];
    } else {
      // full ring with one gap around the safe line
      const gap = 1.4 - prog * 0.3 + rnd() * 0.3;
      const a = safe - gap / 2 + (rnd() - 0.5) * (gap - 0.7);
      sectors = [[a + gap, a + TAU]];
    }
    lastSpin = !!spin;
    const grp = new THREE.Group();
    for (const [a0, a1] of sectors) {
      const geo = sector(a0, a1, depth);
      grp.add(new THREE.Mesh(geo, obsMat));
      grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat));
    }
    pathAt(s, p);
    grp.position.set(p.x, p.y, p.z - depth / 2);
    world.add(grp);
    C.obs.push({ s, sectors, spin, depth, grp, rot: 0 });
    // maybe a boost ring in the next gap
    const gapLen = (30 + rnd() * 22) / def.density * (1.15 - prog * 0.3) * (spin ? 1.3 : 1);
    prevGap = gapLen;
    if (rnd() < 0.5) {
      const bs = s + gapLen * 0.5, ba = rnd() * TAU;
      const b = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.16, 8, 24), new THREE.MeshBasicMaterial({ color: bright(0x2ef2ff, 2.4) }));
      const core = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: bright(0x2ef2ff, 0.8), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      b.add(core);
      pathAt(bs, p).add(radial(ba).multiplyScalar(R_SHIP));
      b.position.copy(p);
      world.add(b);
      C.boosts.push({ s: bs, a: ba, mesh: b });
    }
    s += gapLen;
  }

  // Finish gate
  pathAt(def.len, p);
  const fin = new THREE.Mesh(new THREE.TorusGeometry(R_WALL - 0.4, 0.5, 12, 64), new THREE.MeshBasicMaterial({ color: bright(0xffd23c, 2.4) }));
  fin.position.copy(p);
  world.add(fin);
  const checker = canvasTex(256, 256, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) { g.fillStyle = (x + y) % 2 ? '#000' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); } });
  const fd = new THREE.Mesh(new THREE.RingGeometry(R_WALL - 1.3, R_WALL - 0.4, 64), new THREE.MeshBasicMaterial({ map: checker, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
  fd.position.copy(p);
  world.add(fd);
}

/* ---------------- ships ---------------- */
function makeShip(look, isPlayer) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: look.color, metalness: isPlayer ? 0.35 : 0.7, roughness: isPlayer ? 0.45 : 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x12122a, metalness: 0.6, roughness: 0.3 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 10), paint);
  body.rotation.x = -Math.PI / 2;
  g.add(body);
  const cock = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), new THREE.MeshStandardMaterial({ color: 0x0a1030, metalness: 1, roughness: 0.05 }));
  cock.scale.set(1, 0.7, 1.7); cock.position.set(0, 0.3, -0.1);
  g.add(cock);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.9), dark);
  wing.position.set(0, -0.1, 0.55);
  g.add(wing);
  for (const x of [-1.4, 1.4]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 1), new THREE.MeshBasicMaterial({ color: bright(look.color, 1.5) }));
    tip.position.set(x, 0, 0.55);
    g.add(tip);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.8), paint);
  fin.position.set(0, 0.35, 0.9);
  g.add(fin);
  const eng = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: bright(look.color, 1.4) }));
  eng.position.z = 1.45;
  g.add(eng);
  const holder = new THREE.Group();
  holder.add(g);
  scene.add(holder);
  if (isPlayer) { g.scale.set(1.45, 1.2, 1.15); eng.scale.setScalar(0.6); eng.material.color.copy(bright(look.color, 0.85)); } // your ship: wider and bigger so it stays easy to see at speed
  return { holder, model: g, eng };
}
function newShip(look, isPlayer, skill) {
  return {
    ...makeShip(look, isPlayer), look, name: look.name, isPlayer, skill,
    s: 0, a: -Math.PI / 2, w: 0, v: 0, mul: 1, boost: 0, draft: 0, drafting: false, inv: 0,
    finished: false, finishTime: 0, next: 0, target: -Math.PI / 2, think: 0, mistake: 0, hits: 0,
  };
}

let ships = [], player = null, state = 'menu', courseIdx = clamp(store.get('tr-course', 0), 0, COURSES.length - 1), diffIdx = store.get('tr-diff', onPortal ? 0 : 1);
let raceTime = 0, countdown = 0, lastBeep = 4, resultAt = 0, paused = false, shake = 0, hold = false;
let rings = 0, draftT = 0, lastPlace = 4; // this race, for daily goals and pop-ups

function setupRace() {
  if (courseLock(courseIdx)) courseIdx = 0;
  ships.forEach((s) => scene.remove(s.holder));
  buildCourse(COURSES[courseIdx]);
  const D = DIFFS[diffIdx];
  ships = RIVALS.map((r, i) => newShip(r, false, D.skill[i]));
  player = newShip(playerLook(), true, 1);
  ships.push(player);
  const grid = [[0, -0.55], [0, 0.55], [-14, 0.9], [-8, 0]];
  const order = [0, 1, 2].sort(() => Math.random() - 0.5);
  ships.forEach((sh, i) => {
    const [s, da] = sh.isPlayer ? grid[3] : grid[order[i]];
    sh.s = s; sh.a = -Math.PI / 2 + da; sh.target = sh.a;
  });
  ships.forEach((sh) => placeShip(sh, 0));
}

function baseSpeed(s) { return 62 + 24 * clamp(s / C.len, 0, 1); }
function blockedAt(o, angle, t, margin = 0.16) {
  const rot = o.spin * t;
  for (const [a0, a1] of o.sectors) {
    const d = ((angle - (a0 + rot)) % TAU + TAU) % TAU;
    if (d <= a1 - a0 + margin || d >= TAU - margin) return true;
  }
  return false;
}
function nextObs(sh) {
  while (sh.next < C.obs.length && C.obs[sh.next].s + C.obs[sh.next].depth < sh.s - 1) sh.next++;
  return C.obs[sh.next];
}

function aiSteer(sh, dt) {
  const D = DIFFS[diffIdx];
  sh.think -= dt;
  const o = nextObs(sh);
  if (sh.think <= 0) {
    sh.think = 0.08 + (1 - D.acc) * 0.35;
    if (o && o.s - sh.s < 34 + sh.v * 0.55) {
      const tArr = raceTime + (o.s - sh.s) / Math.max(20, sh.v);
      let best = sh.a, bc = Infinity;
      for (let k = 0; k < 48; k++) {
        const ang = (k / 48) * TAU;
        if (blockedAt(o, ang, tArr, 0.32)) continue;
        // also make sure the path there is clear right now (spinners)
        const c = Math.abs(wrapA(ang - sh.a)) + (blockedAt(o, ang, tArr + 0.25, 0.3) ? 0.6 : 0);
        if (c < bc) { bc = c; best = ang; }
      }
      if (sh.mistakeFor !== o) { sh.mistakeFor = o; sh.mistake = Math.random() > D.acc ? rand(-0.55, 0.55) : 0; }
      sh.target = best + sh.mistake;
    } else {
      // free stretch: line up for a boost ring or slipstream a rival
      const b = C.boosts.find((b) => b.s > sh.s + 5 && b.s < sh.s + 70);
      if (b && Math.random() < D.acc) sh.target = b.a;
      else {
        const lead = ships.find((x) => x !== sh && x.s > sh.s + 3 && x.s < sh.s + 16);
        if (lead) sh.target = lead.a;
      }
    }
  }
  const diff = wrapA(sh.target - sh.a);
  return clamp(diff * 3.2, -1, 1) * (0.75 + D.acc * 0.3);
}

function stepShip(sh, dt) {
  if (state === 'count') { placeShip(sh, dt); return; }
  let steer;
  if (sh.isPlayer && !sh.finished && !auto && state !== 'menu') {
    steer = 0;
    if (down('ArrowLeft', 'KeyA', 'TouchL')) steer -= 1;
    if (down('ArrowRight', 'KeyD', 'TouchR')) steer += 1;
  } else steer = aiSteer(sh, dt);
  sh.w += steer * 20 * dt;
  sh.w *= Math.exp(-7 * dt);
  sh.w = clamp(sh.w, -3.3, 3.3);
  sh.a = wrapA(sh.a + sh.w * dt);

  // speed
  sh.mul = Math.min(1, sh.mul + 0.55 * dt);
  sh.boost = Math.max(0, sh.boost - dt * 22);
  // slipstream: right behind a rival
  let drafting = false;
  for (const o of ships) {
    if (o === sh) continue;
    const ds = o.s - sh.s;
    if (ds > 2.5 && ds < 15 && Math.abs(wrapA(o.a - sh.a)) < 0.32) drafting = true;
  }
  sh.draft = drafting ? Math.min(1, sh.draft + dt * 1.5) : Math.max(0, sh.draft - dt * 2);
  sh.drafting = drafting && sh.draft > 0.5;
  if (sh.isPlayer && sh.drafting && state === 'race' && !sh.finished) draftT += dt;
  let skill = sh.isPlayer ? 1 : sh.skill;
  if (!sh.isPlayer && player && state === 'race') skill += clamp((player.s - sh.s) / 1400, -0.04, 0.06);
  sh.v = baseSpeed(sh.s) * skill * sh.mul * (1 + sh.draft * 0.12) + sh.boost;
  if (state === 'done' && sh.finished) sh.v *= 0.6;
  sh.s += sh.v * dt;
  sh.inv -= dt;

  // obstacles
  const o = nextObs(sh);
  if (o && sh.inv <= 0 && sh.s > o.s - 0.9 && sh.s < o.s + o.depth + 0.6 && blockedAt(o, sh.a, raceTime, 0.11)) {
    sh.mul = 0.38;
    sh.boost = 0;
    sh.inv = 0.9;
    sh.hits++;
    sh.w = -sh.w * 0.5 + (Math.random() < 0.5 ? -2 : 2);
    pathAt(sh.s, _p).add(radial(sh.a, _q).multiplyScalar(R_SHIP));
    parts.burst(_p, 0xff5a3c, 40, 14, 0.6);
    if (sh.isPlayer) {
      Sound.hit(1); Sound.boom(); shake = 0.7;
      $('flash').classList.add('on'); setTimeout(() => $('flash').classList.remove('on'), 60);
    }
  }
  // boosts
  for (const b of C.boosts) {
    if (b.taken?.has(sh)) continue;
    if (Math.abs(b.s - sh.s) < 1.6 && Math.abs(wrapA(b.a - sh.a)) < 0.3) {
      (b.taken ||= new Set()).add(sh);
      sh.boost = 34;
      if (sh.isPlayer) { Sound.boost(); shake = Math.max(shake, 0.15); if (state === 'race' && !sh.finished) rings++; }
    }
  }
  // finish
  if (!sh.finished && sh.s >= C.len) {
    sh.finished = true;
    sh.finishTime = raceTime - (sh.s - C.len) / Math.max(1, sh.v);
    if (sh.isPlayer && state === 'race') {
      const place = 1 + ships.filter((x) => x !== sh && x.finished && x.finishTime < sh.finishTime).length;
      banner(place === 1 ? 'VICTORY!' : ordinal(place).toUpperCase(), place !== 1);
      place === 1 ? Sound.win() : Sound.lose();
      resultAt = raceTime + 2;
    }
  }
  placeShip(sh, dt);
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _m4 = new THREE.Matrix4();
const _b = new THREE.Vector3(0, 0, 1);
function placeShip(sh, dt) {
  pathAt(sh.s, _p);
  radial(sh.a, _q);
  sh.holder.position.copy(_p).addScaledVector(_q, R_SHIP);
  _u.copy(_q).negate();                   // up = toward tube centre
  _r.crossVectors(_u, _b);                // right
  _m4.makeBasis(_r, _u, _b);
  sh.holder.quaternion.setFromRotationMatrix(_m4);
  sh.model.rotation.z = damp(sh.model.rotation.z, -sh.w * 0.22, 8, dt || 1);
  sh.model.position.y = Math.sin(raceTime * 6 + sh.s * 0.01) * 0.06;
  sh.model.visible = !(sh.inv > 0.45 && Math.floor(raceTime * 12) % 2);
  if (dt && sh.v > 1 && (!sh.isPlayer || Math.random() < 0.5)) {
    _r.set(0, 0, sh.isPlayer ? 3.4 : 1.6).applyQuaternion(sh.holder.quaternion).add(sh.holder.position);
    parts.emit(_r, _q.set(0, 0, 0), sh.boost > 5 ? 0xffffff : sh.look.color, sh.isPlayer ? 0.18 : 0.3 + (sh.boost > 5 ? 0.3 : 0), 0.4);
  }
}

/* ---------------- flow ---------------- */
function startRace() {
  Sound.ensure(); Portal.playStart(); guide.hide();
  paused = false; rings = 0; draftT = 0; lastPlace = 4;
  state = 'count';
  setupRace();
  raceTime = 0;
  countdown = 3.6;
  lastBeep = 4;
  $('menu').hidden = $('result').hidden = $('pause').hidden = true;
  $('hud').hidden = false;
  $('pauseBtn').hidden = false;
  $('touch').classList.add('on');
  $('track').querySelectorAll('b').forEach((b) => b.remove());
  ships.forEach((sh) => { const d = document.createElement('b'); d.style.color = '#' + sh.look.color.toString(16).padStart(6, '0'); if (sh.isPlayer) d.className = 'me'; $('track').appendChild(d); sh.dot = d; });
  Sound.engineOn('ship');
  Sound.startMusic();
}
function showMenu() {
  Portal.playStop(); guide.hide();
  state = 'menu';
  paused = false;
  $('menu').hidden = false;
  $('result').hidden = $('pause').hidden = true;
  $('hud').hidden = true;
  $('pauseBtn').hidden = true;
  $('touch').classList.remove('on');
  Sound.engineOff();
  setupRace();
  raceTime = 0;
  renderOpts();
}
function renderOpts() {
  const best = store.get('tr-best', {});
  $('total').textContent = `${raceStars()} / ${MAX_STARS}`; $('daily').innerHTML = daily.html(); $('lockMsg').hidden = true;
  $('shipOpts').innerHTML = SKINS.map((p, i) => { const lk = skinLock(i); return `<button class="${i === skinIdx ? 'on' : ''}${lk ? ' lock' : ''}" data-k="${i}" title="${p[0]}" aria-label="${p[0]}${lk ? `, unlocks at ${lk} stars` : ''}" style="background:radial-gradient(circle at 35% 30%, #fff 0 8%, ${hex(p[1])} 30%, ${hex(new THREE.Color(p[1]).multiplyScalar(0.45).getHex())})">${lk ? '🔒' : ''}</button>`; }).join('');
  $('courseOpts').innerHTML = COURSES.map((c, i) => {
    const b = best[i + '-' + diffIdx];
    const medal = b ? ['', '🥇', '🥈', '🥉'][b.place] || '🏁' : '', lk = courseLock(i);
    if (lk) return `<button class="opt lock" data-c="${i}" aria-label="${c.name}, unlocks at ${lk} stars">🔒 ${c.name}<small>${lk} ★ to unlock</small></button>`;
    return `<button class="opt ${i === courseIdx ? 'on' : ''}" data-c="${i}">${medal} ${c.name}<small>${b ? fmtTime(b.time) : c.note}</small></button>`;
  }).join('');
  $('diffOpts').innerHTML = DIFFS.map((d, i) => `<button class="opt ${i === diffIdx ? 'on' : ''}" data-d="${i}">${d.name}<small>${d.note}</small></button>`).join('');
}
function showResults() {
  state = 'done'; Portal.playStop(); guide.hide();
  Sound.engineOff();
  $('hud').hidden = true;
  $('pauseBtn').hidden = true;
  $('touch').classList.remove('on');
  const est = (sh) => (sh.finished ? sh.finishTime : raceTime + (C.len - sh.s) / Math.max(30, sh.v));
  const order = [...ships].sort((a, b) => est(a) - est(b));
  const place = order.indexOf(player) + 1;
  $('medal').textContent = ['🥇', '🥈', '🥉', '🏁'][place - 1];
  $('resTitle').textContent = place === 1 ? 'You win!' : place === 2 ? 'So close!' : place === 3 ? 'Podium!' : 'Keep flying!';
  const key = courseIdx + '-' + diffIdx;
  const best = store.get('tr-best', {}), before = allStars();
  const prev = best[key];
  const pb = !prev || player.finishTime < prev.time;
  best[key] = { time: pb ? player.finishTime : prev.time, place: Math.min(place, prev ? prev.place : 9) };
  store.set('tr-best', best);
  const dayDone = daily.check({ course: courseIdx, diff: diffIdx, place, hits: player.hits, rings, draft: draftT }), now = allStars();
  const fresh = onPortal ? SKINS.filter((p) => p[2] > before && p[2] <= now).map((p) => p[0]) : [];
  const freshC = onPortal ? COURSES.filter((c) => c.need > before && c.need <= now).map((c) => c.name) : [];
  $('resDay').hidden = false; $('resDay').textContent = daily.result(dayDone);
  const news = [...freshC.map((n) => `🔓 New course: ${n}`), ...(fresh.length ? [`🎨 New ship colour: ${fresh.join(', ')}`] : [])];
  if (!news.length && onPortal) { const up = COURSES.map((c, i) => [c, courseLock(i)]).find(([, lk]) => lk); if (up) news.push(`★ ${now} / ${up[1]}: ${up[0].name} opens at ${up[1]} stars`); }
  $('resNew').hidden = !news.length; $('resNew').textContent = news.join(' · ');
  if (place === 1 && (!prev || prev.place > 1)) Portal.celebrate();
  $('resSub').innerHTML = `${COURSES[courseIdx].name} · ${DIFFS[diffIdx].name} · ${player.hits} crash${player.hits === 1 ? '' : 'es'} ${pb ? '<span class="pb">NEW RECORD</span>' : `· record ${fmtTime(prev.time)}`}`;
  $('resTable').innerHTML = fitRows(order.map((sh, i) => ({ place: ['🥇', '🥈', '🥉', '4'][i], name: sh.name, info: (sh.finished ? '' : '≈ ') + fmtTime(est(sh)), me: sh.isPlayer })));
  const nx = nextCourse();
  $('next').hidden = nx === courseIdx;
  $('next').textContent = `${COURSES[nx].name} ▶`;
  $('result').hidden = false;
  autoNext(place === 1 && nx !== courseIdx ? $('next') : $('again')); // winners move on to the next track, others get another go
}
// next open course after this one (wraps round; stays put if nothing else is open)
function nextCourse() { for (let k = 1; k <= COURSES.length; k++) { const i = (courseIdx + k) % COURSES.length; if (!courseLock(i)) return i; } return courseIdx; }
function showLock(text, unlock) { // say how to earn it, and offer an ad when the portal has ads switched on
  $('lockMsg').hidden = false; $('lockTxt').textContent = text; $('lockAd').hidden = !Portal.ads;
  $('lockAd').onclick = async () => { $('lockAd').hidden = true; if (await Portal.rewarded()) { unlock(); showMenu(); } else $('lockTxt').textContent = 'No ad available right now'; };
}
$('courseOpts').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return;
  const i = +b.dataset.c, lk = courseLock(i);
  if (lk) { showLock(`Earn ${lk} ★ to open ${COURSES[i].name} (you have ${allStars()})`, () => { openedC = [...openedC, i]; store.set('tr-openc', openedC); courseIdx = i; store.set('tr-course', i); }); return; }
  courseIdx = i; store.set('tr-course', courseIdx); Sound.ensure(); Sound.pick(); showMenu(); });
$('diffOpts').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (!b) return; diffIdx = +b.dataset.d; store.set('tr-diff', diffIdx); Sound.ensure(); Sound.pick(); showMenu(); });
$('go').addEventListener('click', startRace);
// Between races a portal may show a short ad first.
let waiting = false;
async function replay(step) { if (waiting) return; waiting = true; try { await Portal.midgame(); } finally { waiting = false; } if (step) { courseIdx = nextCourse(); store.set('tr-course', courseIdx); } startRace(); }
$('again').addEventListener('click', () => replay(0));
$('next').addEventListener('click', () => replay(1));
$('daily').addEventListener('click', () => { courseIdx = daily.goal.course; store.set('tr-course', courseIdx); Sound.ensure(); Sound.pick(); showMenu(); });
wireSettings(gfx);
$('shipOpts').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return;
  const i = +b.dataset.k, lk = skinLock(i);
  if (lk) { showLock(`Earn ${lk} ★ to unlock ${SKINS[i][0]} (you have ${allStars()})`, () => { opened = [...opened, i]; store.set('tr-open', opened); skinIdx = i; store.set('tr-skin', i); }); return; }
  skinIdx = i; store.set('tr-skin', skinIdx); Sound.ensure(); Sound.pick(); showMenu(); });
$('toMenu').addEventListener('click', showMenu);
$('quit').addEventListener('click', showMenu);
$('restart').addEventListener('click', startRace);
$('resume').addEventListener('click', () => setPaused(false));
function setPaused(p) {
  if (state !== 'race' && state !== 'count') return;
  paused = p; keys.clear(); p ? Portal.playStop() : Portal.playStart();
  $('pause').hidden = !p;
  if (p) { Sound.engineOff(); Sound.stopMusic(); } else { Sound.engineOn('ship'); Sound.startMusic(); last = performance.now(); }
}
wireChrome(() => setPaused(!paused));
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyP' || (e.code === 'Escape' && !onPortal)) setPaused(!paused); // Escape belongs to the portal's fullscreen
  if ((e.code === 'Enter' || e.code === 'Space') && !$('menu').hidden && $('settings').hidden && e.target.tagName !== 'BUTTON') { e.preventDefault(); startRace(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) setPaused(true); });
addEventListener('blur', () => { if (!paused) setPaused(true); }); // clicking outside the game frame pauses too (Y8 rule)
bindTouch($('tL'), 'TouchL');
bindTouch($('tR'), 'TouchR');
let auto = false;
const guide = coach('tr', [
  { keys: ['A', 'D'], touch: '◀ ▶', text: 'Spin around the tube', done: () => down('ArrowLeft', 'KeyA', 'TouchL', 'ArrowRight', 'KeyD', 'TouchR') },
  { keys: ['A', 'D'], touch: '◀ ▶', text: 'Fly through the cyan rings for a boost', done: () => rings > 0, max: 12 },
  { keys: ['A', 'D'], touch: '◀ ▶', text: 'Tuck in right behind a rival to slipstream', done: () => player.drafting, max: 10 },
]);

/* ---------------- loop ---------------- */
let camA = -Math.PI / 2;
const camPos = new THREE.Vector3(), look = new THREE.Vector3();
function updateCamera(dt) {
  const sh = state === 'menu' ? ships.reduce((a, b) => (a.s > b.s ? a : b)) : player;
  camA += wrapA(sh.a - camA) * (1 - Math.exp(-7 * dt));
  const tall = clamp(1.3 - camera.aspect, 0, 0.9); // portrait phones: pull back and widen, or your ship fills half the screen
  const back = state === 'menu' ? 11 : 7 + tall * 5;
  pathAt(sh.s - back, camPos).add(radial(camA, _q).multiplyScalar(state === 'menu' ? 1.5 : 2.4 + tall * 0.8));
  pathAt(sh.s + 16, look).add(radial(sh.a, _q).multiplyScalar(3.4));
  camera.position.copy(camPos);
  if (shake > 0) { camera.position.x += rand(-1, 1) * shake * 0.4; camera.position.y += rand(-1, 1) * shake * 0.4; shake = Math.max(0, shake - dt * 2); }
  camera.up.copy(radial(camA, _q).negate());
  camera.lookAt(look);
  const fov = 68 + (sh.v - 60) * 0.18 + (sh.boost > 5 ? 4 : 0);
  camera.fov = damp(camera.fov, clamp(fov, 64, 82) + tall * 22, 3, dt);
  camera.updateProjectionMatrix();
  space.position.copy(camera.position);
  // streaks of light inside the tube for speed
  for (let i = 0; i < (dt ? 2 : 0); i++) {
    const s = sh.s + rand(40, 90);
    pathAt(s, _p).add(radial(rand(0, TAU), _q).multiplyScalar(rand(1.5, 6.2)));
    parts.emit(_p, _q.set(0, 0, 0), new THREE.Color().setHSL(C.def.hue + rand(-0.05, 0.05), 1, 0.7), 1.2, 0);
  }
}
function update(dt) {
  if (state === 'count') {
    countdown -= dt;
    const n = Math.ceil(countdown);
    if (n < lastBeep && n >= 1 && n <= 3) { lastBeep = n; banner(String(n)); Sound.beep(false); }
    if (countdown <= 0) { state = 'race'; banner('GO!'); Sound.beep(true); }
  } else raceTime += dt;
  for (const sh of ships) stepShip(sh, dt);
  // side-by-side bumps
  for (let i = 0; i < ships.length; i++) for (let j = i + 1; j < ships.length; j++) {
    const a = ships[i], b = ships[j];
    const da = wrapA(b.a - a.a);
    if (Math.abs(b.s - a.s) < 2.6 && Math.abs(da) < 0.27) {
      const push = (0.27 - Math.abs(da)) * 0.5 * Math.sign(da || 1);
      a.a = wrapA(a.a - push); b.a = wrapA(b.a + push);
      a.w -= push * 8; b.w += push * 8;
      if ((a.isPlayer || b.isPlayer) && state === 'race') { Sound.hit(0.3); shake = Math.max(shake, 0.2); }
    }
  }
  for (const o of C.obs) if (o.spin) o.grp.rotation.z = o.spin * raceTime;
  for (const b of C.boosts) b.mesh.rotation.z += dt * 3;
  if (state === 'race' && player.finished && raceTime >= resultAt) showResults();
  if (state === 'menu' && ships.every((s) => s.finished)) { setupRace(); raceTime = 0; }
}
let hudT = 0;
function updateHud(dt) {
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.08;
  const order = [...ships].sort((a, b) => (a.finished && b.finished ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.s - a.s));
  const place = order.indexOf(player) + 1;
  $('pos').innerHTML = `${place}<small>${ordinal(place).slice(-2)}</small>`;
  $('posOf').textContent = `of ${ships.length}`;
  $('time').textContent = fmtTime(raceTime);
  $('spd').textContent = Math.round(player.v * 12);
  $('draft').textContent = player.boost > 5 ? '⚡ BOOST' : player.drafting ? '≋ SLIPSTREAM' : '';
  for (const sh of ships) sh.dot.style.left = clamp(sh.s / C.len, 0, 1) * 100 + '%';
  if (state === 'race' && raceTime > 4 && !player.finished && place < lastPlace) popText(place === 1 ? 'You lead!' : `Up to ${ordinal(place)}`);
  if (state === 'race') lastPlace = place;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (hold) return;
  if (!paused) {
    update(dt);
    parts.update(dt);
    if (state === 'race' || state === 'count') { updateHud(dt); if (!player.finished) guide.update(dt); Sound.setEngine(clamp((player.v - 40) / 80, 0, 1), player.boost > 5 ? 1 : 0); }
  }
  updateCamera(paused ? 0 : dt);
  gfx.render(dt);
}
showMenu();
requestAnimationFrame((t) => {
  frame(t); $('load')?.remove(); Portal.loaded();
  if (onPortal) startRace(); // every portal player lands straight in a race (CrazyGames QA 'First gameplay start')
});

window.__tr = {
  get state() { return state; }, get ships() { return ships; }, get C() { return C; }, get player() { return player; }, get goals() { return { rings, draft: draftT }; },
  startRace, showMenu, camera, gfx, hold(v) { hold = v; },
  step(dt, cam) { update(dt); parts.update(dt); updateCamera(dt); cam?.(camera, player); gfx.render(0); },
  sim(sec, step = 1 / 60) { for (let t = 0; t < sec; t += step) { update(step); parts.update(step); updateCamera(step); } },
  courses: COURSES, courseLock,
  setCourse(i, d) { courseIdx = i; if (d != null) diffIdx = d; },
  autopilot(on) { auto = on; },
};
