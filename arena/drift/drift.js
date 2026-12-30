// Synthslide: a 3-lap synthwave racer against three AI rivals.
import * as THREE from 'three';
import {
  $, clamp, damp, rand, ordinal, fmtTime, isTouch, params, setupRenderer, Sound, down, bindTouch,
  Particles, store, banner, skyDome, starField, wireChrome, fitRows, keys, Portal, onPortal, coach, wireSettings, dailyGoal, popText, autoNext } from '../shared.js';

const W = 18;          // road width
const LAPS = 3;
const VMAX = 64, VBOOST = 88, ACC = 36, BOOST_ACC = 70, BRAKE = 55;
const KMH = 4;         // display factor

const TRACKS = [
  { name: 'Neon Bay', note: 'flowing night loop', neon: 0x2ef2ff, alt: 0xff3fd2, fog: 0x1a0838,
    sky: [[0, '#02010c'], [0.32, '#120540'], [0.47, '#5b1477'], [0.5, '#ff4f9a'], [0.502, '#1c0830'], [1, '#05020f']], sun: ['#ffe45c', '#ff3f9e'],
    pts: [[0, 0, 0], [90, 0, -10], [170, 0, 20], [215, 0, 100], [175, 0, 185], [85, 0, 195], [35, 0, 135], [-40, 0, 175], [-135, 0, 155], [-165, 0, 60], [-110, 0, -12]], scale: 1.15 },
  { name: 'Sunset Hills', note: 'rolling climbs and dips', neon: 0xffa62e, alt: 0xff3f6c, fog: 0x3a1230,
    sky: [[0, '#140428'], [0.3, '#4a0f4f'], [0.44, '#c2306a'], [0.5, '#ffb347'], [0.502, '#2a0c26'], [1, '#0a0410']], sun: ['#fff27a', '#ff5a3c'],
    pts: [[0, 0, 0], [100, 10, -30], [200, 22, 0], [245, 12, 90], [185, 0, 145], [105, -3, 112], [45, 8, 185], [-60, 18, 205], [-145, 8, 135], [-155, 0, 35], [-85, -2, -32]], scale: 1.25 },
  { name: 'Aurora Canyon', note: 'long, technical, fast', neon: 0x46ff9a, alt: 0xa45bff, fog: 0x081a2a,
    sky: [[0, '#01040c'], [0.3, '#062a3a'], [0.45, '#1b6b6a'], [0.5, '#8affc8'], [0.502, '#0a1820'], [1, '#02050a']], sun: ['#e8fff4', '#46ffb0'],
    pts: [[0, 0, 0], [60, 0, -60], [150, 10, -82], [232, 22, -22], [222, 12, 70], [142, 0, 92], [112, 0, 172], [182, 14, 242], [102, 26, 302], [-22, 16, 262], [-62, 6, 162], [-22, 0, 92], [-92, 0, 42], [-72, 0, -30]], scale: 1.2 },
];
const DIFFS = [
  { name: 'Rookie', note: 'relaxed', skill: [0.8, 0.84, 0.87] },
  { name: 'Pro', note: 'a real race', skill: [0.88, 0.915, 0.945] },
  { name: 'Elite', note: 'no mercy', skill: [0.95, 0.975, 1.0] },
];
const RIVALS = [
  { name: 'Volt', color: 0xff3fd2, accent: 0xff3fd2 },
  { name: 'Blaze', color: 0xff7a1a, accent: 0xffc93c },
  { name: 'Frost', color: 0x7a5cff, accent: 0x2ef2ff },
];
// name, body, glow, stars needed in the portal version (our own site has everything open)
const PAINTS = [['Ice', 0x15d6ff, 0x2ef2ff, 0], ['Hot pink', 0xff2f9e, 0xff6ad5, 0], ['Lime', 0x5cff3d, 0xa8ff5c, 0], ['Sunset', 0xff6a1a, 0xffb020, 2], ['Violet', 0x8a3dff, 0xb98cff, 4], ['Gold', 0xffc21a, 0xfff08a, 6],
  ['Ruby', 0xff1f3d, 0xff7a8a, 8], ['Midnight', 0x12143a, 0x2ef2ff, 10], ['Toxic', 0x10240f, 0x7dff2a, 13], ['Magma', 0x2a0a08, 0xff5a1a, 16], ['Ghost', 0xe9f0ff, 0xffffff, 20], ['Royal', 0x2a0a5c, 0xffc93c, 24]];
let opened = store.get('nd-open', []) || [];
const raceStars = () => Object.values(store.get('nd-best', {})).reduce((n, b) => n + Math.max(0, 4 - (b.place || 9)), 0);
const daily = dailyGoal('nd', [
  { text: 'Win a race on Neon Bay', track: 0, test: (q) => q.track === 0 && q.place === 1 },
  { text: 'Get 4 great drifts in one race', track: 2, test: (q) => q.full >= 4 },
  { text: 'Finish top 2 on Sunset Hills', track: 1, test: (q) => q.track === 1 && q.place <= 2 },
  { text: 'Drift boost 10 times in one race', track: 0, test: (q) => q.boosts >= 10 },
  { text: 'Reach the podium on Aurora Canyon', track: 2, test: (q) => q.track === 2 && q.place <= 3 },
  { text: 'Win any race', track: 1, test: (q) => q.place === 1 },
]);
const allStars = () => raceStars() + daily.bonus;
const paintLock = (i) => (onPortal && PAINTS[i][3] > allStars() && !opened.includes(i) ? PAINTS[i][3] : 0);
let paintIdx = clamp(store.get('nd-car', 0), 0, PAINTS.length - 1);
const playerLook = () => ({ name: 'You', color: PAINTS[paintIdx][1], accent: PAINTS[paintIdx][2] });

/* ---------------- scene ---------------- */
const canvas = $('c');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, 1, 0.3, 2400);
const gfx = setupRenderer(canvas, scene, camera, { bloomStrength: 0.65, bloomRadius: 0.35, bloomThreshold: 0.75 });
scene.environmentIntensity = 0.4;
const parts = new Particles(scene, 900, 0.6);
let world = null; // per-track group

const hemi = new THREE.HemisphereLight(0x9a7aff, 0x100620, 0.9);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xffc0f0, 1.4);
sunLight.position.set(-300, 400, -600);
scene.add(sunLight);

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  return t;
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const bright = (c, k) => new THREE.Color(c).multiplyScalar(k);

