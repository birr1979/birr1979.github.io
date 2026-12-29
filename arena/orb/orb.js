// Orb Clash: sumo battle on a crumbling hex arena against three AI orbs.
import * as THREE from 'three';
import {
  $, clamp, damp, rand, isTouch, setupRenderer, Sound, down, bindTouch, joystick,
  Particles, store, banner, skyDome, starField, wireChrome, fitRows,
} from '../shared.js';

const SIZE = 2.25;      // hex circumradius
const RINGS = 6;
const ORB_R = 1.2;
const WIN_ROUNDS = 3;
const DIFFS = [
  { name: 'Rookie', note: 'gentle', react: 0.55, acc: 0.72, dash: 0.45, aim: 0.6 },
  { name: 'Pro', note: 'scrappy', react: 0.3, acc: 0.88, dash: 0.75, aim: 0.8 },
  { name: 'Elite', note: 'ruthless', react: 0.14, acc: 1.0, dash: 1.0, aim: 0.95 },
];
const FIGHTERS = [
  { name: 'You', color: 0x2ef2ff },
  { name: 'Volt', color: 0xff3fd2 },
  { name: 'Blaze', color: 0xffa62e },
  { name: 'Viper', color: 0x56ff8a },
];
const POWERS = {
  mega: { color: 0xb45bff, label: '🟣 MEGA', time: 6 },
  shock: { color: 0xffe14d, label: '🟡 SHOCK', time: 0 },
  turbo: { color: 0x46ff9a, label: '🟢 TURBO', time: 6 },
};

/* ---------------- scene ---------------- */
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 3000);
const gfx = setupRenderer($('c'), scene, camera, { bloomStrength: 0.75, bloomRadius: 0.5, bloomThreshold: 0.7 });
scene.environmentIntensity = 0.7;
scene.fog = new THREE.FogExp2(0x0b0624, 0.006);
const parts = new Particles(scene, 1200, 0.7);

scene.add(new THREE.HemisphereLight(0xa08cff, 0x1a0630, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.position.set(20, 40, 25);
scene.add(key);

skyDome(scene, [[0, '#020010'], [0.35, '#0e0636'], [0.5, '#3a0f5c'], [0.56, '#160828'], [1, '#05010f']], 1400);
starField(scene, 1500, 1300, -0.2);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const bright = (c, k) => new THREE.Color(c).multiplyScalar(k);

// Glowing abyss far below
const abyss = new THREE.Mesh(new THREE.CircleGeometry(260, 64), new THREE.MeshBasicMaterial({
  map: canvasTex(256, 256, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, '#ff3fd2'); gr.addColorStop(0.25, '#7a1fff'); gr.addColorStop(0.6, '#1a0640'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }), transparent: true, fog: false, depthWrite: false,
}));
abyss.rotation.x = -Math.PI / 2;
abyss.position.y = -70;
scene.add(abyss);

// Floating rocks around the arena
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a1a4a, roughness: 0.8, flatShading: true });
const rocks = [];
for (let i = 0; i < 46; i++) {
  const r = new THREE.Mesh(rockGeo, rockMat);
  const a = Math.random() * Math.PI * 2, d = rand(45, 140);
  r.position.set(Math.cos(a) * d, rand(-40, 25), Math.sin(a) * d);
  r.scale.setScalar(rand(1.5, 7));
  r.userData.spin = new THREE.Vector3(rand(-0.3, 0.3), rand(-0.3, 0.3), 0);
  r.userData.bob = rand(0, 6);
  scene.add(r);
  rocks.push(r);
}
// Corner crystals
const gems = [];
for (let k = 0; k < 6; k++) {
  const a = (k / 6) * Math.PI * 2 + Math.PI / 6, d = 34;
  // glowing crystal on a floating stub at each corner
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 0.2, 4, 6), rockMat);
  stub.position.set(Math.cos(a) * d, -3, Math.sin(a) * d);
  scene.add(stub);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.3), new THREE.MeshBasicMaterial({ color: bright(k % 2 ? 0xff3fd2 : 0x2ef2ff, 1.8) }));
  gem.position.set(Math.cos(a) * d, 1.2, Math.sin(a) * d);
  gem.scale.y = 1.8;
  scene.add(gem);
  gems.push(gem);
}