/* ---------------- track ---------------- */
let T = null; // current track data
function buildTrack(def) {
  if (world) { scene.remove(world); world.traverse((o) => { o.geometry?.dispose?.(); }); }
  world = new THREE.Group();
  scene.add(world);
  scene.fog = new THREE.Fog(def.fog, 160, 950);

  const curve = new THREE.CatmullRomCurve3(def.pts.map((p) => new THREE.Vector3(p[0] * def.scale, p[1], p[2] * def.scale)), true, 'centripetal');
  const len = curve.getLength();
  const N = Math.round(len / 2);
  const P = curve.getSpacedPoints(N); P.pop();
  const Tn = [], R = [], K = [], H = [];
  for (let i = 0; i < N; i++) {
    const t = P[(i + 1) % N].clone().sub(P[(i - 1 + N) % N]).normalize();
    Tn.push(t);
    R.push(new THREE.Vector3(-t.z, 0, t.x).normalize());
    H.push(Math.atan2(-t.x, -t.z));
  }
  for (let i = 0; i < N; i++) {
    const a = Tn[i], b = Tn[(i + 5) % N];
    K.push(Math.acos(clamp((a.x * b.x + a.z * b.z) / Math.hypot(a.x, a.z) / Math.hypot(b.x, b.z), -1, 1)));
  }
  let minY = Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  P.forEach((p) => { minY = Math.min(minY, p.y); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
  const groundY = minY - 1.5;
  T = { def, N, P, T: Tn, R, K, H, len, groundY, bounds: { minX, maxX, minZ, maxZ } };

  // Road surface
  const roadTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#151229'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(6, 0, 6, h); g.fillRect(w - 12, 0, 6, h);
    g.fillStyle = hex(def.alt); g.fillRect(w / 2 - 3, 0, 6, h * 0.45);
    g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(w / 4, 0, 2, h); g.fillRect((w * 3) / 4, 0, 2, h);
  }, true);
  const pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i <= N; i++) {
    const k = i % N, p = P[k], r = R[k];
    if (i > 0) dist += P[k].distanceTo(P[(i - 1) % N]);
    pos.push(p.x - r.x * W / 2, p.y + 0.02, p.z - r.z * W / 2, p.x + r.x * W / 2, p.y + 0.02, p.z + r.z * W / 2);
    uv.push(0, dist / (W * 1.6), 1, dist / (W * 1.6));
    if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const road = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.8, metalness: 0.1, envMapIntensity: 0.25, side: THREE.DoubleSide }));
  world.add(road);

  // Glowing side walls + dark skirt underneath
  const wall = (side, color) => {
    const p2 = [], i2 = [], sk = [];
    for (let i = 0; i <= N; i++) {
      const k = i % N, p = P[k], r = R[k], o = side * (W / 2 + 0.25);
      p2.push(p.x + r.x * o, p.y, p.z + r.z * o, p.x + r.x * o, p.y + 0.7, p.z + r.z * o);
      sk.push(p.x + r.x * o, p.y, p.z + r.z * o, p.x + r.x * o, p.y - 1.2, p.z + r.z * o);
      if (i < N) { const a = i * 2; i2.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3));
    g.setIndex(i2);
    world.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: bright(color, 1.25), side: THREE.DoubleSide, transparent: true, opacity: 0.5 })));
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(sk, 3));
    g2.setIndex(i2);
    world.add(new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: 0x0b0718, side: THREE.DoubleSide })));
  };
  wall(-1, def.neon);
  wall(1, def.alt);

  // Pylons with light caps along both sides
  const pyl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 1.5, 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.ceil(N / 10) * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
  let pc = 0;
  for (let i = 0; i < N; i += 10) {
    for (const side of [-1, 1]) {
      const p = P[i].clone().addScaledVector(R[i], side * (W / 2 + 1.4)); p.y += 0.75;
      m.compose(p, q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), H[i]), s1);
      pyl.setMatrixAt(pc, m);
      pyl.setColorAt(pc, bright((i / 10) % 2 ? def.neon : def.alt, 1.6));
      pc++;
    }
  }
  pyl.count = pc;
  world.add(pyl);

  // Supports under raised sections
  const supGeo = new THREE.CylinderGeometry(0.8, 1.1, 1, 8);
  const supMat = new THREE.MeshStandardMaterial({ color: 0x241a44, roughness: 0.7 });
  for (let i = 0; i < N; i += 12) {
    const h = P[i].y - groundY;
    if (h < 3) continue;
    const s = new THREE.Mesh(supGeo, supMat);
    s.scale.set(1, h, 1);
    s.position.set(P[i].x, groundY + h / 2 - 0.6, P[i].z);
    world.add(s);
  }

  // Start / finish gate + checkered line
  const checker = canvasTex(256, 32, (g, w, h) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); }
  });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(W, 2.2), new THREE.MeshBasicMaterial({ map: checker }));
  line.rotation.x = -Math.PI / 2;
  const gate = new THREE.Group();
  gate.add(line);
  line.position.y = 0.05;
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.2, 10, 1.2), new THREE.MeshStandardMaterial({ color: 0x1b1433, metalness: 0.6, roughness: 0.3 }));
    post.position.set(side * (W / 2 + 1.2), 5, 0);
    gate.add(post);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 10, 1.25), new THREE.MeshBasicMaterial({ color: bright(def.neon, 1.6) }));
    strip.position.set(side * (W / 2 + 0.55), 5, 0);
    gate.add(strip);
  }
  const bannerTex = canvasTex(1024, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, hex(def.neon)); gr.addColorStop(1, hex(def.alt));
    g.fillStyle = '#0d0820'; g.fillRect(0, 0, w, h);
    g.strokeStyle = gr; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
    g.font = '900 78px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = gr; g.fillText('SYNTHSLIDE  ·  ' + def.name.toUpperCase(), w / 2, h / 2 + 4, w - 70);
  });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(W + 3.6, 2.4, 0.8), [0, 0, 0, 0, 1, 1].map((v) => (v ? new THREE.MeshBasicMaterial({ map: bannerTex, color: 0xffffff }) : new THREE.MeshStandardMaterial({ color: 0x1b1433 }))));
  bar.position.y = 10.4;
  gate.add(bar);
  gate.position.copy(P[0]);
  gate.rotation.y = H[0];
  world.add(gate);

  // Checkpoint arches
  for (let k = 1; k < 4; k++) {
    const i = Math.floor((k * N) / 4);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(W / 2 + 1.5, 0.35, 8, 48, Math.PI), new THREE.MeshBasicMaterial({ color: bright(k % 2 ? def.alt : def.neon, 1.8) }));
    arch.position.copy(P[i]);
    arch.rotation.y = H[i];
    world.add(arch);
  }

  // Boost pads on straight sections
  const padTex = canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 16; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let y = 40; y < h; y += 90) { g.beginPath(); g.moveTo(18, y + 40); g.lineTo(w / 2, y); g.lineTo(w - 18, y + 40); g.stroke(); }
  }, true);
  T.pads = [];
  const used = [];
  for (let i = Math.floor(N * 0.12); i < N * 0.95 && T.pads.length < 5; i += 7) {
    if (K[i] > 0.04 || K[(i + 10) % N] > 0.05 || used.some((u) => Math.abs(u - i) < N / 7)) continue;
    used.push(i);
    const lat = (T.pads.length % 2 ? 1 : -1) * W * 0.22;
    const p = P[i].clone().addScaledVector(R[i], lat);
    const tex = padTex.clone(); tex.needsUpdate = true;
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), new THREE.MeshBasicMaterial({ map: tex, color: bright(0xffd23c, 1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pad.rotation.order = 'YXZ';
    pad.rotation.y = H[i];
    pad.rotation.x = -Math.PI / 2;
    pad.position.copy(p).y += 0.06;
    world.add(pad);
    T.pads.push({ p, mesh: pad, tex });
  }

  // Ground + grid
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({ color: 0x06030e }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = groundY - 0.05;
  world.add(ground);
  const grid = new THREE.GridHelper(4000, 160, bright(def.alt, 1.3), bright(def.neon, 0.35));
  grid.position.y = groundY;
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  world.add(grid);

  // City towers off the track
  const winTex = canvasTex(96, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let y = 3; y < h; y += 9) for (let x = 3; x < w; x += 8) {
      if (Math.random() < 0.3) { g.fillStyle = ['#ffd27a', '#7af4ff', '#ff8ad8', '#c9b8ff'][Math.floor(Math.random() * 4)]; g.globalAlpha = 0.25 + Math.random() * 0.5; g.fillRect(x, y, 4, 5); g.globalAlpha = 1; }
    }
  });
  winTex.colorSpace = THREE.SRGBColorSpace;
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x0d0a1c, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.9 });
  const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), towerMat, 130);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, span = Math.max(maxX - minX, maxZ - minZ) / 2 + 160;
  let tc = 0, tries = 0;
  while (tc < 130 && tries < 4000) {
    tries++;
    const x = cx + rand(-span, span), z = cz + rand(-span, span);
    let near = Infinity;
    for (let i = 0; i < N; i += 3) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < near) near = d; }
    const nd = Math.sqrt(near);
    if (nd < W / 2 + 26) continue;
    const w = rand(10, 26), d = rand(10, 26), h = (rand(18, 40) + Math.random() ** 3 * 110) * clamp((nd - 20) / 60, 0.35, 1);
    m.compose(new THREE.Vector3(x, groundY + h / 2, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand(0, Math.PI)), new THREE.Vector3(w, h, d));
    towers.setMatrixAt(tc++, m);
  }
  towers.count = tc;
  world.add(towers);

  // Retro sun + mountain ring + sky
  const sunTex = canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, def.sun[0]); gr.addColorStop(1, def.sun[1]);
    g.fillStyle = gr; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) { const y = h * 0.52 + i * i * 3.2 + i * 10; g.fillRect(0, y, w, 3 + i * 1.6); }
  });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false, color: bright(0xffffff, 1.6) }));
  sun.position.set(cx - 200, groundY + 140, cz - 1250);
  sun.lookAt(cx, groundY + 140, cz);
  world.add(sun);

  const mp = [], mi = [];
  const segs = 140, rr = 1150;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const hgt = (i % segs === 0 ? 60 : 40 + Math.abs(Math.sin(i * 1.7) * 90) + Math.random() * 70);
    mp.push(cx + Math.cos(a) * rr, groundY - 2, cz + Math.sin(a) * rr, cx + Math.cos(a) * (rr - 40), groundY + hgt, cz + Math.sin(a) * (rr - 40));
    if (i < segs) { const b = i * 2; mi.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3));
  mg.setIndex(mi);
  world.add(new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: 0x0c0620, side: THREE.DoubleSide, fog: false })));
  world.add(new THREE.LineSegments(new THREE.WireframeGeometry(mg), new THREE.LineBasicMaterial({ color: bright(def.alt, 1.2), fog: false, transparent: true, opacity: 0.5 })));

  T.sky = skyDome(world, def.sky, 1500);
  T.stars = starField(world, 900, 1400, 0.12);

  // Minimap base
  const mini = $('mini'), mg2 = mini.getContext('2d');
  const sc = 250 / Math.max(maxX - minX, maxZ - minZ);
  T.mm = (p) => [25 + (p.x - minX) * sc + (250 - (maxX - minX) * sc) / 2, 25 + (p.z - minZ) * sc + (250 - (maxZ - minZ) * sc) / 2];
  const base = document.createElement('canvas'); base.width = base.height = 300;
  const bg = base.getContext('2d');
  bg.lineJoin = 'round';
  bg.strokeStyle = 'rgba(255,255,255,.22)'; bg.lineWidth = 16; bg.beginPath();
  P.forEach((p, i) => { const [x, y] = T.mm(p); i ? bg.lineTo(x, y) : bg.moveTo(x, y); }); bg.closePath(); bg.stroke();
  bg.strokeStyle = hex(def.neon); bg.lineWidth = 4; bg.stroke();
  const [sx, sy] = T.mm(P[0]); bg.fillStyle = '#fff'; bg.fillRect(sx - 6, sy - 6, 12, 12);
  T.mmBase = base; T.mmCtx = mg2;
}