/* ---------------- hex arena ---------------- */
const hexTex = canvasTex(256, 256, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 10, w / 2, w / 2, w / 2);
  gr.addColorStop(0, '#2a1d52'); gr.addColorStop(1, '#120a2a');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
  const hex = (rad) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; g[k ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * rad, w / 2 + Math.sin(a) * rad); } g.closePath(); };
  g.strokeStyle = '#ffffff'; g.lineWidth = 9; hex(w * 0.455); g.stroke();
  g.globalAlpha = 0.25; g.lineWidth = 3; hex(w * 0.3); g.stroke(); g.globalAlpha = 1;
});
const tiles = [];
const tileMap = new Map();
for (let q = -RINGS; q <= RINGS; q++) {
  for (let r = Math.max(-RINGS, -q - RINGS); r <= Math.min(RINGS, -q + RINGS); r++) {
    const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    const x = SIZE * Math.sqrt(3) * (q + r / 2), z = SIZE * 1.5 * r;
    const t = { q, r, ring, x, z, y: 0, vy: 0, state: 'ok', warnT: 0, spin: new THREE.Vector3(), rot: new THREE.Euler() };
    tileMap.set(q + ',' + r, tiles.length);
    tiles.push(t);
  }
}
const tileGeo = new THREE.CylinderGeometry(SIZE * 0.95, SIZE * 0.86, 1.2, 6);
const sideMat = new THREE.MeshStandardMaterial({ color: 0x1b1238, metalness: 0.6, roughness: 0.35 });
const topMat = new THREE.MeshBasicMaterial({ map: hexTex, color: 0xffffff });
const tileMesh = new THREE.InstancedMesh(tileGeo, [sideMat, topMat, sideMat], tiles.length);
tileMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(tileMesh);
const ringColor = (ring) => new THREE.Color().setHSL(0.52 + ring * 0.07, 0.9, 0.62).multiplyScalar(1.15);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _c = new THREE.Color();

function tileAt(x, z) {
  const qf = ((Math.sqrt(3) / 3) * x - z / 3) / SIZE, rf = ((2 / 3) * z) / SIZE, sf = -qf - rf;
  let q = Math.round(qf), r = Math.round(rf), s = Math.round(sf);
  const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
  const i = tileMap.get(q + ',' + r);
  return i == null ? null : tiles[i];
}
function resetTiles() {
  for (const t of tiles) { t.state = 'ok'; t.y = 0; t.vy = 0; t.warnT = 0; t.rot.set(0, 0, 0); t.spin.set(rand(-2, 2), 0, rand(-2, 2)); }
  arenaRing = RINGS;
}
function drawTiles(time) {
  tiles.forEach((t, i) => {
    if (t.state === 'gone') { _m.makeScale(0, 0, 0); tileMesh.setMatrixAt(i, _m); return; }
    _p.set(t.x, t.y - 0.6, t.z);
    _q.setFromEuler(t.rot);
    _m.compose(_p, _q, _s);
    tileMesh.setMatrixAt(i, _m);
    if (t.state === 'warn') {
      const blink = Math.sin(time * 22) > 0 ? 1 : 0.35;
      _c.setRGB(2.2 * blink, 0.3 * blink, 0.3 * blink);
    } else _c.copy(ringColor(t.ring)).multiplyScalar(0.85 + 0.15 * Math.sin(time * 2 - t.ring * 0.7));
    tileMesh.setColorAt(i, _c);
  });
  tileMesh.instanceMatrix.needsUpdate = true;
  tileMesh.instanceColor.needsUpdate = true;
}
let arenaRing = RINGS;
function updateTiles(dt) {
  for (const t of tiles) {
    if (t.state === 'warn') {
      t.warnT -= dt;
      t.y = Math.sin(t.warnT * 60) * 0.05;
      if (t.warnT <= 0) { t.state = 'fall'; t.vy = 0; }
    } else if (t.state === 'fall') {
      t.vy -= 30 * dt;
      t.y += t.vy * dt;
      t.rot.x += t.spin.x * dt; t.rot.z += t.spin.z * dt;
      if (t.y < -80) t.state = 'gone';
    }
  }
}
function crumbleRing(ring) {
  let n = 0;
  for (const t of tiles) if (t.ring === ring && t.state === 'ok') { t.state = 'warn'; t.warnT = 1.8 + Math.random() * 0.5; n++; }
  if (n) Sound.noise(1.2, 0.12, 200, 0.6);
}
function crumbleRandom(count) {
  const ok = tiles.filter((t) => t.state === 'ok' && t.ring > 0 && t.ring <= arenaRing);
  for (let k = 0; k < count && ok.length; k++) {
    const t = ok.splice(Math.floor(Math.random() * ok.length), 1)[0];
    t.state = 'warn'; t.warnT = 1.6;
  }
}