/* ---------------- cars ---------------- */
// Car shell built from cross-sections along its length: [z, half-widths at sill / shoulder / deck, heights at sill / shoulder / deck].
function loft(sections) {
  const ring = ([z, a, b, c, ya, yb, yc]) => [[-a, ya, z], [-b, yb, z], [-c, yc, z], [c, yc, z], [b, yb, z], [a, ya, z]];
  const pos = [], quad = (p, q, r, s) => pos.push(...p, ...q, ...r, ...p, ...r, ...s), rings = sections.map(ring);
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; quad(rings[i][k], rings[i + 1][k], rings[i + 1][n], rings[i][n]); }
  const cap = (r, flip) => { for (let k = 1; k < 5; k++) pos.push(...r[0], ...(flip ? r[k + 1] : r[k]), ...(flip ? r[k] : r[k + 1])); };
  cap(rings[0], false); cap(rings[rings.length - 1], true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
const shellGeo = loft([[-2.62, 0.72, 0.8, 0.7, 0.28, 0.36, 0.42], [-2.3, 0.98, 1.04, 0.9, 0.2, 0.44, 0.53], [-1.45, 1, 1.18, 0.94, 0.2, 0.62, 0.78], [-0.6, 0.95, 1.02, 0.86, 0.2, 0.55, 0.8], [0.5, 0.95, 1.05, 0.9, 0.2, 0.6, 0.85], [1.45, 1.02, 1.24, 1, 0.2, 0.72, 0.95], [2.15, 1, 1.14, 0.98, 0.32, 0.7, 0.96], [2.38, 0.9, 1, 0.88, 0.45, 0.66, 0.88]]);
const canopyGeo = loft([[-1.15, 0.72, 0.68, 0.6, 0.72, 0.76, 0.78], [-0.15, 0.76, 0.68, 0.52, 0.76, 1.02, 1.22], [0.55, 0.76, 0.68, 0.52, 0.8, 1.04, 1.25], [1.8, 0.74, 0.66, 0.56, 0.86, 0.92, 0.97]]);
const roofGeo = loft([[-0.2, 0.5, 0.5, 0.48, 1.2, 1.22, 1.25], [0.55, 0.5, 0.5, 0.48, 1.22, 1.26, 1.28], [1.75, 0.3, 0.3, 0.28, 0.94, 0.98, 1.0]]);
const stripeGeo = loft([[-2.58, 0.16, 0.16, 0.16, 0.4, 0.42, 0.445], [-2.3, 0.18, 0.18, 0.18, 0.5, 0.52, 0.545], [-1.45, 0.2, 0.2, 0.2, 0.74, 0.77, 0.8], [-1.1, 0.2, 0.2, 0.2, 0.74, 0.77, 0.8]]);
const tyreGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.42, 26).rotateZ(Math.PI / 2), ringGeo = new THREE.TorusGeometry(0.33, 0.028, 8, 26).rotateY(Math.PI / 2), hubGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.43, 20).rotateZ(Math.PI / 2);
let carGlow = null;
function makeCar(look) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: look.color, metalness: 0.55, roughness: 0.28, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0e0e1a, metalness: 0.4, roughness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x05081c, metalness: 0.9, roughness: 0.08, flatShading: true });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa0b8, metalness: 0.9, roughness: 0.25 });
  const light = new THREE.MeshBasicMaterial({ color: bright(look.accent, 1.25) });
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; };
  const box = (w, h, d, mat, x, y, z, rx) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx);
  add(shellGeo, paint); add(canopyGeo, glass); add(roofGeo, paint); add(stripeGeo, new THREE.MeshStandardMaterial({ color: look.accent, emissive: look.accent, emissiveIntensity: 0.25, roughness: 0.4 }));
  box(1.7, 0.07, 0.4, dark, 0, 0.22, -2.45); box(2.16, 0.14, 2, dark, 0, 0.24, 0);                                 // splitter, floor
  box(1.86, 0.34, 0.08, dark, 0, 0.36, 2.46);                                                                  // rear valance (the diffuser sits inside it)
  for (let k = -2; k <= 2; k++) box(0.05, 0.2, 0.3, dark, k * 0.3, 0.33, 2.3);                                  // diffuser fins
  const head = new THREE.MeshBasicMaterial({ color: bright(0xffffff, 3) }), tail = new THREE.MeshBasicMaterial({ color: bright(0xff2040, 3) });
  for (const s of [-1, 1]) {
    const h = box(0.5, 0.07, 0.12, head, s * 0.68, 0.52, -2.3); h.rotation.set(0.15, -s * 0.35, -s * 0.12);      // slim headlights
    box(0.05, 0.05, 1.9, light, s * 1.07, 0.33, 0);                                                              // side strips
    box(0.07, 0.36, 0.1, dark, s * 0.7, 1.1, 2.1); box(0.06, 0.3, 0.62, paint, s * 1.12, 1.32, 2.12);            // wing struts and end plates
    box(0.2, 0.12, 0.3, dark, s * 0.95, 0.86, -0.55);                                                            // mirrors
    const e = add(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 12), metal, s * 0.42, 0.5, 2.42); e.rotation.x = Math.PI / 2;
    box(0.5, 0.04, 0.5, dark, s * 0.5, 0.8, -1.55, 0.14);                                                        // bonnet vents
  }
  box(2.24, 0.07, 0.5, paint, 0, 1.3, 2.12, 0.12);
  const tl = box(1.72, 0.08, 0.05, tail, 0, 0.74, 2.41);
  const wheels = [];
  for (const [x, z] of [[1.04, -1.45], [-1.04, -1.45], [1.08, 1.45], [-1.08, 1.45]]) {
    const piv = new THREE.Group(); piv.position.set(x, 0.46, z); g.add(piv);
    const w = new THREE.Group(); piv.add(w);
    w.add(new THREE.Mesh(tyreGeo, dark), new THREE.Mesh(hubGeo, dark));
    for (const s of [-1, 1]) { const q = new THREE.Mesh(ringGeo, light); q.position.x = s * 0.215; w.add(q); }
    for (let k = 0; k < 3; k++) { const q = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.6), metal); q.rotation.x = (k * Math.PI) / 3; w.add(q); }
    wheels.push({ piv, w });
  }
  carGlow ||= canvasTex(128, 128, (c) => {
    const gr = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), new THREE.MeshBasicMaterial({ map: carGlow, color: bright(look.accent, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.07; g.add(glow);
  scene.add(g);
  return { group: g, wheels, tail: tl, glow };
}

function setFade(c, f) { // 1 = solid, 0 = hidden; materials only switch to transparent while fading
  if (c.fade === f) return; c.fade = f;
  c.mats ||= (() => { const m = new Set(); c.group.traverse((o) => o.material && m.add(o.material)); return [...m].map((mat) => ({ mat, op: mat.opacity, tr: mat.transparent })); })();
  c.group.visible = f > 0.03;
  for (const { mat, op, tr } of c.mats) { const t = tr || f < 0.99; if (mat.transparent !== t) { mat.transparent = t; mat.needsUpdate = true; } mat.opacity = op * (f < 0.99 ? f : 1); mat.depthWrite = tr ? mat.depthWrite : f >= 0.99; }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3();
function newCar(look, isPlayer, skill) {
  const m = makeCar(look);
  return {
    ...m, look, name: look.name, isPlayer, skill, ai: !isPlayer,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), heading: 0, speed: 0, steer: 0,
    idx: 0, lap: -1, prog: 0, finished: false, finishTime: 0, lapStart: 0, bestLap: Infinity,
    boostT: 0, charge: 0, drifting: false, lane: 0, laneTarget: 0, laneT: 0, wrongT: 0, place: 0, y: 0,
  };
}

let cars = [], player = null, boosts = 0, fullBoosts = 0, lastPlace = 4;
function wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

function placeOnGrid() {
  const { N, P, R, H } = T;
  const slots = [[8, -0.25], [8, 0.25], [17, -0.25], [17, 0.25]];
  cars.forEach((c, i) => {
    const [back, lat] = slots[i];
    const k = N - back;
    c.idx = k;
    c.pos.copy(P[k]).addScaledVector(R[k], lat * W);
    c.heading = H[k];
    c.speed = 0; c.vel.set(0, 0, 0); c.steer = 0;
    c.lap = -1; c.prog = -back; c.finished = false; c.finishTime = 0; c.lapStart = 0; c.bestLap = Infinity;
    c.boostT = 0; c.charge = 0; c.drifting = false;
    c.lane = lat * W; c.laneTarget = c.lane; c.laneT = rand(1, 3); c.wrongT = 0;
    c.ai = !c.isPlayer || state === 'menu';
    syncCar(c, 0);
  });
}

function nearestIdx(c) {
  const { N, P } = T;
  let best = c.idx, bd = Infinity;
  for (let j = -8; j <= 24; j++) {
    const k = (c.idx + j + N) % N;
    const d = (P[k].x - c.pos.x) ** 2 + (P[k].z - c.pos.z) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
function fullNearest(pos) {
  let best = 0, bd = Infinity;
  T.P.forEach((p, k) => { const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2; if (d < bd) { bd = d; best = k; } });
  return best;
}

function aiInput(c, dt) {
  const { N, P, R, K } = T;
  c.laneT -= dt;
  if (c.laneT <= 0) { c.laneT = rand(1.5, 4); c.laneTarget = rand(-W * 0.28, W * 0.28); }
  // dodge a car just ahead
  for (const o of cars) {
    if (o === c) continue;
    const ahead = ((o.idx - c.idx + N) % N);
    if (ahead > 0 && ahead < 8 && Math.abs(o.lane - c.lane) < 3 && o.speed < c.speed) { c.laneTarget = clamp(o.lane > 0 ? o.lane - 5 : o.lane + 5, -W * 0.32, W * 0.32); }
  }
  c.lane = damp(c.lane, c.laneTarget, 1.2, dt);
  const la = (c.idx + 9 + Math.floor(Math.max(0, c.speed) * 0.42)) % N;
  _v.copy(P[la]).addScaledVector(R[la], c.lane);
  const desired = Math.atan2(-(_v.x - c.pos.x), -(_v.z - c.pos.z));
  const diff = wrap(desired - c.heading);
  let curv = 0;
  for (let k = 6; k <= 46; k += 4) curv = Math.max(curv, K[(c.idx + k + Math.floor(c.speed * 0.35)) % N]);
  let skill = c.skill;
  if (player && state === 'race' && !c.finished) skill += clamp((player.prog - c.prog) / 500, -0.06, 0.07);
  const target = VMAX * skill * (1 - clamp(curv * 1.55, 0, 0.6));
  if (c.boostT <= 0 && curv < 0.03 && Math.random() < dt * 0.05 * skill) c.boostT = 0.7;
  return { thr: c.speed < target ? 1 : 0.2, brake: c.speed > target + 5 ? 1 : 0, steer: clamp(-diff * 2.4, -1, 1), drift: false };
}

function playerInput() {
  let steer = 0;
  if (down('ArrowLeft', 'KeyA', 'TouchL')) steer -= 1;
  if (down('ArrowRight', 'KeyD', 'TouchR')) steer += 1;
  return {
    thr: isTouch ? (down('TouchB') ? 0 : 1) : down('ArrowUp', 'KeyW') ? 1 : 0,
    brake: down('ArrowDown', 'KeyS', 'TouchB') ? 1 : 0,
    steer,
    drift: down('Space', 'ShiftLeft', 'ShiftRight', 'TouchD'),
  };
}

let shake = 0;
function stepCar(c, dt, frozen) {
  if (frozen) { c.speed = 0; c.vel.set(0, 0, 0); syncCar(c, 0); return; }
  const inp = c.ai ? aiInput(c, dt) : playerInput();
  c.steer = damp(c.steer, inp.steer, 9, dt);
  const fwd = _f.set(-Math.sin(c.heading), 0, -Math.cos(c.heading));
  const boosting = c.boostT > 0;
  const vmax = boosting ? VBOOST : VMAX;

  // longitudinal
  if (inp.thr) c.speed += ACC * inp.thr * Math.max(0, 1 - c.speed / vmax) * dt * 1.6;
  if (boosting) { c.speed += BOOST_ACC * Math.max(0, 1 - c.speed / VBOOST) * dt; c.boostT -= dt; }
  if (inp.brake) c.speed -= (c.speed > 0 ? BRAKE : 14) * dt;
  if (!inp.thr && !inp.brake) c.speed -= c.speed * 0.35 * dt;
  if (c.speed > vmax) c.speed = damp(c.speed, vmax, 2, dt);
  c.speed = clamp(c.speed, -14, VBOOST + 4);

  // drift
  const wantDrift = inp.drift && Math.abs(c.steer) > 0.25 && c.speed > 22;
  if (wantDrift) {
    c.drifting = true;
    c.charge += dt * (0.6 + Math.abs(c.steer) * 0.6);
    c.speed -= c.speed * 0.1 * dt;
  } else if (c.drifting) {
    c.drifting = false;
    const t = c.charge > 2.4 ? 1.7 : c.charge > 1.4 ? 1.1 : c.charge > 0.6 ? 0.6 : 0;
    if (t) { c.boostT = Math.max(c.boostT, t); if (c.isPlayer) { Sound.boost(); shake = Math.max(shake, 0.15); if (state === 'race' && !c.finished) { boosts++; if (t > 1) fullBoosts++; popText(t > 1.5 ? 'PERFECT DRIFT!' : t > 1 ? 'GREAT DRIFT!' : 'Nice drift'); } } }
    c.charge = 0;
  }

  // steering
  const sp = Math.abs(c.speed);
  let yaw = c.steer * 1.95 * Math.min(1, sp / 12) * (1 - 0.32 * Math.min(1, sp / VMAX));
  if (c.drifting) yaw *= 1.55;
  c.heading -= yaw * dt * Math.sign(c.speed || 1);

  // velocity follows heading with grip (lower when drifting -> slide)
  fwd.set(-Math.sin(c.heading), 0, -Math.cos(c.heading));
  const grip = c.drifting ? 2.2 : 9;
  _w.copy(fwd).multiplyScalar(c.speed);
  c.vel.lerp(_w, 1 - Math.exp(-grip * dt));
  c.pos.addScaledVector(c.vel, dt);

  // track position, walls, laps
  const prev = c.idx;
  c.idx = nearestIdx(c);
  const d = c.idx - prev;
  if (d < -T.N / 2) {
    c.lap++;
    if (c.lap >= 1) {
      const lt = raceTime - c.lapStart;
      c.bestLap = Math.min(c.bestLap, lt);
    }
    c.lapStart = raceTime;
    if (c.lap >= LAPS && !c.finished && state !== 'menu') finishCar(c);
    else if (c.isPlayer && state === 'race' && c.lap === LAPS - 1) { banner('FINAL LAP', true); Sound.pick(); }
  } else if (d > T.N / 2) c.lap--;
  c.prog = c.lap * T.N + c.idx;

  const { P, R, T: Tn } = T;
  const k = c.idx, r = R[k];
  const lat = (c.pos.x - P[k].x) * r.x + (c.pos.z - P[k].z) * r.z;
  const lim = W / 2 - 1.25;
  if (Math.abs(lat) > lim) {
    const sgn = Math.sign(lat);
    c.pos.x -= r.x * (lat - sgn * lim);
    c.pos.z -= r.z * (lat - sgn * lim);
    const vn = (c.vel.x * r.x + c.vel.z * r.z) * sgn;
    if (vn > 0) {
      c.vel.x -= r.x * sgn * vn * 1.4;
      c.vel.z -= r.z * sgn * vn * 1.4;
      if (vn > 5) {
        c.speed *= 0.9;
        if (c.isPlayer) { Sound.hit(Math.min(1, vn / 25)); shake = Math.max(shake, Math.min(0.6, vn / 40)); }
        _v.copy(c.pos).addScaledVector(r, sgn * 1.1); _v.y = c.y + 0.6;
        for (let i = 0; i < 12; i++) parts.emit(_v, _w.set(rand(-4, 4), rand(2, 7), rand(-4, 4)).addScaledVector(c.vel, 0.3), 0xffd27a, 0.5, 2, 12);
      }
    }
    c.speed *= 1 - 0.5 * dt;
    const off = wrap(T.H[k] - c.heading);
    if (c.speed > 0 && Math.abs(off) < 1.2) c.heading += off * Math.min(1, dt * 1.5); // scrape along the wall
  }
  // height on the road
  const t = Tn[k];
  const along = (c.pos.x - P[k].x) * t.x + (c.pos.z - P[k].z) * t.z;
  const hz = Math.hypot(t.x, t.z) || 1;
  c.y = P[k].y + (along / hz) * t.y;
  c.slope = t.y / hz * (fwd.x * t.x + fwd.z * t.z) / hz;
  c.pos.y = c.y;

  // pads
  for (const pad of T.pads) {
    if ((pad.p.x - c.pos.x) ** 2 + (pad.p.z - c.pos.z) ** 2 < 14 && Math.abs(pad.p.y - c.pos.y) < 2) {
      if (c.boostT < 1.0 && c.isPlayer && !c.ai) Sound.boost();
      c.boostT = Math.max(c.boostT, 1.3);
    }
  }
  // wrong way
  if (c.isPlayer) {
    const dot = fwd.x * t.x + fwd.z * t.z;
    c.wrongT = dot < -0.3 && sp > 5 ? c.wrongT + dt : 0;
  }
  syncCar(c, dt);
}

const tierColor = [0x2ef2ff, 0x2ef2ff, 0xff8a00, 0xff3fd2];
function syncCar(c, dt) {
  const g = c.group;
  g.position.copy(c.pos);
  g.rotation.order = 'YXZ';
  g.rotation.y = c.heading;
  // body roll from steering, pitch from slope
  g.rotation.x = damp(g.rotation.x, Math.atan(c.slope || 0), 8, dt || 1);
  g.rotation.z = damp(g.rotation.z, c.steer * Math.min(1, Math.abs(c.speed) / VMAX) * (c.drifting ? 0.09 : 0.05), 6, dt || 1);
  for (let i = 0; i < 4; i++) {
    c.wheels[i].w.rotation.x -= (c.speed * (dt || 0)) / 0.46;
    if (i < 2) c.wheels[i].piv.rotation.y = -c.steer * 0.45;
  }
  c.tail.material.color.setScalar(0).add(bright(0xff2040, c.speed < 1 ? 5 : 2.4));
  if (!dt) return;
  // drift sparks + boost flames
  const tier = c.charge > 2.4 ? 3 : c.charge > 1.4 ? 2 : c.charge > 0.6 ? 1 : 0;
  if (c.drifting && Math.random() < 0.9) {
    for (const x of [1.1, -1.1]) {
      _v.set(x, 0.2, 1.5); g.localToWorld(_v);
      parts.emit(_v, _w.set(rand(-2, 2), rand(1, 4), rand(-2, 2)), tierColor[tier], 0.35, 1.5, 10);
    }
  }
  if (c.boostT > 0) {
    for (const x of [0.55, -0.55]) {
      _v.set(x, 0.55, 2.4); g.localToWorld(_v);
      _w.set(Math.sin(c.heading), 0, Math.cos(c.heading)).multiplyScalar(12);
      parts.emit(_v, _w, Math.random() < 0.5 ? 0xff6a1a : 0x2ef2ff, 0.22, 1.2);
    }
  }
}

let raceTime = 0, state = 'menu', countdown = 0, trackIdx = store.get('nd-track', 0), diffIdx = store.get('nd-diff', onPortal ? 0 : 1), resultAt = 0;
function finishCar(c) {
  c.finished = true;
  c.finishTime = raceTime;
  if (c.isPlayer) {
    c.ai = true;
    const place = 1 + cars.filter((o) => o !== c && o.finished && o.finishTime < c.finishTime).length;
    banner(place === 1 ? 'VICTORY!' : ordinal(place).toUpperCase(), place !== 1);
    place === 1 ? Sound.win() : Sound.lose();
    resultAt = raceTime + 2.2;
  }
}

/* ---------------- race flow ---------------- */
function setupRace() {
  cars.forEach((c) => scene.remove(c.group));
  buildTrack(TRACKS[trackIdx]);
  const d = DIFFS[diffIdx];
  cars = RIVALS.map((r, i) => newCar(r, false, d.skill[i]));
  player = newCar(playerLook(), true, 0.93);
  cars.push(player);
  // shuffle rivals so the strongest is not always on pole
  cars.sort(() => Math.random() - 0.5);
  const pi = cars.indexOf(player);
  [cars[pi], cars[3]] = [cars[3], cars[pi]];
  placeOnGrid();
}

function startRace() {
  Sound.ensure(); Portal.playStart(); paused = false;
  state = 'count';
  setupRace();
  cars.forEach((c) => { c.ai = !c.isPlayer; });
  raceTime = 0; boosts = fullBoosts = 0; lastPlace = 4;
  countdown = 3.6;
  lastBeep = 4;
  $('menu').hidden = $('result').hidden = $('pause').hidden = true;
  $('hud').hidden = $('mini').hidden = false;
  $('pauseBtn').hidden = false;
  $('touch').classList.add('on');
  Sound.engineOn('car');
  Sound.startMusic();
  camIntro = 1;
  const a = player.heading + 2.5; // start the fly-in here, wherever the camera was before
  camPos.set(player.pos.x + Math.sin(a) * 14, player.pos.y + 4.4, player.pos.z + Math.cos(a) * 14); camLook.copy(player.pos);
}
let lastBeep = 4, camIntro = 0, paused = false, hold = false;
const guide = coach('nd', [
  { keys: ['W', '↑'], text: 'Hold for gas', done: () => player.speed > 18 },
  { keys: ['A', 'D'], touch: '◀ ▶', text: 'Steer', done: () => down('ArrowLeft', 'KeyA', 'TouchL', 'ArrowRight', 'KeyD', 'TouchR') },
  { keys: ['Space'], touch: 'DRIFT', text: 'Hold while turning to drift', done: () => player.charge > 0.5, max: 14 },
  { keys: ['Space'], touch: 'DRIFT', text: 'Let go for a boost!', when: () => player.charge > 0.6, done: () => player.boostT > 0, max: 6 },
]);

function showMenu() {
  Portal.playStop(); guide.hide(); paused = false;
  state = 'menu';
  $('menu').hidden = false;
  $('result').hidden = $('pause').hidden = true;
  $('hud').hidden = $('mini').hidden = true;
  $('pauseBtn').hidden = true;
  $('touch').classList.remove('on');
  Sound.engineOff();
  setupRace();
  cars.forEach((c) => { c.ai = true; c.skill = 0.9 + Math.random() * 0.06; });
  raceTime = 0;
  renderOpts();
}
function renderOpts() {
  const best = store.get('nd-best', {});
  $('trackOpts').innerHTML = TRACKS.map((t, i) => {
    const b = best[i + '-' + diffIdx];
    const medal = b ? ['', '🥇', '🥈', '🥉'][b.place] || '🏁' : '';
    return `<button class="opt ${i === trackIdx ? 'on' : ''}" data-t="${i}">${medal} ${t.name}<small>${b ? fmtTime(b.time) : t.note}</small></button>`;
  }).join('');
$('total').textContent = `${raceStars()} / 27`; $('daily').innerHTML = daily.html(); $('lockMsg').hidden = true;
  $('carOpts').innerHTML = PAINTS.map((p, i) => { const lk = paintLock(i); return `<button class="${i === paintIdx ? 'on' : ''}${lk ? ' lock' : ''}" data-c="${i}" title="${p[0]}" aria-label="${p[0]}${lk ? `, unlocks at ${lk} stars` : ''}" style="background:linear-gradient(135deg, ${hex(p[1])} 58%, ${hex(p[2])} 60%)">${lk ? '🔒' : ''}</button>`; }).join('');
  $('diffOpts').innerHTML = DIFFS.map((d, i) => `<button class="opt ${i === diffIdx ? 'on' : ''}" data-d="${i}">${d.name}<small>${d.note}</small></button>`).join('');
}
$('trackOpts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  trackIdx = +b.dataset.t; store.set('nd-track', trackIdx); Sound.ensure(); Sound.pick(); showMenu();
});
$('diffOpts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  diffIdx = +b.dataset.d; store.set('nd-diff', diffIdx); Sound.ensure(); Sound.pick(); renderOpts();
});
$('go').addEventListener('click', startRace);
// Between races a portal may show a short ad first.
let waiting = false;
async function replay(step) { if (waiting) return; waiting = true; try { await Portal.midgame(); } finally { waiting = false; } if (step) { trackIdx = (trackIdx + step) % TRACKS.length; store.set('nd-track', trackIdx); } startRace(); }
$('again').addEventListener('click', () => replay(0));
$('next').addEventListener('click', () => replay(1));
$('daily').addEventListener('click', () => { trackIdx = daily.goal.track; store.set('nd-track', trackIdx); Sound.ensure(); Sound.pick(); showMenu(); });
wireSettings(gfx);
$('carOpts').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return;
  const i = +b.dataset.c, lk = paintLock(i);
  if (lk) { // say how to earn it, and offer an ad when the portal has ads switched on
    $('lockMsg').hidden = false; $('lockTxt').textContent = `Earn ${lk} ★ to unlock ${PAINTS[i][0]} (you have ${allStars()})`; $('lockAd').hidden = !Portal.ads;
    $('lockAd').onclick = async () => { $('lockAd').hidden = true; if (await Portal.rewarded()) { opened = [...opened, i]; store.set('nd-open', opened); paintIdx = i; store.set('nd-car', i); showMenu(); } else $('lockTxt').textContent = 'No ad available right now'; };
    return;
  }
  paintIdx = i; store.set('nd-car', paintIdx); Sound.ensure(); Sound.pick(); showMenu(); });
$('toMenu').addEventListener('click', showMenu);
$('quit').addEventListener('click', showMenu);
$('restart').addEventListener('click', startRace);
$('resume').addEventListener('click', () => setPaused(false));

function setPaused(p) {
  if (state !== 'race' && state !== 'count') return;
  paused = p; keys.clear(); p ? Portal.playStop() : Portal.playStart();
  $('pause').hidden = !p;
  if (p) { Sound.engineOff(); Sound.stopMusic(); } else { Sound.engineOn('car'); Sound.startMusic(); last = performance.now(); }
}
wireChrome(() => setPaused(!paused));
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyP' || (e.code === 'Escape' && !onPortal)) setPaused(!paused); // Escape belongs to the portal's fullscreen
  if (e.code === 'KeyR' && state === 'race' && !paused && !player.finished) {
    player.idx = fullNearest(player.pos);
    const k = player.idx;
    player.pos.copy(T.P[k]); player.heading = T.H[k]; player.speed = 0; player.vel.set(0, 0, 0);
  }
  if ((e.code === 'Enter' || e.code === 'Space') && !$('menu').hidden && $('settings').hidden && e.target.tagName !== 'BUTTON') { e.preventDefault(); startRace(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) setPaused(true); });