/* ---------------- orbs ---------------- */
function nameSprite(text, color) {
  const tex = canvasTex(256, 64, (g, w, h) => {
    g.font = '900 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(text, w / 2, h / 2);
    g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fillText(text, w / 2, h / 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(4, 1, 1);
  s.renderOrder = 10;
  return s;
}
const shadowTex = canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
function makeOrb(f, i) {
  const g = new THREE.Group();
  const ball = new THREE.Group();
  g.add(ball);
  const core = new THREE.Mesh(new THREE.SphereGeometry(ORB_R, 48, 32), new THREE.MeshPhysicalMaterial({ color: f.color, metalness: 0.25, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, emissive: f.color, emissiveIntensity: 0.12 }));
  ball.add(core);
  const band = new THREE.Mesh(new THREE.TorusGeometry(ORB_R * 1.005, 0.11, 8, 48), new THREE.MeshBasicMaterial({ color: bright(f.color, 2.2) }));
  ball.add(band);
  const band2 = band.clone(); band2.rotation.y = Math.PI / 2; ball.add(band2);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const light = new THREE.PointLight(f.color, 30, 12, 2);
  light.position.y = 0.5;
  g.add(light);
  const tag = nameSprite(f.name, f.color);
  tag.position.y = 2.6;
  g.add(tag);
  const aura = new THREE.Mesh(new THREE.SphereGeometry(ORB_R * 1.35, 24, 16), new THREE.MeshBasicMaterial({ color: bright(0xb45bff, 1.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(aura);
  scene.add(g);
  return {
    ...f, idx: i, isPlayer: i === 0, group: g, ball, shadow, light, tag, aura,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), y: 0, vy: 0, alive: true, falling: false,
    dashCd: 0, dashT: 0, face: new THREE.Vector3(0, 0, -1), mass: 1, scale: 1,
    power: null, powerT: 0, lastHit: null, lastHitT: 0, wins: 0, kos: 0, falls: 0,
    ai: { think: 0, target: null, goal: new THREE.Vector3(), mode: 'hunt', wantDash: false },
  };
}
const orbs = FIGHTERS.map(makeOrb);
const player = orbs[0];

/* ---------------- power-ups ---------------- */
const powerups = [];
function spawnPower() {
  const ok = tiles.filter((t) => t.state === 'ok' && t.ring < arenaRing);
  if (!ok.length) return;
  const t = ok[Math.floor(Math.random() * ok.length)];
  const kinds = Object.keys(POWERS);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), new THREE.MeshBasicMaterial({ color: bright(POWERS[kind].color, 2) }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: bright(POWERS[kind].color, 1.6) }));
  ring.rotation.x = Math.PI / 2;
  m.add(ring);
  m.position.set(t.x, 1.4, t.z);
  scene.add(m);
  powerups.push({ kind, mesh: m, tile: t, t: 0 });
}
function clearPowers() { powerups.splice(0).forEach((p) => scene.remove(p.mesh)); }
function applyPower(o, kind) {
  o.power = kind;
  o.powerT = POWERS[kind].time;
  if (kind === 'shock') {
    o.power = null;
    _p.copy(o.pos); _p.y = 0.8;
    parts.burst(_p, 0xffe14d, 90, 26, 0.7);
    shockwave(o.pos, 0xffe14d);
    for (const t of orbs) {
      if (t === o || !t.alive || t.falling) continue;
      const dx = t.pos.x - o.pos.x, dz = t.pos.z - o.pos.z, d = Math.hypot(dx, dz);
      if (d < 10) {
        const f = (1 - d / 10) * 34 / t.mass + 8;
        t.vel.x += (dx / (d || 1)) * f; t.vel.z += (dz / (d || 1)) * f;
        t.lastHit = o; t.lastHitT = 3;
      }
    }
    if ((o.isPlayer && state !== 'menu') || nearPlayer(o)) { Sound.boom(); shakeAmt = 0.8; }
  } else {
    if (o.isPlayer && state !== 'menu') Sound.pick();
  }
}
const nearPlayer = (o) => state !== 'menu' && player.alive && o.pos.distanceTo(player.pos) < 18;
let auto = false;
const waves = [];
function shockwave(pos, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 48), new THREE.MeshBasicMaterial({ color: bright(color, 2), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(pos.x, 0.3, pos.z);
  scene.add(m);
  waves.push({ m, t: 0 });
}

/* ---------------- match flow ---------------- */
let state = 'menu', diffIdx = store.get('oc-diff', 1), round = 0, roundT = 0, countdown = 0, lastBeep = 4, nextCrumble = 0, nextPower = 0, roundEndT = 0, paused = false;
let shakeAmt = 0;
function spawnOrbs() {
  const start = [[0, 9], [9, 0], [0, -9], [-9, 0]];
  const rot = Math.floor(Math.random() * 4);
  orbs.forEach((o, i) => {
    const [x, z] = start[(i + rot) % 4];
    o.pos.set(x, 0, z); o.vel.set(0, 0, 0); o.y = 0; o.vy = 0;
    o.alive = true; o.falling = false; o.dashCd = 0.5; o.dashT = 0; o.mass = 1; o.scale = 1; o.power = null; o.powerT = 0; o.lastHit = null;
    o.face.set(-x, 0, -z).normalize();
    o.group.visible = true; o.shadow.visible = true;
    o.ai.think = rand(0, 0.3); o.ai.target = null;
  });
}
function startMatch() {
  Sound.ensure();
  orbs.forEach((o) => { o.wins = 0; o.kos = 0; o.falls = 0; });
  round = 0;
  $('menu').hidden = $('result').hidden = $('pause').hidden = true;
  $('hud').hidden = false;
  $('pauseBtn').hidden = false;
  $('touch').classList.add('on');
  $('feed').innerHTML = '';
  Sound.startMusic();
  nextRound();
}
function nextRound() {
  round++;
  resetTiles();
  clearPowers();
  spawnOrbs();
  state = 'count';
  countdown = 2.6;
  lastBeep = 4;
  roundT = 0;
  nextCrumble = 11;
  nextPower = 4;
  banner('ROUND ' + round, true);
  renderChips();
}
function endRound() {
  const alive = orbs.filter((o) => o.alive);
  state = 'roundEnd';
  roundEndT = 2.6;
  if (alive.length === 1) {
    const w = alive[0];
    w.wins++;
    banner(w.isPlayer ? 'YOU WIN THE ROUND!' : w.name + ' WINS', true);
    w.isPlayer ? Sound.win() : Sound.lose();
    _p.copy(w.pos); _p.y = 2;
    parts.burst(_p, w.color, 120, 18, 1.4, 10);
  } else {
    banner('DRAW', true);
  }
  renderChips();
}
function finishMatch() {
  state = 'done';
  $('hud').hidden = true;
  $('pauseBtn').hidden = true;
  $('touch').classList.remove('on');
  const order = [...orbs].sort((a, b) => b.wins - a.wins || b.kos - a.kos || a.falls - b.falls);
  const place = order.indexOf(player) + 1;
  const won = place === 1;
  const st = store.get('oc-stats', { played: 0, won: 0, streak: 0, best: 0, kos: 0 });
  st.played++; st.kos += player.kos;
  if (won) { st.won++; st.streak++; st.best = Math.max(st.best, st.streak); } else st.streak = 0;
  store.set('oc-stats', st);
  $('medal').textContent = won ? '🏆' : ['', '🥇', '🥈', '🥉', '💥'][place];
  $('resTitle').textContent = won ? 'Champion!' : place === 2 ? 'Runner-up' : 'Knocked out';
  $('resSub').innerHTML = `${DIFFS[diffIdx].name} · ${player.kos} KO${player.kos === 1 ? '' : 's'} by you · win streak ${st.streak}${won && st.streak === st.best && st.streak > 1 ? ' <span class="pb">BEST STREAK</span>' : ''}`;
  $('resTable').innerHTML = fitRows(order.map((o, i) => ({ place: ['🥇', '🥈', '🥉', '4'][i], name: `<span style="color:#${o.color.toString(16).padStart(6, '0')}">●</span> ${o.name}`, info: `${o.wins} round${o.wins === 1 ? '' : 's'} · ${o.kos} KO`, me: o.isPlayer })));
  $('result').hidden = false;
  won ? Sound.win() : Sound.lose();
}
function showMenu() {
  state = 'menu';
  paused = false;
  $('menu').hidden = false;
  $('result').hidden = $('pause').hidden = true;
  $('hud').hidden = true;
  $('pauseBtn').hidden = true;
  $('touch').classList.remove('on');
  resetTiles();
  clearPowers();
  spawnOrbs();
  orbs.forEach((o) => { o.wins = 0; });
  $('diffOpts').innerHTML = DIFFS.map((d, i) => `<button class="opt ${i === diffIdx ? 'on' : ''}" data-d="${i}">${d.name}<small>${d.note}</small></button>`).join('');
  const st = store.get('oc-stats', null);
  $('stats').textContent = st ? `Matches won ${st.won} / ${st.played} · best win streak ${st.best} · total KOs ${st.kos}` : '';
}
function renderChips() {
  $('chips').innerHTML = orbs.map((o) => `<div class="chip ${o.alive ? '' : 'out'} ${o.isPlayer ? 'me' : ''}" style="color:#${o.color.toString(16).padStart(6, '0')}"><span class="dot"></span><span style="color:#fff">${o.name}</span><span class="pips">${'●'.repeat(o.wins)}${'○'.repeat(Math.max(0, WIN_ROUNDS - o.wins))}</span></div>`).join('');
  $('roundLbl').textContent = `Round ${round} · first to ${WIN_ROUNDS}`;
}
function feed(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  $('feed').prepend(d);
  setTimeout(() => d.remove(), 4000);
  while ($('feed').children.length > 4) $('feed').lastChild.remove();
}
const tagOf = (o) => `<span style="color:#${o.color.toString(16).padStart(6, '0')}">${o.name}</span>`;

$('diffOpts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  diffIdx = +b.dataset.d; store.set('oc-diff', diffIdx); Sound.ensure(); Sound.pick(); showMenu();
});
$('go').addEventListener('click', startMatch);
$('again').addEventListener('click', startMatch);
$('toMenu').addEventListener('click', showMenu);
$('quit').addEventListener('click', showMenu);
$('restart').addEventListener('click', () => { paused = false; startMatch(); });
$('resume').addEventListener('click', () => setPaused(false));
function setPaused(p) {
  if (state === 'menu' || state === 'done') return;
  paused = p;
  $('pause').hidden = !p;
  if (p) Sound.stopMusic(); else { Sound.startMusic(); last = performance.now(); }
}
wireChrome(() => setPaused(!paused));
addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' || e.code === 'Escape') setPaused(!paused);
  if ((e.code === 'Enter' || e.code === 'Space') && !$('menu').hidden) { e.preventDefault(); startMatch(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) setPaused(true); });
addEventListener('blur', () => { if (!paused) setPaused(true); }); // clicking outside the game frame pauses too (Y8 rule)
const stick = joystick($('stick'));
bindTouch($('tDash'), 'TouchDash');

/* ---------------- control ---------------- */
const _d = new THREE.Vector3(), _e = new THREE.Vector3();
function playerControl() {
  let x = 0, z = 0;
  if (down('ArrowLeft', 'KeyA')) x -= 1;
  if (down('ArrowRight', 'KeyD')) x += 1;
  if (down('ArrowUp', 'KeyW')) z -= 1;
  if (down('ArrowDown', 'KeyS')) z += 1;
  x += stick.x; z += stick.y;
  _d.set(x, 0, z);
  if (_d.lengthSq() > 1) _d.normalize();
  return { move: _d.clone(), dash: down('Space', 'TouchDash') };
}
function edgeDanger(o) {
  // 0 safe .. 1 at the edge: probe tiles in the direction of travel and around
  const sp = o.vel.length();
  let danger = 0;
  for (const look of [1.5, 3, 4.5]) {
    const dx = sp > 0.5 ? o.vel.x / sp : 0, dz = sp > 0.5 ? o.vel.z / sp : 0;
    const t = tileAt(o.pos.x + dx * look * (1 + sp / 12), o.pos.z + dz * look * (1 + sp / 12));
    if (!t || t.state !== 'ok') danger = Math.max(danger, 1 - (look - 1.5) / 4);
  }
  return danger;
}
function safeCenter() {
  let x = 0, z = 0, n = 0;
  for (const t of tiles) if (t.state === 'ok') { x += t.x; z += t.z; n++; }
  return n ? _e.set(x / n, 0, z / n).clone() : new THREE.Vector3();
}
function aiControl(o, dt) {
  const D = DIFFS[diffIdx], ai = o.ai;
  ai.think -= dt;
  const center = safeCenter();
  if (ai.think <= 0) {
    ai.think = D.react * rand(0.7, 1.3);
    // choose target: nearest alive rival, slight preference for the player, avoid ones far away
    let best = null, bs = Infinity;
    for (const t of orbs) {
      if (t === o || !t.alive || t.falling) continue;
      let sc = t.pos.distanceTo(o.pos) - (t.isPlayer ? 3 : 0) - (t.pos.distanceTo(center) * 0.4);
      if (sc < bs) { bs = sc; best = t; }
    }
    ai.target = best;
    // powerup nearby?
    ai.power = null;
    for (const p of powerups) if (p.mesh.position.distanceTo(o.pos) < (ai.target ? ai.target.pos.distanceTo(o.pos) * 0.8 : 99)) ai.power = p;
    ai.wantDash = false;
    if (ai.target && !ai.power) {
      const t = ai.target;
      const dx = t.pos.x - o.pos.x, dz = t.pos.z - o.pos.z, d = Math.hypot(dx, dz);
      // line up from the centre side so the hit pushes them outward
      const ox = t.pos.x - center.x, oz = t.pos.z - center.z, od = Math.hypot(ox, oz) || 1;
      const align = (dx * ox + dz * oz) / ((d || 1) * od);
      if (d < 8.5 && align > 0.55 - D.aim * 0.4 && o.dashCd <= 0 && Math.random() < D.dash) ai.wantDash = true;
      ai.mode = 'hunt';
    }
  }
  const danger = edgeDanger(o);
  const mv = new THREE.Vector3();
  if (ai.power) {
    mv.copy(ai.power.mesh.position).sub(o.pos);
  } else if (ai.target) {
    const t = ai.target;
    const ox = t.pos.x - center.x, oz = t.pos.z - center.z, od = Math.hypot(ox, oz) || 1;
    // approach point: slightly on the centre side of the target
    const ax = t.pos.x - (ox / od) * 2.4 * D.aim + t.vel.x * 0.25, az = t.pos.z - (oz / od) * 2.4 * D.aim + t.vel.z * 0.25;
    mv.set(ax - o.pos.x, 0, az - o.pos.z);
    // dodge incoming dash
    if (t.dashT > 0 && t.pos.distanceTo(o.pos) < 7 && Math.random() < D.aim) mv.set(-(t.vel.z), 0, t.vel.x);
  } else mv.copy(center).sub(o.pos);
  if (mv.lengthSq() > 0.01) mv.normalize();
  // pull back from edges
  if (danger > 0) {
    _d.copy(center).sub(o.pos).normalize();
    mv.lerp(_d, clamp(danger * (0.6 + D.aim * 0.4), 0, 1)).normalize();
  }
  const dc = o.pos.distanceTo(center);
  if (dc > arenaRadius() * 0.82) mv.lerp(_d.copy(center).sub(o.pos).normalize(), 0.6).normalize();
  mv.multiplyScalar(D.acc);
  let dash = ai.wantDash && danger < 0.5;
  if (dash) ai.wantDash = false;
  return { move: mv, dash };
}
function arenaRadius() { return SIZE * Math.sqrt(3) * (arenaRing + 0.5); }

/* ---------------- physics ---------------- */
function stepOrb(o, dt, ctl) {
  if (!o.alive) return;
  o.dashCd -= dt; o.dashT -= dt;
  if (o.powerT > 0) { o.powerT -= dt; if (o.powerT <= 0) o.power = null; }
  const mega = o.power === 'mega', turbo = o.power === 'turbo';
  o.mass = mega ? 2.6 : 1;
  o.scale = damp(o.scale, mega ? 1.6 : 1, 6, dt);
  const r = ORB_R * o.scale;
  if (!o.falling) {
    const acc = (turbo ? 44 : 34) * (mega ? 0.85 : 1);
    if (ctl && ctl.move.lengthSq() > 0.001) {
      o.vel.x += ctl.move.x * acc * dt;
      o.vel.z += ctl.move.z * acc * dt;
      o.face.lerp(_d.copy(ctl.move).normalize(), 0.2).normalize();
    }
    if (ctl && ctl.dash && o.dashCd <= 0) {
      const dir = ctl.move.lengthSq() > 0.01 ? _d.copy(ctl.move).normalize() : _d.copy(o.vel).lengthSq() > 1 ? _d.copy(o.vel).normalize() : _d.copy(o.face);
      o.vel.addScaledVector(dir, 24);
      o.dashT = 0.3;
      o.dashCd = turbo ? 0.6 : 1.3;
      if ((o.isPlayer && state !== 'menu') || nearPlayer(o)) Sound.tone(o.isPlayer ? 220 : 180, 0.25, 'sawtooth', o.isPlayer ? 0.1 : 0.05, 500);
    }
    const sp = Math.hypot(o.vel.x, o.vel.z), max = o.dashT > 0 ? 40 : turbo ? 18 : 14;
    if (sp > max) { o.vel.x *= max / sp; o.vel.z *= max / sp; }
    const fr = Math.exp(-(o.dashT > 0 ? 0.6 : 1.6) * dt);
    o.vel.x *= fr; o.vel.z *= fr;
  }
  o.pos.x += o.vel.x * dt;
  o.pos.z += o.vel.z * dt;
  // support
  const t = tileAt(o.pos.x, o.pos.z);
  const supported = t && (t.state === 'ok' || (t.state === 'warn'));
  if (!o.falling && !supported) {
    o.falling = true;
    o.vy = 0;
    if (t && t.state === 'fall') o.vy = t.vy;
  }
  if (o.falling) {
    o.vy -= 32 * dt;
    o.y += o.vy * dt;
    if (o.y < -14) eliminate(o);
  } else o.y = t ? t.y : 0;
  if (o.lastHitT > 0) { o.lastHitT -= dt; if (o.lastHitT <= 0) o.lastHit = null; }
  o.r = r;
}
function eliminate(o) {
  o.alive = false;
  o.falls++;
  o.group.visible = false;
  o.shadow.visible = false;
  _p.set(o.pos.x, Math.max(o.y, -10), o.pos.z);
  parts.burst(_p, o.color, 80, 20, 1.2);
  if (o.isPlayer || state === 'round') Sound.boom();
  if (state === 'menu') return;
  if (o.lastHit && o.lastHit !== o) {
    o.lastHit.kos++;
    feed(`${tagOf(o.lastHit)} 💥 ${tagOf(o)}`);
  } else feed(`${tagOf(o)} fell off`);
  if (o.isPlayer) { banner('KNOCKED OUT', true); shakeAmt = 0.6; }
  renderChips();
}
function collideOrbs() {
  for (let i = 0; i < orbs.length; i++) for (let j = i + 1; j < orbs.length; j++) {
    const a = orbs[i], b = orbs[j];
    if (!a.alive || !b.alive || Math.abs(a.y - b.y) > 2) continue;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), rr = (a.r || ORB_R) + (b.r || ORB_R);
    if (d >= rr || d < 1e-4) continue;
    const nx = dx / d, nz = dz / d;
    const ia = 1 / a.mass, ib = 1 / b.mass;
    const pen = rr - d;
    a.pos.x -= nx * pen * (ia / (ia + ib)); a.pos.z -= nz * pen * (ia / (ia + ib));
    b.pos.x += nx * pen * (ib / (ia + ib)); b.pos.z += nz * pen * (ib / (ia + ib));
    const rel = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
    if (rel >= 0) continue;
    // dashing orbs hit harder (more restitution) - that's the core of the fight
    const e = 0.9 + (a.dashT > 0 || b.dashT > 0 ? 0.55 : 0);
    const jimp = (-(1 + e) * rel) / (ia + ib);
    a.vel.x -= jimp * ia * nx; a.vel.z -= jimp * ia * nz;
    b.vel.x += jimp * ib * nx; b.vel.z += jimp * ib * nz;
    a.lastHit = b; a.lastHitT = 3;
    b.lastHit = a; b.lastHitT = 3;
    const power = Math.abs(rel);
    _p.set(a.pos.x + nx * (a.r || ORB_R), Math.max(a.y, b.y) + 1, a.pos.z + nz * (a.r || ORB_R));
    parts.burst(_p, a.dashT > 0 ? a.color : b.dashT > 0 ? b.color : 0xffffff, Math.min(60, 6 + power * 2), 6 + power * 0.6, 0.5);
    if (power > 6) shockwave(_p, 0xffffff);
    if ((a.isPlayer || b.isPlayer) && power > 3 && state !== 'menu') { Sound.hit(Math.min(1, power / 30)); shakeAmt = Math.max(shakeAmt, Math.min(0.9, power / 40)); }
    else if (power > 8 && (nearPlayer(a) || nearPlayer(b))) Sound.hit(Math.min(0.5, power / 50));
  }
}

/* ---------------- loop ---------------- */
let time = 0;
function update(dt) {
  time += dt;
  if (state === 'count') {
    countdown -= dt;
    const n = Math.ceil(countdown);
    if (n < lastBeep && n >= 1 && n <= 2) { lastBeep = n; Sound.beep(false); }
    if (countdown <= 0) { state = 'round'; banner('CLASH!'); Sound.beep(true); }
  }
  const live = state === 'round' || state === 'roundEnd' || state === 'menu';
  if (state === 'round') {
    roundT += dt;
    nextCrumble -= dt;
    if (nextCrumble <= 0 && arenaRing > 1) {
      crumbleRing(arenaRing);
      arenaRing--;
      nextCrumble = 6.5;
      if (roundT > 14) crumbleRandom(Math.min(4, Math.floor(roundT / 15)));
    }
    if (roundT > 70 && nextCrumble > 3) { crumbleRandom(6); nextCrumble = 3; }
    if (roundT > 95) for (const t of tiles) if (t.state === 'ok') { t.state = 'warn'; t.warnT = 1.5; }
    nextPower -= dt;
    if (nextPower <= 0 && powerups.length < 2) { spawnPower(); nextPower = rand(5, 8); }
  }
  if (state === 'menu') {
    // attract mode: AI vs AI, reset when one remains
    if (orbs.filter((o) => o.alive).length <= 1) { resetTiles(); spawnOrbs(); }
  }
  // sub-steps for stable collisions
  const steps = 3, h = dt / steps;
  const ctls = orbs.map((o) => (!live || !o.alive ? null : o.isPlayer && state !== 'menu' && !auto ? playerControl() : aiControl(o, dt)));
  for (let s = 0; s < steps; s++) {
    orbs.forEach((o, i) => stepOrb(o, h, s === 0 ? ctls[i] : ctls[i] && { move: ctls[i].move, dash: false }));
    collideOrbs();
  }
  updateTiles(dt);
  // powerup pickup
  for (let i = powerups.length - 1; i >= 0; i--) {
    const p = powerups[i];
    p.t += dt;
    p.mesh.rotation.y += dt * 2;
    p.mesh.position.y = 1.4 + Math.sin(p.t * 3) * 0.3 + (p.tile.y || 0);
    if (p.tile.state !== 'ok' && p.tile.state !== 'warn') { scene.remove(p.mesh); powerups.splice(i, 1); continue; }
    for (const o of orbs) {
      if (o.alive && !o.falling && o.pos.distanceTo(_p.set(p.mesh.position.x, 0, p.mesh.position.z)) < (o.r || ORB_R) + 0.9) {
        applyPower(o, p.kind);
        if (state === 'round') feed(`${tagOf(o)} got ${POWERS[p.kind].label}`);
        _p.copy(p.mesh.position);
        parts.burst(_p, POWERS[p.kind].color, 40, 10, 0.6);
        scene.remove(p.mesh);
        powerups.splice(i, 1);
        break;
      }
    }
  }
  if (state === 'round') {
    const alive = orbs.filter((o) => o.alive);
    if (alive.length <= 1) endRound();
  } else if (state === 'roundEnd') {
    roundEndT -= dt;
    if (roundEndT <= 0) {
      if (orbs.some((o) => o.wins >= WIN_ROUNDS)) finishMatch();
      else nextRound();
    }
  }
  for (const w of waves) { w.t += dt; const s = 1 + w.t * 26; w.m.scale.set(s, s, s); w.m.material.opacity = Math.max(0, 1 - w.t * 2.2); }
  for (let i = waves.length - 1; i >= 0; i--) if (waves[i].t > 0.5) { scene.remove(waves[i].m); waves.splice(i, 1); }
}

const _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3(), _qq = new THREE.Quaternion();
function syncVisuals(dt) {
  for (const o of orbs) {
    if (!o.alive) continue;
    o.group.position.set(o.pos.x, o.y + ORB_R * o.scale, o.pos.z);
    o.group.scale.setScalar(o.scale);
    const sp = Math.hypot(o.vel.x, o.vel.z);
    if (sp > 0.01) {
      _ax.set(o.vel.z, 0, -o.vel.x).normalize();
      _qq.setFromAxisAngle(_ax, (sp * dt) / (ORB_R * o.scale));
      o.ball.quaternion.premultiply(_qq);
    }
    o.shadow.position.set(o.pos.x, (o.falling ? -999 : o.y) + 0.02, o.pos.z);
    o.shadow.scale.setScalar(o.scale);
    o.aura.material.opacity = o.power === 'mega' ? 0.25 + Math.sin(time * 8) * 0.08 : o.power === 'turbo' ? 0.15 : 0;
    o.aura.material.color.copy(bright(o.power === 'turbo' ? 0x46ff9a : 0xb45bff, 1.5));
    o.light.intensity = o.dashT > 0 ? 80 : 30;
    if (o.dashT > 0 || o.power === 'turbo') {
      _p.copy(o.group.position);
      parts.emit(_p, _e.set(-o.vel.x * 0.1, 0.5, -o.vel.z * 0.1), o.color, 0.4, 1.2);
    }
  }
}

const camPos = new THREE.Vector3(0, 40, 34), camLook = new THREE.Vector3();
function updateCamera(dt) {
  // frame the living orbs, leaning towards the player
  const live = orbs.filter((o) => o.alive);
  const c = new THREE.Vector3();
  let spread = 10;
  if (state === 'menu') { c.set(0, 0, 0); spread = 22; }
  else {
    live.forEach((o) => c.add(o.pos));
    if (live.length) c.divideScalar(live.length);
    if (player.alive) c.lerp(player.pos, 0.4);
    c.multiplyScalar(0.6); // keep the arena itself in view
    live.forEach((o) => { spread = Math.max(spread, o.pos.distanceTo(c)); });
    spread = Math.max(spread, arenaRadius() * 0.55);
  }
  const t = state === 'menu' ? time * 0.08 : 0;
  const dist = clamp(spread * 1.3 + 12, 24, 52) * (innerWidth < innerHeight ? 1.45 : 1);
  _p.set(c.x + Math.sin(t) * dist * 0.75, dist * 0.95, c.z + Math.cos(t) * dist * 0.75);
  camPos.lerp(_p, 1 - Math.exp(-2.5 * dt));
  camLook.lerp(c, 1 - Math.exp(-3.5 * dt));
  camera.position.copy(camPos);
  if (shakeAmt > 0) { camera.position.x += rand(-1, 1) * shakeAmt; camera.position.y += rand(-1, 1) * shakeAmt; shakeAmt = Math.max(0, shakeAmt - dt * 2); }
  camera.lookAt(camLook);
}

let hudT = 0;
function updateHud(dt) {
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.1;
  const p = player.dashCd <= 0 ? 100 : 100 - (player.dashCd / (player.power === 'turbo' ? 0.6 : 1.3)) * 100;
  $('dash').style.setProperty('--p', clamp(p, 0, 100));
  $('pw').textContent = player.power ? `${POWERS[player.power].label} ${Math.ceil(player.powerT)}s` : '';
  $('pw').style.color = player.power ? '#' + POWERS[player.power].color.toString(16) : '';
  $('tDash').style.opacity = player.dashCd <= 0 ? 1 : 0.5;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state === 'round' && !player.alive) dt *= 1.8; // fast-forward while spectating
  if (!paused) {
    update(dt);
    syncVisuals(dt);
    parts.update(dt);
    if (state !== 'menu' && state !== 'done') updateHud(dt);
  }
  drawTiles(time);
  for (const r of rocks) { r.rotation.x += r.userData.spin.x * dt; r.rotation.y += r.userData.spin.y * dt; r.position.y += Math.sin(time * 0.5 + r.userData.bob) * dt * 0.6; }
  abyss.rotation.z += dt * 0.05;
  for (const g of gems) g.rotation.y += dt * 1.2;
  updateCamera(dt);
  gfx.render(dt);
}
showMenu();
requestAnimationFrame(frame);

window.__oc = {
  get state() { return state; }, orbs, tiles, startMatch, showMenu,
  sim(sec, step = 1 / 60) { for (let t = 0; t < sec; t += step) { update(step); syncVisuals(step); parts.update(step); updateCamera(step); } drawTiles(time); },
  setDiff(d) { diffIdx = d; },
  autopilot(on) { auto = on; },
};