addEventListener('blur', () => { if (!paused) setPaused(true); }); // clicking outside the game frame pauses too (Y8 rule)
bindTouch($('tLeft'), 'TouchL');
bindTouch($('tRight'), 'TouchR');
bindTouch($('tBrake'), 'TouchB');
bindTouch($('tDrift'), 'TouchD');

function showResults() {
  state = 'done'; Portal.playStop(); guide.hide();
  Sound.engineOff();
  $('hud').hidden = $('mini').hidden = true;
  $('pauseBtn').hidden = true;
  $('touch').classList.remove('on');
  const est = (c) => {
    if (c.finished) return c.finishTime;
    const remain = (LAPS * T.N - c.prog) * 2;
    return raceTime + remain / Math.max(20, c.speed);
  };
  const order = [...cars].sort((a, b) => est(a) - est(b));
  const place = order.indexOf(player) + 1;
  $('medal').textContent = ['🥇', '🥈', '🥉', '🏁'][place - 1];
  $('resTitle').textContent = place === 1 ? 'You win!' : place === 2 ? 'So close!' : place === 3 ? 'Podium!' : 'Keep racing!';
  const key = trackIdx + '-' + diffIdx;
  const best = store.get('nd-best', {}), before = allStars();
  const prev = best[key];
  const pb = !prev || player.finishTime < prev.time;
  best[key] = { time: pb ? player.finishTime : prev.time, place: Math.min(place, prev ? prev.place : 9), lap: Math.min(player.bestLap, prev ? prev.lap || Infinity : Infinity) };
  store.set('nd-best', best);
  const dayDone = daily.check({ track: trackIdx, diff: diffIdx, place, boosts, full: fullBoosts }), now = allStars(), fresh = onPortal ? PAINTS.filter((p) => p[3] > before && p[3] <= now).map((p) => p[0]) : [];
  $('resDay').hidden = false; $('resDay').textContent = daily.result(dayDone);
  $('resNew').hidden = !fresh.length; $('resNew').textContent = `🎨 New paint: ${fresh.join(', ')}`;
  if (place === 1 && (!prev || prev.place > 1)) Portal.celebrate();
  $('resSub').innerHTML = `${TRACKS[trackIdx].name} · ${DIFFS[diffIdx].name} · best lap ${fmtTime(player.bestLap)} ${pb ? '<span class="pb">NEW RECORD</span>' : `· record ${fmtTime(prev.time)}`}`;
  $('resTable').innerHTML = fitRows(order.map((c, i) => ({ place: ['🥇', '🥈', '🥉', '4'][i], name: c.name, info: (c.finished ? '' : '≈ ') + fmtTime(est(c)), me: c.isPlayer })));
  $('next').textContent = `${TRACKS[(trackIdx + 1) % TRACKS.length].name} ▶`;
  $('result').hidden = false;
  autoNext(place === 1 ? $('next') : $('again')); // winners move on to the next track, others get another go
}

/* ---------------- camera + HUD ---------------- */
const camPos = new THREE.Vector3(0, 30, 0), camLook = new THREE.Vector3();
let orbitT = 0;
function updateCamera(dt) {
  if (state === 'menu') {
    orbitT += dt;
    const lead = cars[0];
    const k = lead.idx, p = T.P[k];
    const a = orbitT * 0.25;
    _v.set(p.x + Math.cos(a) * 26, p.y + 9 + Math.sin(orbitT * 0.3) * 3, p.z + Math.sin(a) * 26);
    camPos.lerp(_v, 1 - Math.exp(-2 * dt));
    camLook.lerp(lead.pos, 1 - Math.exp(-5 * dt));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    for (const o of cars) setFade(o, 1);
    camera.fov = damp(camera.fov, 60, 3, dt);
    camera.updateProjectionMatrix();
    return;
  }
  const c = player;
  const fwd = _f.set(-Math.sin(c.heading), 0, -Math.cos(c.heading));
  const vdir = c.vel.lengthSq() > 4 ? _w.copy(c.vel).normalize() : _w.copy(fwd);
  const dir = _v.copy(fwd).multiplyScalar(0.6).addScaledVector(vdir, 0.4).normalize();
  const dist = 7 + Math.max(0, c.speed) * 0.03;
  const desired = new THREE.Vector3().copy(c.pos).addScaledVector(dir, -dist);
  desired.y = c.pos.y + 2.9;
  if (camIntro > 0) {
    camIntro = Math.max(0, camIntro - dt * 0.4);
    const e = camIntro * camIntro, a = e * 2.5, d = dist + e * 7; // swing round from the front quarter to behind
    desired.set(c.pos.x + (Math.sin(c.heading + a)) * d, c.pos.y + 2.9 + e * 1.5, c.pos.z + Math.cos(c.heading + a) * d);
  }
  camPos.lerp(desired, 1 - Math.exp(-(camIntro > 0 ? 14 : 8) * dt));
  const look = new THREE.Vector3().copy(c.pos).addScaledVector(fwd, 7 * (1 - camIntro));
  look.y += 1.3;
  camLook.lerp(look, 1 - Math.exp(-10 * dt));
  camera.position.copy(camPos);
  if (shake > 0) { camera.position.x += rand(-1, 1) * shake; camera.position.y += rand(-1, 1) * shake; shake = Math.max(0, shake - dt * 1.5); }
  camera.lookAt(camLook);
  // Rivals between the chase camera and your car turn see-through (and vanish right at the lens), so your own car always stays clear.
  const dMe = player.group.position.distanceTo(camera.position);
  for (const o of cars) if (o !== player) { const d = o.group.position.distanceTo(camera.position); setFade(o, damp(o.fade ?? 1, d < 4.6 ? 0 : d < dMe - 0.6 ? 0.3 : 1, 12, dt)); }
  const fov = 58 + 12 * clamp(c.speed / VMAX, 0, 1) + (c.boostT > 0 ? 9 : 0);
  camera.fov = damp(camera.fov, fov, 4, dt);
  camera.updateProjectionMatrix();
  // speed streaks while boosting
  if (c.boostT > 0) {
    for (let i = 0; i < 3; i++) {
      _v.copy(c.pos).addScaledVector(fwd, rand(25, 45)).add(_w.set(rand(-9, 9), rand(0.5, 7), rand(-9, 9)));
      parts.emit(_v, _w.copy(fwd).multiplyScalar(-90), 0x9fd8ff, 0.35, 0);
    }
  }
}

let hudT = 0;
function updateHud(dt) {
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.08;
  const order = [...cars].sort((a, b) => (a.finished && b.finished ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog));
  const place = order.indexOf(player) + 1;
  $('pos').innerHTML = `${place}<small>${ordinal(place).slice(-2)}</small>`;
  $('posOf').textContent = `of ${cars.length}`;
  if (state === 'race' && raceTime > 4 && !player.finished && place < lastPlace) popText(place === 1 ? 'You lead!' : `Up to ${ordinal(place)}`);
  lastPlace = place;
  $('lap').textContent = `${clamp(player.lap + 1, 1, LAPS)} / ${LAPS}`;
  $('time').textContent = fmtTime(raceTime);
  $('spd').textContent = Math.round(Math.abs(player.speed) * KMH);
  const tier = player.charge > 2.4 ? 3 : player.charge > 1.4 ? 2 : player.charge > 0.6 ? 1 : 0;
  $('boostFill').style.width = (player.boostT > 0 ? 100 : Math.min(100, (player.charge / 2.4) * 100)) + '%';
  $('boostBar').className = 'bar tier' + (player.boostT > 0 ? 3 : tier);
  $('wrong').hidden = player.wrongT < 1;
  // minimap
  const g = T.mmCtx;
  g.clearRect(0, 0, 300, 300);
  g.drawImage(T.mmBase, 0, 0);
  for (const c of cars) {
    const [x, y] = T.mm(c.pos);
    g.fillStyle = hex(c.look.accent);
    g.beginPath(); g.arc(x, y, c.isPlayer ? 10 : 7, 0, Math.PI * 2); g.fill();
    if (c.isPlayer) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
  }
}

/* ---------------- main loop ---------------- */
function collide() {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    if (d > 2.7 || d < 0.001 || Math.abs(a.pos.y - b.pos.y) > 2) continue;
    // treat cars as slightly elongated: closer along heading is fine at 2.7 on the side, tighter front/back
    const nx = dx / d, nz = dz / d, push = (2.7 - d) / 2;
    a.pos.x -= nx * push; a.pos.z -= nz * push;
    b.pos.x += nx * push; b.pos.z += nz * push;
    const rel = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
    if (rel < 0) {
      const imp = -rel * 0.6;
      a.vel.x -= nx * imp; a.vel.z -= nz * imp;
      b.vel.x += nx * imp; b.vel.z += nz * imp;
      if ((a.isPlayer || b.isPlayer) && imp > 2) { Sound.hit(Math.min(1, imp / 12)); shake = Math.max(shake, Math.min(0.4, imp / 30)); }
      _v.copy(a.pos).add(b.pos).multiplyScalar(0.5); _v.y += 0.8;
      if (imp > 3) for (let k = 0; k < 10; k++) parts.emit(_v, _w.set(rand(-5, 5), rand(2, 6), rand(-5, 5)), 0xffffff, 0.4, 2, 10);
    }
  }
}

function update(dt) {
  const frozen = state === 'count';
  if (state === 'count') {
    countdown -= dt;
    const n = Math.ceil(countdown);
    if (n < lastBeep && n >= 1 && n <= 3) { lastBeep = n; banner(String(n)); Sound.beep(false); }
    if (countdown <= 0) { state = 'race'; banner('GO!'); Sound.beep(true); }
  }
  if (state === 'race' || state === 'done' || state === 'menu') raceTime += dt;
  for (const c of cars) stepCar(c, dt, frozen);
  collide();
  if (state === 'race' && player.finished && raceTime >= resultAt) showResults();
  for (const pad of T.pads) pad.tex.offset.y -= dt * 1.5;
  if (state === 'menu' && cars.every((c) => c.lap >= LAPS)) { placeOnGrid(); }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (hold) return;
  if (paused) { gfx.render(0); return; }
  update(dt);
  parts.update(dt);
  updateCamera(dt);
  if (T.sky) T.sky.position.set(camera.position.x, 0, camera.position.z);
  if (state === 'race' || state === 'count') {
    updateHud(dt); if (!player.finished) guide.update(dt);
    Sound.setEngine(clamp(Math.abs(player.speed) / VBOOST, 0, 1), player.boostT > 0 ? 1 : 0);
  }
  gfx.render(dt);
}

showMenu();
requestAnimationFrame((t) => {
  frame(t); $('load')?.remove(); Portal.loaded();
  if (onPortal) startRace(); // every portal player lands straight in a race (CrazyGames QA 'First gameplay start')
});

// Test hook: fast-forward the simulation without rendering.
window.__nd = {
  get state() { return state; }, get cars() { return cars; }, get player() { return player; }, get T() { return T; }, get drifts() { return [boosts, fullBoosts]; },
  startRace, showMenu, camera, gfx, hold(v) { hold = v; },
  step(dt, cam) { update(dt); parts.update(dt); updateCamera(dt); T.sky?.position.set(camera.position.x, 0, camera.position.z); cam?.(camera, player); gfx.render(0); },
  sim(sec, step = 1 / 60) { for (let t = 0; t < sec; t += step) { update(step); parts.update(step); updateCamera(step); } },
  setTrack(i, d) { trackIdx = i; if (d != null) diffIdx = d; },
  autopilot(on) { player.ai = on; player.skill = 0.95; },
};
