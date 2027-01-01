// Vortex Pilot (was Tube Rush): race three AI ships through a twisting neon hyper-tube.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  $, clamp, damp, rand, ordinal, fmtTime, setupRenderer, Sound, down, bindTouch,
  Particles, store, banner, wireChrome, fitRows, keys, Portal, onPortal, coach, wireSettings, dailyGoal, popText, autoNext,
} from '../shared.js';

const R_WALL = 7, R_SHIP = 5.7, R_IN = 3.3;
const COURSES = [
  { name: 'Neon Pipe', note: 'warm-up · 2.6 km', len: 2600, hue: 0.52, seed: 11, density: 0.8, spin: 0.15, glass: [[480, 820], [1500, 1850]], amp: 1 },
  { name: 'Crimson Core', note: 'spinners · 3.2 km', len: 3200, hue: 0.94, seed: 23, density: 1, spin: 0.35, glass: [[900, 1300], [2250, 2650]], amp: 1.25 },
  { name: 'Hyperspace', note: 'the big one · 4 km', len: 4000, hue: 0.75, seed: 37, density: 1.2, spin: 0.4, glass: [[380, 900], [1750, 2400], [3150, 3650]], amp: 1.45 },
  { name: 'Solar Flare', note: 'hot laps · 3.4 km', len: 3400, hue: 0.01, seed: 53, density: 1.1, spin: 0.3, glass: [[600, 1050], [2050, 2550]], amp: 1.3, need: 3, glow: 0.75 },
  { name: 'Venom Run', note: 'tight gaps · 3.8 km', len: 3800, hue: 0.33, seed: 71, density: 1.25, spin: 0.45, glass: [[1200, 1750], [2900, 3300]], amp: 1.5, need: 7, glow: 0.5 },
  { name: 'Event Horizon', note: 'the final · 4.8 km', len: 4800, hue: 0.62, seed: 97, density: 1.3, spin: 0.5, glass: [[500, 1100], [2100, 2700], [3600, 4300]], amp: 1.55, need: 12, glow: 0.85 },
];
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// Line icons instead of emoji, so every system shows the same thing.
const svgI = (d, extra = 'fill="none" stroke="currentColor" stroke-width="2.2"') => `<svg class="ico" viewBox="0 0 24 24" ${extra} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  cal: svgI('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  fire: svgI('<path d="M12 2.5c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-3 2-4.5 2-7.5 2 1 3.2 3 3.2 5.2 1-2 1.2-5 .3-8.7z"/>', 'fill="#ff7a2f"'),
  ok: svgI('<path d="M5 12.5l4.5 4.5L19 7"/>', 'fill="none" stroke="#5cff9d" stroke-width="3"'),
  lock: svgI('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  open: svgI('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'),
};
const deEmoji = (t) => t.replace(/📅 ?/g, ICO.cal + ' ').replace(/🔥 ?/g, ICO.fire + ' ').replace(/✅ ?/g, ICO.ok + ' ').replace(/🔓 ?/g, ICO.open + ' ').replace(/🎨 ?/g, '');
const DIFFS = [
  { name: 'Rookie', note: 'cruise', skill: [0.88, 0.91, 0.93], acc: 0.72 },
  { name: 'Pro', note: 'fast', skill: [0.93, 0.96, 0.99], acc: 0.86 },
  { name: 'Elite', note: 'lightspeed', skill: [0.97, 1.0, 1.03], acc: 0.95 },
];
const RIVALS = [
  { name: 'Nova', color: 0xff3fd2 },
  { name: 'Comet', color: 0xffb02e },
  { name: 'Pulsar', color: 0x9b6bff },
];
/* ---------------- campaign: 6 cups x 4 races, each a variation of one course ---------------- */
const VARIANTS = [
  { name: 'Grand Prix', note: 'the classic line' },
  { name: 'Mirror', note: 'the course flipped', mirror: true },
  { name: 'Night Run', note: 'closed tunnel, lights low', night: true },
  { name: 'Gauntlet', note: 'extra walls', dens: 1.12, spin: 0.08 },
];
const lerp = (a, b, t) => a + (b - a) * t;
const CAMPAIGN = [];
COURSES.forEach((c, ci) => VARIANTS.forEach((v, vi) => {
  const i = ci * 4 + vi, t = i / 23, len = Math.round((3400 + 2600 * t) / 100) * 100, k = len / c.len;
  CAMPAIGN.push({
    i, cup: ci, variant: vi, t, name: `${c.name} · ${v.name}`,
    def: { ...c, len, seed: c.seed + vi * 1013, mirror: !!v.mirror, night: !!v.night, glass: v.night ? [] : c.glass.map(([a, b]) => [a * k, b * k]), // night: closed tunnel, no windows
      density: c.density * (0.85 + 0.15 * t) * (v.dens || 1), spin: c.spin + (v.spin || 0) },
    ai: { skill: DIFFS[0].skill.map((s, j) => lerp(s, DIFFS[2].skill[j] - 0.02, t)), acc: lerp(0.72, 0.95, t), name: t < 0.34 ? 'Rookie' : t < 0.67 ? 'Pro' : 'Elite' },
  });
}));
const MAX_STARS = CAMPAIGN.length * 3;
// Best result per campaign race: { [i]: { place, stars, time, hits } }. Stars: podium, win, and a podium with at most one crash.
const campBest = () => store.get('tr-camp', {}) || {};
const starsFor = (place, hits) => (place <= 3 ? 1 : 0) + (place === 1 ? 1 : 0) + (place <= 3 && hits <= 1 ? 1 : 0);
const campStars = () => Object.values(campBest()).reduce((n, b) => n + (b.stars || 0), 0);
const raceOpen = (i) => i === 0 || (campBest()[i - 1]?.place || 9) <= 3 || (i % 4 === 0 && LEGACY.courses.includes(i / 4)); // race N+1 opens with a podium in race N
const nextCampRace = () => { const b = campBest(); for (let i = 0; i < CAMPAIGN.length; i++) if (!b[i] || b[i].place > 3) return raceOpen(i) ? i : Math.max(0, i - 1); return CAMPAIGN.length - 1; };
let opened = store.get('tr-open', []) || [];
const daily = dailyGoal('tr', [ // any race counts, so every goal is open from day one
  { text: 'Win any race', test: (q) => q.place === 1 },
  { text: 'Finish a race with 3 crashes or fewer', test: (q) => q.hits <= 3 },
  { text: 'Grab 4 boost rings in one race', test: (q) => q.rings >= 4 },
  { text: 'Finish in the top 2', test: (q) => q.place <= 2 },
  { text: 'Slipstream for 3 seconds in one race', test: (q) => q.draft >= 3 },
  { text: 'Reach the podium with 1 crash or fewer', test: (q) => q.place <= 3 && q.hits <= 1 },
]);
const allStars = () => campStars() + daily.bonus;
// Players from before the campaign keep what they had: every course they could race (all of them on the website,
// where nothing was locked; on portals the ones their stars or an ad had opened) opens its cup, and their ship stays.
const LEGACY = (() => {
  const saved = store.get('tr-legacy', null);
  if (saved) return saved;
  const best = store.get('tr-best', null), oc = store.get('tr-openc', []) || [], skin = store.get('tr-skin', null);
  let L = { courses: [], skins: [] };
  if (!store.get('tr-camp', null) && (best || oc.length || skin != null)) {
    const old = Object.values(best || {}).reduce((n, b) => n + Math.max(0, 4 - (b.place || 9)), 0) + daily.bonus;
    const raced = Object.keys(best || {}).map((k) => +k.split('-')[0]);
    L = { courses: COURSES.map((c, i) => i).filter((i) => !onPortal || (COURSES[i].need || 0) <= old || oc.includes(i) || raced.includes(i)), skins: skin != null ? [+skin] : [] };
  }
  store.set('tr-legacy', L);
  return L;
})();
// name, colour, stars needed (campaign stars + daily-goal bonus stars)
const SKINS = [['Ice', 0x2ef2ff, 0], ['Lime', 0x5cff3d, 0], ['Mint', 0x3dffb0, 0], ['Sky', 0x3d8bff, 3], ['Gold', 0xffe13d, 6], ['Red', 0xff2b4a, 10],
  ['Coral', 0xff7a5c, 15], ['Snow', 0xf2f6ff, 20], ['Toxic', 0xb4ff1a, 28], ['Ocean', 0x1a4dff, 36], ['Ruby', 0xc0103a, 46], ['Royal', 0xc77dff, 58]];
const skinLock = (i) => (SKINS[i][2] > allStars() && !opened.includes(i) && !LEGACY.skins.includes(i) ? SKINS[i][2] : 0);
// Quick race: a course is open once its cup has been reached in the campaign
const courseLock = (i) => !raceOpen(i * 4);
let skinIdx = clamp(store.get('tr-skin', 0), 0, SKINS.length - 1);
if (skinLock(skinIdx)) skinIdx = 0;
const playerLook = () => ({ name: 'You', color: SKINS[skinIdx][1] });

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TAU = Math.PI * 2;
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const bright = (c, k) => new THREE.Color(c).multiplyScalar(k);

/* ---------------- sound ---------------- */
// Vortex Pilot sound: recorded CC0 samples (see CREDITS.txt) played through the shared arena mixer, so the
// shared mute button, volume sliders and the portal's own mute/ad-pause all keep working.
// Falls back to the shared synth voices if a file has not loaded (offline, old browser).

const NAMES = ['engine', 'wind', 'boost', 'ring', 'crash', 'bump', 'click', 'tick', 'go', 'win', 'lose', 'music'];
const raw = {}, buf = {};
// Fetch the bytes straight away; decoding needs the AudioContext, which only exists after the first tap or key.
const fetched = Promise.all(NAMES.map((n) => fetch(new URL(`assets/sfx/${n}.mp3`, document.baseURI))
  .then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => { raw[n] = a; }).catch(() => {})));
let decoding = null, decoded = false;
function decode() {
  const ctx = Sound.ctx;
  if (!ctx) return null;
  return (decoding ||= fetched.then(() => Promise.all(NAMES.map((n) => raw[n] && new Promise((res) => {
    ctx.decodeAudioData(raw[n].slice(0)).then((b) => { buf[n] = b; raw[n] = null; }, () => { raw[n] = null; }).then(res); // a broken file just falls back to the synth
  })))).then(() => { decoded = true; }));
}

function voice(name, vol = 1, rate = 1, dest, loop = false, at = 0) {
  const ctx = Sound.ctx;
  if (!ctx || !buf[name]) return null;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = vol;
  if (loop) { s.loop = true; s.loopStart = 0.03; s.loopEnd = s.buffer.duration - 0.03; }
  s.connect(g).connect(dest || Sound.bus);
  s.start(0, loop ? Math.max(0.03, at) : 0);
  return { s, g, t0: ctx.currentTime - at };
}
// Seamless loop; MP3 files carry a few ms of encoder padding at each end, so skip it.
const loopVoice = (name, vol, dest, at = 0) => voice(name, vol, 1, dest, true, at);
const stop = (v, t = 0.08) => { if (!v) return; try { v.g.gain.setTargetAtTime(0, Sound.ctx.currentTime, t / 3); v.s.stop(Sound.ctx.currentTime + t); } catch (_) { /* already stopped */ } };

let engine = null, music = null, musicGain = null, wantMusic = false, musicAt = 0;
const Sfx = {
  ready() { Sound.ensure(); return decode(); },
  get loaded() { return !!buf.engine; },
  get state() { return Sound.ctx ? Sound.ctx.state : 'none'; },
  get playing() { return { engine: !!engine, music: !!music }; },
  click() { voice('click', 0.55) || Sound.pick(); },
  tick() { voice('tick', 0.7, 1.5) || Sound.beep(false); },
  go() { if (!voice('go', 0.8)) Sound.beep(true); voice('tick', 0.55, 3); },
  ring() { if (!voice('ring', 0.5)) return Sound.boost(); voice('boost', 0.75, 1.1); },
  crash() { voice('crash', 0.95, 0.9 + Math.random() * 0.2) || (Sound.hit(1), Sound.boom()); },
  star(k) { voice('ring', 0.55, 1 + k * 0.19) || Sound.pick(); },
  pass() { voice('tick', 0.35, 4.5); },
  bump() { voice('bump', 0.35, 0.9 + Math.random() * 0.3) || Sound.hit(0.3); },
  win() { voice('win', 0.85) || Sound.win(); },
  lose() { voice('lose', 0.8) || Sound.lose(); },
  engineOn() {
    if (engine) return;
    const hum = loopVoice('engine', 0), wind = loopVoice('wind', 0);
    if (!hum) { Sound.engineOn('ship'); engine = { synth: true }; return; }
    engine = { hum, wind };
  },
  setEngine(x, boost) {
    if (!engine) return;
    if (engine.synth) return Sound.setEngine(x, boost);
    const t = Sound.ctx.currentTime;
    engine.hum.s.playbackRate.setTargetAtTime(0.75 + x * 0.55 + boost * 0.18, t, 0.12);
    engine.hum.g.gain.setTargetAtTime(0.16 + x * 0.1 + boost * 0.05, t, 0.1);
    engine.wind.s.playbackRate.setTargetAtTime(0.85 + x * 0.35 + boost * 0.25, t, 0.15);
    engine.wind.g.gain.setTargetAtTime(0.04 + x * 0.1 + boost * 0.16, t, 0.12);
  },
  engineOff() {
    if (!engine) return;
    if (engine.synth) Sound.engineOff(); else { stop(engine.hum, 0.25); stop(engine.wind, 0.25); }
    engine = null;
  },
  musicOn() {
    wantMusic = true;
    if (music || !Sound.ctx) return;
    if (!buf.music) {
      if (!decoded) { decode()?.then(() => { if (wantMusic && !music) Sfx.musicOn(); }); return; } // still loading: try once more when done
      Sound.startMusic(); music = { synth: true }; return; // the file is missing or broken: the shared synth loop instead
    }
    if (!musicGain) { musicGain = Sound.ctx.createGain(); musicGain.gain.value = 3.6; musicGain.connect(Sound.musicBus); } // music bus is tuned for the quiet synth loop
    music = loopVoice('music', 1, musicGain, musicAt);
    if (music) { music.g.gain.setValueAtTime(0, Sound.ctx.currentTime); music.g.gain.setTargetAtTime(1, Sound.ctx.currentTime, 0.4); }
  },
  musicOff(fade = 0.6) {
    wantMusic = false;
    if (music?.synth) { Sound.stopMusic(); music = null; return; }
    if (music) { const d = music.s.loopEnd - music.s.loopStart; musicAt = 0.03 + ((Sound.ctx.currentTime - music.t0 - 0.03) % d + d) % d; } // carry on from here next time
    stop(music, fade); music = null;
  },
  // Pause menu, tab hidden, window blurred: everything stops and the AudioContext is suspended.
  suspend() { Sound.ctx?.suspend?.().catch(() => {}); },
  resume() { const c = Sound.ctx; if (c && c.state !== 'running') c.resume().catch(() => {}); },
};

/* ---------------- scene ---------------- */
// Art direction: deep-space navy everywhere, one neon accent per course on the tube, cyan = speed (boost rings,
// your ship's glow), hot orange = danger (every wall you can hit), gold = finish. Bloom only catches true emitters.
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 1400);
const gfx = setupRenderer($('c'), scene, camera, { bloomStrength: 0.6, bloomRadius: 0.45, bloomThreshold: 0.8, exposure: 1.0 });
scene.environmentIntensity = 0.25;
scene.fog = new THREE.Fog(0x050818, 28, 250);
const parts = new Particles(scene, 1500, 0.3);
const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x140a28, 0.55);
scene.add(hemi);
scene.add(camera);
const keyLight = new THREE.DirectionalLight(0xffffff, 1.5); // rides with the camera and shines down the tube: lights the ships' backs, barely grazes the walls
keyLight.position.set(0.15, 0.35, 1);
keyLight.target.position.set(0, 0, -10);
camera.add(keyLight, keyLight.target);
const PAL = { danger: 0xff5a1f, spin: 0xff2f8e, boost: 0x2ef2ff, gold: 0xffc93c };

const TEXC = {}; // textures shared by every course build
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
function glowTex() { // soft round glow for additive sprites
  return canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.75)'); gr.addColorStop(0.45, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}
const GLOW = glowTex();
const glowSprite = (color, size, opacity = 1) => {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sp.scale.setScalar(size);
  return sp;
};
// Hull plating for the tube: dark panels with bevelled seams (colour) and the seam lights (emissive).
const PANEL = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5d6478'; g.fillRect(0, 0, w, h);
  const plate = (x, y, pw, ph, tone) => {
    g.fillStyle = tone; g.fillRect(x + 3, y + 3, pw - 6, ph - 6);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 3, y + 3, pw - 6, 2); g.fillRect(x + 3, y + 3, 2, ph - 6);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x + 3, y + ph - 5, pw - 6, 2); g.fillRect(x + pw - 5, y + 3, 2, ph - 6);
  };
  g.fillStyle = '#1c2030'; g.fillRect(0, 0, w, h);
  plate(0, 0, 128, 96, '#4b5266'); plate(128, 0, 128, 96, '#444b5e'); plate(0, 96, 256, 64, '#3c4255'); plate(0, 160, 96, 96, '#474e62'); plate(96, 160, 160, 96, '#41485b');
  g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 6; i++) g.fillRect(140 + i * 18, 118, 10, 20); // vents
  g.fillStyle = 'rgba(255,255,255,.25)'; for (const [x, y] of [[10, 10], [116, 10], [10, 84], [116, 84], [140, 10], [244, 10], [108, 172], [244, 172]]) g.fillRect(x, y, 3, 3);
}, true);
const SEAMS = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.fillRect(0, 95, w, 3); // one bright seam per panel row
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 159, w, 2);
  for (let y = 8; y < 90; y += 14) g.fillRect(126, y, 4, 7); // dashed guide light up the middle
}, true);
SEAMS.colorSpace = THREE.NoColorSpace;
// Hazard plating for walls: dark steel with diagonal warning stripes that glow.
const STRIPES = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#16181f'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff';
  for (let k = -2; k < 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64 + 32, 0); g.lineTo(k * 64 + 32 + h, h); g.lineTo(k * 64 + h, h); g.closePath(); g.fill(); }
}, true);
STRIPES.repeat.set(0.45, 0.45);

// Outer space, seen through the glass sections; follows the camera so it feels infinitely far.
const space = new THREE.Group();
scene.add(space);
{
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 1024); bg.addColorStop(0, '#03040d'); bg.addColorStop(0.5, '#070a1f'); bg.addColorStop(1, '#03040d');
  g.fillStyle = bg; g.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 14; i++) { // nebula: cyan / violet / magenta only
    const x = Math.random() * 2048, y = 250 + Math.random() * 520, r = 180 + Math.random() * 380;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const hue = [190, 265, 300, 220][i % 4];
    gr.addColorStop(0, `hsla(${hue},85%,50%,.22)`); gr.addColorStop(1, 'hsla(0,0%,0%,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 2048, 1024);
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${200 + Math.random() * 55},${210 + Math.random() * 45},255,${Math.random() * 0.85})`; const s = Math.random() < 0.04 ? 2 : 1; g.fillRect(Math.random() * 2048, Math.random() * 1024, s, s); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  space.add(new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })));
  const planetTex = canvasTex(512, 256, (g2, w, h) => {
    const gr = g2.createLinearGradient(0, 0, 0, h);
    ['#1b2a6b', '#3a57c9', '#7c4dff', '#2b8fd6', '#5a3cc0', '#1d3e8f', '#2a1f6b'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
    g2.fillStyle = gr; g2.fillRect(0, 0, w, h);
    for (let i = 0; i < 50; i++) { g2.fillStyle = `rgba(255,255,255,${Math.random() * 0.1})`; g2.fillRect(0, Math.random() * h, w, Math.random() * 5); }
  });
  // lit from one side with shading baked into vertex colours: a real light here would also light the tube walls
  const pGeo = new THREE.SphereGeometry(170, 48, 32), sunDir = new THREE.Vector3(-1, 0.5, 0.3).normalize(), pn = pGeo.attributes.normal, pc = [];
  for (let i = 0; i < pn.count; i++) { const k = 0.12 + 0.95 * Math.max(0, pn.getX(i) * sunDir.x + pn.getY(i) * sunDir.y + pn.getZ(i) * sunDir.z); pc.push(k, k, k * 1.05); }
  pGeo.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
  const planet = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ map: planetTex, vertexColors: true, fog: false }));
  planet.position.set(420, 160, -700);
  space.add(planet);
  const ring = new THREE.Mesh(new THREE.RingGeometry(220, 330, 96), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, fog: false }));
  ring.position.copy(planet.position);
  ring.rotation.set(1.2, 0.3, 0.2);
  space.add(ring);
}

/* ---------------- ship models (Kenney Space Kit, CC0; see CREDITS.txt) ---------------- */
// Loaded before the first frame; if anything fails the game uses the built-in code ship instead.
const MODELS = {};
const modelsReady = Promise.race([
  Promise.all(['speederA', 'speederB', 'speederC', 'speederD'].map((n) => new GLTFLoader().loadAsync(new URL(`assets/models/craft_${n}.glb`, document.baseURI).href)
    .then((g) => { MODELS[n] = g.scene; }).catch(() => {}))),
  new Promise((r) => setTimeout(r, 8000)),
]);

/* ---------------- course ---------------- */
let C = null; // current course
let world = null;
function pathAt(s, out = new THREE.Vector3()) {
  const a = C.def.amp;
  return out.set(
    (C.def.mirror ? -a : a) * (22 * Math.sin(s * 0.0062) + 8 * Math.sin(s * 0.017 + 1)),
    a * (14 * Math.sin(s * 0.0081 + 2) + 5 * Math.cos(s * 0.021)),
    -s,
  );
}
const radial = (a, out = new THREE.Vector3()) => out.set(Math.cos(a), Math.sin(a), 0);
const inGlass = (s) => C.def.glass.some(([a, b]) => s > a && s < b);

function buildCourse(def) {
  if (world) { scene.remove(world); world.traverse((o) => { o.geometry?.dispose?.(); if (o.material?.userData?.own) o.material.dispose(); }); }
  world = new THREE.Group();
  scene.add(world);
  C = { def, len: def.len, obs: [], boosts: [] };
  const rnd = mulberry(def.seed);
  const SIDES = 36, STEP = 3;
  const rings = Math.ceil((def.len + 400) / STEP);
  const p = new THREE.Vector3();
  const glow = def.glow || 1;
  const accent = new THREE.Color().setHSL(def.hue, 0.95, 0.55);
  C.accent = accent;
  scene.fog.color.setHSL(def.hue, 0.6, def.night ? 0.012 : 0.03);
  scene.fog.near = def.night ? 14 : 28; scene.fog.far = def.night ? 160 : 250;
  hemi.color.setHSL(def.hue, 0.5, 0.78);
  hemi.intensity = def.night ? 0.22 : 0.55;

  // Hull: lit metal plating with glowing seams (solid sections only; the glass sections open onto space)
  const wp = [], wn = [], wuv = [], wc = [], wi = [];
  const col = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const s = i * STEP - 60;
    pathAt(s, p);
    const zone = 0.82 + 0.18 * ((Math.floor(s / 350) % 2) ? 1 : 0.55); // alternating bands give the eye a sense of distance
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * TAU, cx = Math.cos(a), cy = Math.sin(a);
      wp.push(p.x + cx * (R_WALL + 0.1), p.y + cy * (R_WALL + 0.1), p.z);
      wn.push(-cx, -cy, 0);
      wuv.push((j / SIDES) * 12, s / 7);
      col.setRGB(zone, zone, zone);
      wc.push(col.r, col.g, col.b);
    }
    if (i < rings && !inGlass(s + STEP / 2)) for (let j = 0; j < SIDES; j++) {
      const a0 = i * (SIDES + 1) + j, b0 = a0 + SIDES + 1;
      wi.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
  }
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  wGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wn, 3));
  wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
  wGeo.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  wGeo.setIndex(wi);
  const wallMat = new THREE.MeshStandardMaterial({ map: PANEL, color: new THREE.Color().setHSL(def.hue, 0.2, def.night ? 0.3 : 0.42), vertexColors: true, emissiveMap: SEAMS, emissive: accent, emissiveIntensity: (def.night ? 1.7 : 1.2) * glow, metalness: 0.5, roughness: 0.8, side: THREE.DoubleSide });
  wallMat.userData.own = true;
  world.add(new THREE.Mesh(wGeo, wallMat));

  // Glass sections: a neon lattice over open space, plus a faint tint so you still read them as a tube
  const gridTex = TEXC.grid ||= canvasTex(128, 128, (g, w, h) => { // made once: courses rebuild often (the menu's demo race)
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
    g.globalAlpha = 0.25; g.fillRect(0, h / 2, w, 1); g.fillRect(w / 2, 0, 1, h);
  }, true);
  const latticeMat = new THREE.MeshBasicMaterial({ map: gridTex, color: accent.clone().multiplyScalar(0.6 * glow), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const tintMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false });
  latticeMat.userData.own = tintMat.userData.own = true;
  for (const [a, b] of def.glass) {
    const gl = [], guv = [], gli = [];
    let n = 0;
    for (let s = a - STEP; s <= b + STEP; s += STEP) {
      pathAt(s, p);
      for (let j = 0; j <= SIDES; j++) { const an = (j / SIDES) * TAU; gl.push(p.x + Math.cos(an) * (R_WALL + 0.05), p.y + Math.sin(an) * (R_WALL + 0.05), p.z); guv.push((j / SIDES) * 12, s / 12); }
      if (s + STEP <= b + STEP) for (let j = 0; j < SIDES; j++) { const a0 = n * (SIDES + 1) + j, b0 = a0 + SIDES + 1; gli.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
      n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(guv, 2));
    g.setIndex(gli);
    world.add(new THREE.Mesh(g, latticeMat), new THREE.Mesh(g, tintMat));
  }

  // Frame ribs every 45 m
  const hoopCount = Math.floor(def.len / 45) + 4;
  const hoops = new THREE.InstancedMesh(new THREE.TorusGeometry(R_WALL - 0.08, 0.1, 6, 64), new THREE.MeshBasicMaterial({ color: 0xffffff }), hoopCount);
  hoops.material.userData.own = true;
  const m = new THREE.Matrix4();
  const hc = accent.clone().lerp(new THREE.Color(0xffffff), 0.25).multiplyScalar(1.0 * glow);
  for (let k = 0; k < hoopCount; k++) {
    pathAt(k * 45, p);
    m.makeTranslation(p.x, p.y, p.z);
    hoops.setMatrixAt(k, m);
    hoops.setColorAt(k, k % 4 ? hc : hc.clone().multiplyScalar(1.6));
  }
  world.add(hoops);

  // Obstacles: dark steel blocks with glowing hazard stripes facing you (orange = fixed, magenta = spinning)
  const mats = (c) => {
    const cap = new THREE.MeshStandardMaterial({ color: c, map: STRIPES, emissive: c, emissiveMap: STRIPES, emissiveIntensity: 0.75, metalness: 0.35, roughness: 0.45 });
    const side = new THREE.MeshStandardMaterial({ color: 0x2a2e3a, metalness: 0.75, roughness: 0.32, emissive: c, emissiveIntensity: 0.06 });
    const edge = new THREE.LineBasicMaterial({ color: bright(c, 1.7) });
    cap.userData.own = side.userData.own = edge.userData.own = true;
    return { list: [cap, side], edge };
  };
  const fixedMats = mats(PAL.danger), spinMats = mats(PAL.spin);
  const sector = (a0, a1, depth) => {
    const sh = new THREE.Shape();
    sh.moveTo(Math.cos(a0) * R_WALL, Math.sin(a0) * R_WALL);
    sh.absarc(0, 0, R_WALL, a0, a1, false);
    sh.lineTo(Math.cos(a1) * R_IN, Math.sin(a1) * R_IN);
    sh.absarc(0, 0, R_IN, a1, a0, true);
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 10 });
  };
  const ringGeo = new THREE.TorusGeometry(1.1, 0.13, 8, 32), coreGeo = new THREE.CircleGeometry(1, 32);
  const ringMat = new THREE.MeshBasicMaterial({ color: bright(PAL.boost, 2.2) });
  const coreTex = TEXC.core ||= canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, w * 0.1, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,.05)'); gr.addColorStop(0.75, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
  const coreMat = new THREE.MeshBasicMaterial({ map: coreTex, color: PAL.boost, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  ringMat.userData.own = coreMat.userData.own = true;
  // A hidden "safe line" winds through the course; every fixed obstacle leaves it open, and it only
  // moves as far between obstacles as a ship can actually spin in that time - so every course is fair.
  let s = 170, safe = -Math.PI / 2, prevGap = 60, lastSpin = false;
  while (s < def.len - 90) {
    const prog = s / def.len;
    const r = rnd();
    const depth = 1.6;
    const reach = Math.min(Math.PI, 1.25 * prevGap / (62 + 24 * prog)); // well inside how far a ship can spin in that time, even on a boost
    safe += (rnd() * 2 - 1) * reach * 0.85;
    let sectors, spin = 0;
    if (r < def.spin * (0.4 + prog) && !lastSpin) {
      // spinner: two blades rotating together - time your pass
      const w = 0.75 + rnd() * 0.35, a = rnd() * TAU;
      sectors = [[a, a + w], [a + Math.PI, a + Math.PI + w]];
      s += 16; // a longer run-up to every spinner, so there is time to line up with a gap
      spin = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.45 + prog * 0.3);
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
    const ms = spin ? spinMats : fixedMats;
    for (const [a0, a1] of sectors) {
      const geo = sector(a0, a1, depth);
      grp.add(new THREE.Mesh(geo, ms.list));
      grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), ms.edge));
    }
    pathAt(s, p);
    grp.position.set(p.x, p.y, p.z - depth / 2);
    world.add(grp);
    C.obs.push({ s, sectors, spin, depth, grp, rot: 0, safe });
    // maybe a boost ring in the next gap
    const gapLen = (30 + rnd() * 22) / def.density * (1.15 - prog * 0.3) * (spin ? 1.6 : 1); // after a spinner you may be anywhere: leave room to find the next gap
    prevGap = gapLen;
    if (rnd() < 0.5) {
      const bs = s + gapLen * 0.5, ba = rnd() * TAU;
      const b = new THREE.Mesh(ringGeo, ringMat);
      b.add(new THREE.Mesh(coreGeo, coreMat), glowSprite(PAL.boost, 4.2, 0.55));
      pathAt(bs, p).add(radial(ba).multiplyScalar(R_SHIP));
      b.position.copy(p);
      world.add(b);
      C.boosts.push({ s: bs, a: ba, mesh: b });
    }
    s += gapLen;
  }

  // Finish gate
  pathAt(def.len, p);
  const fin = new THREE.Mesh(new THREE.TorusGeometry(R_WALL - 0.4, 0.45, 12, 64), new THREE.MeshBasicMaterial({ color: bright(PAL.gold, 2.2) }));
  fin.position.copy(p);
  fin.add(glowSprite(PAL.gold, 26, 0.35));
  world.add(fin);
  const checker = TEXC.checker ||= canvasTex(256, 256, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) { g.fillStyle = (x + y) % 2 ? '#0b0d16' : '#f4f1ff'; g.fillRect(x * 16, y * 16, 16, 16); } });
  const fd = new THREE.Mesh(new THREE.RingGeometry(R_WALL - 1.3, R_WALL - 0.4, 64), new THREE.MeshBasicMaterial({ map: checker, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  fd.position.copy(p);
  world.add(fd);
}

/* ---------------- ships ---------------- */
const SHIP_KIND = ['speederA', 'speederB', 'speederC']; // rivals; the player flies speederD
const flameTex = canvasTex(32, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.35)'); gr.addColorStop(0.92, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,.6)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
function shipMaterial(name, color, isPlayer) {
  const c = new THREE.Color(color);
  switch (name) {
    case 'metalRed': return new THREE.MeshStandardMaterial({ color: c, metalness: 0.4, roughness: 0.45, emissive: c, emissiveIntensity: isPlayer ? 0.12 : 0.08 });
    case 'metal': return new THREE.MeshStandardMaterial({ color: 0xcfd6e2, metalness: 0.4, roughness: 0.52 });
    case 'metalDark': return new THREE.MeshStandardMaterial({ color: 0x5b6479, metalness: 0.6, roughness: 0.38 });
    default: return new THREE.MeshStandardMaterial({ color: 0x0b1020, metalness: 0.9, roughness: 0.12, emissive: c, emissiveIntensity: 0.45 }); // canopy + intakes
  }
}
function codeShip(look, isPlayer) { // fallback when the model files could not load
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: look.color, metalness: 0.5, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x12122a, metalness: 0.6, roughness: 0.3 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 10), paint);
  body.rotation.x = -Math.PI / 2;
  g.add(body);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.9), dark);
  wing.position.set(0, -0.1, 0.55);
  g.add(wing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.8), paint);
  fin.position.set(0, 0.35, 0.9);
  g.add(fin);
  if (isPlayer) g.scale.set(1.15, 1.1, 1.05);
  return { g, rear: 1.4, y: 0 };
}
function makeShip(look, isPlayer, kind) {
  let built;
  const src = MODELS[kind];
  if (src) {
    const m = src.clone(true);
    const cache = {};
    m.traverse((o) => { if (o.isMesh) { const n = o.material.name; o.material = cache[n] ||= shipMaterial(n, look.color, isPlayer); } });
    m.rotation.y = Math.PI; // Kenney crafts point +Z; ours fly nose-first down -Z
    const g = new THREE.Group(); g.add(m);
    const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const k = (isPlayer ? 3.1 : 2.7) / size.x;
    m.scale.setScalar(k); m.position.set(-mid.x * k, -box.min.y * k - 0.45, -mid.z * k);
    built = { g, rear: size.z * k / 2, y: -0.45 + size.y * k * 0.42 };
  } else built = codeShip(look, isPlayer);
  const g = built.g;
  // engine: additive flame cone and a glow, scaled with thrust in placeShip
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1, 14, 1, true), new THREE.MeshBasicMaterial({ map: flameTex, color: bright(look.color, 1.0), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  flame.geometry.translate(0, 0.5, 0); flame.geometry.rotateX(Math.PI / 2); // base at the nozzle, tip trailing behind (+Z)
  flame.position.set(0, built.y, built.rear - 0.1);
  g.add(flame);
  const eng = glowSprite(bright(look.color, 0.9), isPlayer ? 2 : 1.6, 0.6);
  eng.position.set(0, built.y, built.rear + 0.1);
  g.add(eng);
  const holder = new THREE.Group();
  holder.add(g);
  if (isPlayer) { // your ship lights the hull around it
    const lamp = new THREE.PointLight(look.color, 16, 12, 1.6);
    lamp.position.set(0, -0.9, 1.2); // between the ship and the hull, so it paints the floor, not the ship
    holder.add(lamp);
  }
  scene.add(holder);
  return { holder, model: g, eng, flame };
}
// A finished race's ships: free their own materials and geometry (model meshes and the sprite quad are shared, so they stay)
function disposeShip(sh) {
  scene.remove(sh.holder);
  const keep = new Set();
  for (const m of Object.values(MODELS)) m.traverse((o) => o.geometry && keep.add(o.geometry));
  sh.holder.traverse((o) => {
    if (o.geometry && !o.isSprite && !keep.has(o.geometry)) o.geometry.dispose();
    if (o.material) [].concat(o.material).forEach((m) => m.dispose());
  });
}
function newShip(look, isPlayer, skill, kind) {
  return {
    ...makeShip(look, isPlayer, kind), look, name: look.name, isPlayer, skill,
    s: 0, a: -Math.PI / 2, w: 0, v: 0, mul: 1, boost: 0, draft: 0, drafting: false, inv: 0,
    finished: false, finishTime: 0, next: 0, target: -Math.PI / 2, think: 0, mistake: 0, hits: 0,
  };
}

let ships = [], player = null, state = 'menu', courseIdx = clamp(store.get('tr-course', 0), 0, COURSES.length - 1), diffIdx = clamp(store.get('tr-diff', 0), 0, 2);
let mode = 'camp', raceIdx = clamp(store.get('tr-race', 0), 0, CAMPAIGN.length - 1), AI = DIFFS[1], PILOT = { acc: 0.92 };
if (!raceOpen(raceIdx)) raceIdx = nextCampRace();
let raceTime = 0, countdown = 0, lastBeep = 4, resultAt = 0, paused = false, shake = 0, hold = false;
let rings = 0, draftT = 0, lastPlace = 4, passAt = -9; // this race, for daily goals and pop-ups
const currentDef = () => (mode === 'camp' ? CAMPAIGN[raceIdx].def : COURSES[courseIdx]);
const currentCourse = () => (mode === 'camp' ? CAMPAIGN[raceIdx].cup : courseIdx);

function setupRace() {
  if (mode === 'quick' && courseLock(courseIdx)) courseIdx = 0;
  ships.forEach(disposeShip);
  buildCourse(currentDef());
  AI = mode === 'camp' ? CAMPAIGN[raceIdx].ai : DIFFS[diffIdx];
  ships = RIVALS.map((r, i) => newShip(r, false, AI.skill[i], SHIP_KIND[i]));
  player = newShip(playerLook(), true, 1, 'speederD');
  ships.push(player);
  const grid = [[0, -0.55], [0, 0.55], [-2, 1.05], [-8, 0]]; // every rival starts ahead of you: none fills the camera at the start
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
// how far (radians) an angle is from the nearest blade edge of a wall at time t
function clearance(o, angle, t) {
  let m = Infinity;
  for (const [a0, a1] of o.sectors) {
    const d = ((angle - (a0 + o.spin * t)) % TAU + TAU) % TAU, w = a1 - a0;
    m = Math.min(m, d <= w ? 0 : Math.min(d - w, TAU - d));
  }
  return m;
}
function nextObs(sh) {
  while (sh.next < C.obs.length && C.obs[sh.next].s + C.obs[sh.next].depth < sh.s - 1) sh.next++;
  return C.obs[sh.next];
}

// AI pilots (and the test autopilot) plan one wall ahead and keep the one after it in mind: they pick a gap they
// can actually reach in time, leaning toward the next wall's open line, so they race cleanly instead of bouncing.
function aiSteer(sh, dt) {
  const D = sh.isPlayer ? PILOT : AI;
  sh.think -= dt;
  const o = nextObs(sh);
  if (sh.think <= 0) {
    sh.think = 0.06 + (1 - D.acc) * 0.3;
    if (o && o.s - sh.s < 40 + sh.v * 0.6) {
      const lead = (o.s - sh.s) / Math.max(20, sh.v), tArr = raceTime + lead;
      const o2 = C.obs[sh.next + 1], aim2 = o2 && !o2.spin ? o2.safe : null;
      const reach = 1.8 * lead + 0.1;
      let best = sh.plan;
      const win = o.spin ? Math.min(0.3, lead * 0.35) : 0; // spinners: arrival time is a guess, so want a gap that stays open around it
      const shut = (ang, m) => blockedAt(o, ang, tArr, m) || (win && (blockedAt(o, ang, tArr - win, m * 0.8) || blockedAt(o, ang, tArr + win, m * 0.8)));
      if (sh.planFor !== o || shut(sh.plan, 0.18)) { // plan each wall once; re-plan only if that gap will be shut when we get there
        let bc = Infinity; best = sh.a;
        for (let k = 0; k < 72; k++) {
          const ang = (k / 72) * TAU - Math.PI;
          if (blockedAt(o, ang, tArr, 0.3)) continue;
          if (win && shut(ang, 0.25)) continue;
          const turn = Math.abs(wrapA(ang - sh.a));
          let c = 0.5 * turn + (turn > reach ? 3 + turn : 0);
          if (o.spin) c += (blockedAt(o, ang, tArr + 0.18, 0.28) || blockedAt(o, ang, tArr - 0.12, 0.28) ? 0.8 : 0) - 0.9 * Math.min(0.4, clearance(o, ang, tArr));
          if (aim2 != null) c += (o.spin ? 0.4 : 1.1) * Math.abs(wrapA(ang - aim2)); // stay on a line that also clears the wall after
          if (c < bc) { bc = c; best = ang; }
        }
      }
      sh.planFor = o; sh.plan = best;
      if (sh.mistakeFor !== o) { sh.mistakeFor = o; sh.mistake = Math.random() > D.acc ? rand(-0.5, 0.5) * (1.3 - D.acc) : 0; }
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
  return clamp(diff * 4, -1, 1) * (0.8 + D.acc * 0.25);
}

// 'Close call!': the player slipped through a wall with the blade edge within a hair, and did not hit it
let closeAt = -9;
function closeCall(sh, o) {
  const c = sh.close;
  if (c && c !== o) { // that wall is behind us now
    if (sh.hitO !== c && state === 'race' && !sh.finished && raceTime - closeAt > 4) { closeAt = raceTime; $('pop')?.replaceChildren(); popText('Close call!'); Sfx.pass(); }
    sh.close = null;
  }
  if (o && !sh.close && sh.inv <= 0 && sh.s > o.s - 0.9 && sh.s < o.s + o.depth + 0.6 && !blockedAt(o, sh.a, raceTime, 0.11) && blockedAt(o, sh.a, raceTime, 0.26)) sh.close = o;
}
function stepShip(sh, dt) {
  if (state === 'count') { placeShip(sh, dt); return; }
  let steer;
  if (sh.isPlayer && !sh.finished && !auto && state !== 'menu') {
    steer = 0;
    if (down('ArrowLeft', 'KeyA', 'TouchL')) steer -= 1;
    if (down('ArrowRight', 'KeyD', 'TouchR')) steer += 1;
  } else steer = aiSteer(sh, dt);
  sh.w += steer * 23 * dt;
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
  if (!sh.isPlayer && player && state === 'race') skill += clamp((player.s - sh.s) / 1400, -0.04, 0.03); // gentle catch-up, never a wall of speed
  sh.v = baseSpeed(sh.s) * skill * sh.mul * (1 + sh.draft * 0.12) + sh.boost;
  if (state === 'done' && sh.finished) sh.v *= 0.6;
  sh.s += sh.v * dt;
  sh.inv -= dt;

  // obstacles
  const o = nextObs(sh);
  if (sh.isPlayer) closeCall(sh, o);
  if (o && sh.inv <= 0 && sh.s > o.s - 0.9 && sh.s < o.s + o.depth + 0.6 && blockedAt(o, sh.a, raceTime, 0.11)) {
    sh.mul = 0.38;
    sh.boost = 0;
    sh.inv = 0.9;
    sh.hits++; sh.hitO = o;
    sh.w = -sh.w * 0.5 + (Math.random() < 0.5 ? -2 : 2);
    pathAt(sh.s, _p).add(radial(sh.a, _q).multiplyScalar(R_SHIP));
    parts.burst(_p, 0xff5a3c, 40, 14, 0.6);
    if (sh.isPlayer) {
      Sfx.crash(); shake = 0.7;
      $('flash').classList.add('on'); setTimeout(() => $('flash').classList.remove('on'), 60);
    }
  }
  // boosts
  for (const b of C.boosts) {
    if (b.taken?.has(sh)) continue;
    if (Math.abs(b.s - sh.s) < 1.6 && Math.abs(wrapA(b.a - sh.a)) < 0.3) {
      (b.taken ||= new Set()).add(sh);
      sh.boost = 34;
      if (sh.isPlayer) { Sfx.ring(); shake = Math.max(shake, 0.15); pulse('boostFx'); if (state === 'race' && !sh.finished) rings++; parts.burst(b.mesh.position, PAL.boost, 26, 9, 0.45); }
    }
  }
  // finish
  if (!sh.finished && sh.s >= C.len) {
    sh.finished = true;
    sh.finishTime = raceTime - (sh.s - C.len) / Math.max(1, sh.v);
    if (sh.isPlayer && state === 'race') {
      const place = 1 + ships.filter((x) => x !== sh && x.finished && x.finishTime < sh.finishTime).length;
      banner(place === 1 ? 'VICTORY!' : ordinal(place).toUpperCase(), place !== 1);
      place === 1 ? Sfx.win() : Sfx.lose();
      resultAt = raceTime + 2;
    }
  }
  placeShip(sh, dt);
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _m4 = new THREE.Matrix4();
const _b = new THREE.Vector3(0, 0, 1), _white = new THREE.Color(1.4, 1.6, 1.7);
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
  const boosting = sh.boost > 5, thrust = clamp(sh.v / 85, 0.25, 1.25) + (boosting ? 0.9 : 0);
  sh.flame.scale.set(boosting ? 1.35 : 1, boosting ? 1.35 : 1, (0.5 + thrust * 1.25) * (0.88 + Math.random() * 0.24));
  sh.flame.material.color.copy(boosting ? _white : sh.look.col3 ||= bright(sh.look.color, 1.0));
  sh.eng.scale.setScalar((sh.isPlayer ? 1.7 : 1.5) * (0.85 + thrust * 0.35) * (0.92 + Math.random() * 0.16));
  if (dt && sh.v > 1 && sh.isPlayer && Math.random() < 0.5) {
    _r.set(0, 0.2, sh.isPlayer ? 3.6 : 2.2).applyQuaternion(sh.holder.quaternion).add(sh.holder.position);
    parts.emit(_r, _q.set(0, 0, 0), boosting ? 0xbff8ff : sh.look.color, sh.isPlayer ? 0.16 : 0.26 + (boosting ? 0.25 : 0), 0.3);
  }
}

/* ---------------- flow ---------------- */
function startRace() {
  Sound.setHold?.(false); Sfx.ready(); Sfx.resume(); Portal.playStart(); guide.hide();
  paused = false; rings = 0; draftT = 0; lastPlace = 4; passAt = -9; closeAt = -9;
  state = 'count';
  setupRace();
  raceTime = 0;
  countdown = 3.6;
  lastBeep = 4;
  $('menu').hidden = $('result').hidden = $('pause').hidden = $('quick').hidden = true;
  $('hud').hidden = false;
  $('pauseBtn').hidden = false;
  $('touch').classList.add('on');
  $('touch').classList.toggle('teach', mode === 'camp' && raceIdx < 2 && !campBest()[1]); // first races: bold hold zones
  $('raceName').textContent = mode === 'camp' ? `Race ${raceIdx + 1} · ${CAMPAIGN[raceIdx].name}` : `Quick race · ${COURSES[courseIdx].name}`;
  $('track').querySelectorAll('b').forEach((b) => b.remove());
  ships.forEach((sh) => { const d = document.createElement('b'); d.style.color = hex(sh.look.color); if (sh.isPlayer) d.className = 'me'; $('track').appendChild(d); sh.dot = d; });
  Sfx.engineOn();
  Sfx.musicOn();
}
const pulse = (id) => { const el = $(id); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); };
const startCamp = (i) => { mode = 'camp'; raceIdx = i; store.set('tr-race', i); startRace(); };
function showMenu() {
  Sound.setHold?.(false); Portal.playStop(); guide.hide();
  state = 'menu';
  paused = false;
  $('menu').hidden = false;
  $('result').hidden = $('pause').hidden = $('quick').hidden = true;
  $('hud').hidden = true;
  $('pauseBtn').hidden = true;
  $('touch').classList.remove('on');
  Sfx.engineOff();
  mode = 'camp'; raceIdx = nextCampRace(); // the menu always offers the next race to beat; tiles pick any other
  setupRace();
  raceTime = 0;
  renderOpts();
}
const starRow = (n, cls = '') => [0, 1, 2].map((k) => `<i class="${k < n ? 'on' : ''}">★</i>`).join('');
function renderOpts() {
  const best = campBest();
  $('campStars').textContent = `${campStars()} / ${MAX_STARS}`; $('daily').innerHTML = deEmoji(daily.html()); $('lockMsg').hidden = true;
  $('shipOpts').innerHTML = SKINS.map((p, i) => { const lk = skinLock(i); return `<button class="${i === skinIdx ? 'on' : ''}${lk ? ' lock' : ''}" data-k="${i}" title="${p[0]}${lk ? ` · ${lk} ★` : ''}" aria-label="${p[0]}${lk ? `, unlocks at ${lk} stars` : ''}" style="background:radial-gradient(circle at 35% 30%, #fff 0 8%, ${hex(p[1])} 30%, ${hex(new THREE.Color(p[1]).multiplyScalar(0.45).getHex())})">${lk ? ICO.lock : ''}</button>`; }).join('');
  const nxt = nextCampRace();
  $('camp').innerHTML = COURSES.map((c, ci) => `<div class="cup" style="--hue:${Math.round(c.hue * 360)}"><div class="cupn">${c.name}</div><div class="cr">${[0, 1, 2, 3].map((v) => {
    const i = ci * 4 + v, b = best[i], open = raceOpen(i), R = CAMPAIGN[i];
    const cls = ['rt', i === raceIdx ? 'on' : '', open ? '' : 'lock', i === nxt && open ? 'next' : ''].join(' ');
    return `<button class="${cls}" data-r="${i}" title="Race ${i + 1} · ${R.name}" aria-label="Race ${i + 1}, ${R.name}${open ? `, ${b?.stars || 0} of 3 stars` : ', locked'}"><b>${i + 1}</b><span class="st">${open ? starRow(b?.stars || 0) : ICO.lock}</span></button>`;
  }).join('')}</div></div>`).join('');
  const R = CAMPAIGN[raceIdx], b = best[raceIdx];
  $('campInfo').innerHTML = `<b>Race ${raceIdx + 1}</b> · ${R.name} <span>${(R.def.len / 1000).toFixed(1)} km · ${R.ai.name} rivals${b ? ` · best ${ordinal(b.place)}, ${fmtTime(b.time)}` : ` · ${VARIANTS[R.variant].note}`}</span>`;
  $('go').innerHTML = `▶ ${b ? 'Replay' : raceIdx > 0 ? 'Continue' : 'Start'} · Race ${raceIdx + 1}`;
}
function renderQuick() {
  const best = store.get('tr-best', {});
  $('courseOpts').innerHTML = COURSES.map((c, i) => {
    const b = best[i + '-' + diffIdx];
    const medal = b ? `<span class="cm p${Math.min(4, b.place)}" title="Best: ${ordinal(b.place)}"></span>` : '';
    if (courseLock(i)) return `<button class="opt lock" data-c="${i}" aria-label="${c.name}, reach cup ${i + 1} in the campaign to unlock">${ICO.lock} ${c.name}<small>campaign cup ${i + 1}</small></button>`;
    return `<button class="opt ${i === courseIdx ? 'on' : ''}" data-c="${i}">${medal} ${c.name}<small>${b ? fmtTime(b.time) : c.note}</small></button>`;
  }).join('');
  $('diffOpts').innerHTML = DIFFS.map((d, i) => `<button class="opt ${i === diffIdx ? 'on' : ''}" data-d="${i}">${d.name}<small>${d.note}</small></button>`).join('');
}
function showQuick() { Sfx.ready(); Sfx.click(); if (courseLock(courseIdx)) courseIdx = 0; $('menu').hidden = true; $('quick').hidden = false; renderQuick(); }
let stopCount = null;
function showResults() {
  state = 'done'; Portal.playStop(); guide.hide();
  Sfx.engineOff();
  $('hud').hidden = true;
  $('pauseBtn').hidden = true;
  $('touch').classList.remove('on');
  const est = (sh) => (sh.finished ? sh.finishTime : raceTime + (C.len - sh.s) / Math.max(30, sh.v));
  const order = [...ships].sort((a, b) => est(a) - est(b));
  const place = order.indexOf(player) + 1, hits = player.hits, time = player.finishTime;
  $('medal').className = 'medal p' + place; $('medal').innerHTML = `${place}<small>${ordinal(place).slice(-2)}</small>`;
  $('resTitle').textContent = place === 1 ? 'You win!' : place === 2 ? 'So close!' : place === 3 ? 'Podium!' : 'Keep flying!';
  const before = allStars(), news = [];
  let pb = false, prevTime = null, nextOpen = false;
  if (mode === 'camp') {
    const all = campBest(), prev = all[raceIdx], got = starsFor(place, hits), wasOpen = raceOpen(raceIdx + 1);
    pb = !prev || time < prev.time; prevTime = prev?.time;
    all[raceIdx] = { place: Math.min(place, prev?.place || 9), stars: Math.max(got, prev?.stars || 0), time: pb ? time : prev.time, hits: Math.min(hits, prev?.hits ?? 99) };
    store.set('tr-camp', all);
    nextOpen = raceIdx + 1 < CAMPAIGN.length && raceOpen(raceIdx + 1);
    if (nextOpen && !wasOpen) news.push(`${ICO.open} Race ${raceIdx + 2} unlocked: ${CAMPAIGN[raceIdx + 1].name}`);
    if (raceIdx + 1 === CAMPAIGN.length && place <= 3 && !prev) news.push('Campaign complete! Go back for three stars on every race.');
    // stars for this race, revealed one by one
    const why = ['Podium', 'Win', 'Podium, max 1 crash'], have = [place <= 3, place === 1, place <= 3 && hits <= 1];
    $('stars').innerHTML = why.map((w, k) => `<span class="${have[k] ? 'got' : ''}" style="--d:${0.35 + k * 0.35}s"><i>★</i><small>${w}</small></span>`).join('');
    $('stars').hidden = false;
    have.forEach((h, k) => h && setTimeout(() => !$('result').hidden && Sfx.star(k), 350 + k * 350 + 250));
    $('resSub').innerHTML = `Race ${raceIdx + 1} · ${CAMPAIGN[raceIdx].name} · ${hits} crash${hits === 1 ? '' : 'es'} ${pb ? '<span class="pb">NEW RECORD</span>' : `· record ${fmtTime(prevTime)}`}`;
  } else {
    const key = courseIdx + '-' + diffIdx, best = store.get('tr-best', {}), prev = best[key];
    pb = !prev || time < prev.time;
    best[key] = { time: pb ? time : prev.time, place: Math.min(place, prev ? prev.place : 9) };
    store.set('tr-best', best);
    $('stars').hidden = true;
    $('resSub').innerHTML = `Quick race · ${COURSES[courseIdx].name} · ${DIFFS[diffIdx].name} · ${hits} crash${hits === 1 ? '' : 'es'} ${pb ? '<span class="pb">NEW RECORD</span>' : `· record ${fmtTime(prev.time)}`}`;
  }
  const dayDone = daily.check({ course: currentCourse(), diff: diffIdx, place, hits, rings, draft: draftT }), now = allStars();
  const fresh = SKINS.filter((p) => p[2] > before && p[2] <= now).map((p) => p[0]);
  if (fresh.length) news.push(`New ship colour${fresh.length > 1 ? 's' : ''}: ${fresh.join(', ')}`);
  if (!fresh.length) { const up = SKINS.find((p) => p[2] > now); if (up) news.push(`★ ${now} / ${up[2]} · ${up[0]} colour next`); }
  $('resDay').hidden = false; $('resDay').innerHTML = deEmoji(daily.result(dayDone));
  $('resNew').hidden = !news.length; $('resNew').innerHTML = news.join('<br>');
  $('resNew').classList.toggle('toast', news.some((n) => !n.startsWith('★')));
  if (place === 1) Portal.celebrate();
  $('resTable').innerHTML = fitRows(order.map((sh, i) => ({ place: `<i class="pl p${i + 1}">${i + 1}</i>`, name: sh.name, info: (sh.finished ? '' : '≈ ') + fmtTime(est(sh)), me: sh.isPlayer })));
  // buttons: Next race (campaign, when it is open) / Retry / Campaign
  let primary;
  if (mode === 'camp') {
    const canNext = nextOpen && raceIdx + 1 < CAMPAIGN.length;
    $('next').hidden = !canNext; $('next').textContent = `Next race ▶`;
    primary = canNext ? $('next') : $('again');
  } else {
    const nx = nextCourse();
    $('next').hidden = nx === courseIdx; $('next').textContent = `${COURSES[nx].name} ▶`;
    primary = place === 1 && nx !== courseIdx ? $('next') : $('again');
  }
  $('again').textContent = '↻ Retry';
  $('toMenu').textContent = mode === 'camp' ? 'Campaign' : 'Menu';
  for (const b of [$('next'), $('again')]) { b.classList.toggle('ghost', b !== primary); b.style.order = b === primary ? -1 : 0; b.style.flex = b === primary ? '1' : ''; }
  $('result').hidden = false;
  stopCount?.(); stopCount = autoNext(primary, 10);
}
// next open course after this one (wraps round; stays put if nothing else is open)
function nextCourse() { for (let k = 1; k <= COURSES.length; k++) { const i = (courseIdx + k) % COURSES.length; if (!courseLock(i)) return i; } return courseIdx; }
function showLock(text, unlock) { // say how to earn it, and offer an ad when the portal has ads switched on
  $('lockMsg').hidden = false; $('lockTxt').textContent = text; $('lockAd').hidden = !(Portal.ads && unlock);
  $('lockAd').onclick = async () => { $('lockAd').hidden = true; if (await Portal.rewarded()) { unlock(); showMenu(); } else $('lockTxt').textContent = 'No ad available right now'; };
}
$('camp').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b) return;
  const i = +b.dataset.r; Sfx.ready(); Sfx.click();
  if (!raceOpen(i)) { showLock(`Finish race ${i} on the podium to unlock race ${i + 1}`); return; }
  if (i === raceIdx) { startCamp(i); return; } // second tap on the selected race starts it
  raceIdx = i; store.set('tr-race', i); showMenu(); });
$('courseOpts').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return;
  const i = +b.dataset.c; Sfx.ready(); Sfx.click();
  if (courseLock(i)) { $('quickMsg').hidden = false; $('quickMsg').textContent = `Reach cup ${i + 1} in the campaign to race ${COURSES[i].name} here`; return; }
  courseIdx = i; store.set('tr-course', courseIdx); $('quickMsg').hidden = true; renderQuick(); });
$('diffOpts').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (!b) return; diffIdx = +b.dataset.d; store.set('tr-diff', diffIdx); Sfx.ready(); Sfx.click(); renderQuick(); });
$('go').addEventListener('click', () => startCamp(raceIdx));
$('quickBtn').addEventListener('click', showQuick);
$('quickGo').addEventListener('click', () => { mode = 'quick'; startRace(); });
$('quickBack').addEventListener('click', () => { Sfx.click(); showMenu(); });
// Between races a portal may show a short ad first (only after a real button press; see portal adapters).
let waiting = false;
async function replay(step) {
  if (waiting) return; waiting = true; stopCount?.();
  try { await Portal.midgame(); } finally { waiting = false; }
  if (mode === 'camp') { if (step && raceIdx + 1 < CAMPAIGN.length) raceIdx++; store.set('tr-race', raceIdx); }
  else if (step) { courseIdx = nextCourse(); store.set('tr-course', courseIdx); }
  startRace();
}
$('again').addEventListener('click', () => replay(0));
$('next').addEventListener('click', () => replay(1));
$('daily').addEventListener('click', () => startCamp(raceIdx)); // the goal counts in any race: go and race
wireSettings(gfx);
$('shipOpts').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return;
  const i = +b.dataset.k, lk = skinLock(i); Sfx.ready(); Sfx.click();
  if (lk) { showLock(`Earn ${lk} ★ to unlock ${SKINS[i][0]} (you have ${allStars()})`, () => { opened = [...opened, i]; store.set('tr-open', opened); skinIdx = i; store.set('tr-skin', i); }); return; }
  skinIdx = i; store.set('tr-skin', skinIdx); showMenu(); });
$('toMenu').addEventListener('click', () => { stopCount?.(); showMenu(); });
$('quit').addEventListener('click', showMenu);
$('restart').addEventListener('click', startRace);
$('resume').addEventListener('click', () => setPaused(false));
function setPaused(p, auto) {
  if (state !== 'race' && state !== 'count') return;
  paused = p; keys.clear();
  // CrazyGames tracks focus itself and asks games not to send gameplayStop when the player just switches away
  if (!p) Portal.playStart(); else if (!(auto && window.GAME_PORTAL === 'crazygames')) Portal.playStop();
  $('pause').hidden = !p;
  if (p) { Sfx.engineOff(); Sfx.musicOff(0.05); Sound.setHold?.(true); Sfx.suspend(); } else { Sound.setHold?.(false); Sfx.resume(); Sfx.engineOn(); Sfx.musicOn(); last = performance.now(); }
}
wireChrome(() => setPaused(!paused));
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyP' || (e.code === 'Escape' && !onPortal)) setPaused(!paused); // Escape belongs to the portal's fullscreen
  if ((e.code === 'Enter' || e.code === 'Space') && !$('menu').hidden && $('settings').hidden && e.target.tagName !== 'BUTTON') { e.preventDefault(); startCamp(raceIdx); }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !paused) setPaused(true, true);
  else if (paused) Sfx.suspend(); // the shared audio code wakes the context when the tab comes back; stay silent until Resume
});
addEventListener('blur', () => { if (!paused) setPaused(true, true); if (state !== 'race' && state !== 'count') Sfx.suspend(); }); // clicking outside the game frame pauses too (Y8 rule)
addEventListener('focus', () => { if (!paused) Sfx.resume(); }); // menus and results have no pause screen: their sound comes back with the window
bindTouch($('tL'), 'TouchL');
bindTouch($('tR'), 'TouchR');
let auto = false;
const guide = coach('tr', [
  { keys: ['A', 'D'], touch: '◀ ▶', text: 'Spin around the tube', done: () => down('ArrowLeft', 'KeyA', 'TouchL', 'ArrowRight', 'KeyD', 'TouchR') },
  { keys: ['A', 'D'], touch: '◀ ▶', text: 'Fly through the cyan rings for a boost', done: () => rings > 0, max: 12 },
  { keys: ['A', 'D'], touch: '◀ ▶', text: 'Tuck in right behind a rival to slipstream', done: () => player.drafting, max: 10 },
]);

/* ---------------- loop ---------------- */
let camA = -Math.PI / 2, viewShift = 0;
const camPos = new THREE.Vector3(), look = new THREE.Vector3();
function updateCamera(dt) {
  const sh = state === 'menu' ? ships.reduce((a, b) => (a.s > b.s ? a : b)) : player;
  camA += wrapA(sh.a - camA) * (1 - Math.exp(-7 * dt));
  const tall = clamp(1.3 - camera.aspect, 0, 0.9); // portrait phones: pull back and widen, or your ship fills half the screen
  const back = state === 'menu' ? 11 : 7 + tall * 5;
  pathAt(sh.s - back, camPos).add(radial(camA, _q).multiplyScalar(state === 'menu' ? 1.5 : 2.4 + tall * 0.8));
  pathAt(sh.s + 16, look).add(radial(sh.a, _q).multiplyScalar(state === 'menu' ? 3.4 : 4.1));
  camera.position.copy(camPos);
  if (shake > 0) { camera.position.x += rand(-1, 1) * shake * 0.4; camera.position.y += rand(-1, 1) * shake * 0.4; shake = Math.max(0, shake - dt * 2); }
  camera.up.copy(radial(camA, _q).negate());
  camera.lookAt(look);
  const fov = 68 + (sh.v - 60) * 0.18 + (sh.boost > 5 ? 4 : 0);
  camera.fov = damp(camera.fov, clamp(fov, 64, 82) + tall * 22, 3, dt);
  // menu on a wide screen: the card sits left, so slide the picture right and keep the race in view
  const W = innerWidth, H = innerHeight, shift = state === 'menu' && !$('menu').hidden && W >= 900 && H > 520 ? W * 0.2 : 0;
  viewShift = damp(viewShift, shift, 4, dt || 1);
  if (viewShift > 1) camera.setViewOffset(W, H, -viewShift, 0, W, H); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  // walls you have just passed are between the camera and your ship: hide them so a crash doesn't fill the screen
  for (let k = Math.max(0, sh.next - 3); k < Math.min(C.obs.length, sh.next + 2); k++) { const o = C.obs[k]; o.grp.visible = !(o.s + o.depth > sh.s - back - 1 && o.s < sh.s - 0.3); }
  space.position.copy(camera.position);
  updateSpeedLines(sh);
}
// Speed lines: thin streaks fixed in the tube that you fly past; longer and brighter the faster you go.
const SL_N = 120, slPos = new Float32Array(SL_N * 6), slCol = new Float32Array(SL_N * 6), sl = [];
const slGeo = new THREE.BufferGeometry();
slGeo.setAttribute('position', new THREE.BufferAttribute(slPos, 3));
slGeo.setAttribute('color', new THREE.BufferAttribute(slCol, 3));
const speedLines = new THREE.LineSegments(slGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
speedLines.frustumCulled = false;
scene.add(speedLines);
for (let i = 0; i < SL_N; i++) sl.push({ s: -1e9, a: 0, r: 0, k: 0 });
function updateSpeedLines(sh) {
  const boosting = sh.boost > 5;
  const len = clamp(sh.v * 0.1, 2, 11) * (boosting ? 1.7 : 1);
  const lum = (clamp((sh.v - 45) / 60, 0.15, 1) * 0.55 + (boosting ? 0.6 : 0)) * (state === 'menu' ? 0.7 : 1);
  const tint = C.accent;
  for (let i = 0; i < SL_N; i++) {
    const l = sl[i];
    if (l.s < sh.s - 12 || l.s > sh.s + 170) { l.s = sh.s + rand(l.s < -1e8 ? 0 : 60, 170); l.a = rand(0, TAU); l.r = Math.random() < 0.6 ? rand(5.2, 6.8) : rand(1.5, 5); l.k = rand(0.5, 1); }
    radial(l.a, _q);
    pathAt(l.s, _p).addScaledVector(_q, l.r);
    pathAt(l.s + len * l.k, _r).addScaledVector(_q, l.r);
    const j = i * 6;
    slPos[j] = _p.x; slPos[j + 1] = _p.y; slPos[j + 2] = _p.z;
    slPos[j + 3] = _r.x; slPos[j + 4] = _r.y; slPos[j + 5] = _r.z;
    const b = lum * l.k;
    slCol[j] = (0.6 + tint.r * 0.4) * b; slCol[j + 1] = (0.6 + tint.g * 0.4) * b; slCol[j + 2] = (0.7 + tint.b * 0.3) * b;
    slCol[j + 3] = slCol[j + 4] = slCol[j + 5] = 0;
  }
  slGeo.attributes.position.needsUpdate = slGeo.attributes.color.needsUpdate = true;
}
function update(dt) {
  if (state === 'count') {
    countdown -= dt;
    const n = Math.ceil(countdown);
    if (n < lastBeep && n >= 1 && n <= 3) { lastBeep = n; banner(String(n)); Sfx.tick(); }
    if (countdown <= 0) { state = 'race'; banner('GO!'); Sfx.go(); }
  } else raceTime += dt;
  for (const sh of ships) stepShip(sh, dt);
  // side-by-side bumps
  for (let i = 0; i < ships.length; i++) for (let j = i + 1; j < ships.length; j++) {
    const a = ships[i], b = ships[j];
    const da = wrapA(b.a - a.a);
    if (Math.abs(b.s - a.s) < 2.6 && Math.abs(da) < 0.27) {
      const k = a.isPlayer || b.isPlayer ? 1 : 0.4; // rivals nudge each other gently, you get a proper shove
      const push = (0.27 - Math.abs(da)) * 0.5 * k * Math.sign(da || 1);
      a.a = wrapA(a.a - push); b.a = wrapA(b.a + push);
      a.w -= push * 8; b.w += push * 8;
      if ((a.isPlayer || b.isPlayer) && state === 'race' && !(a.bumpT > raceTime || b.bumpT > raceTime)) { Sfx.bump(); shake = Math.max(shake, 0.2); a.bumpT = b.bumpT = raceTime + 0.35; }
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
  $('spdBar').firstChild.style.width = clamp((player.v - 20) / 110, 0, 1) * 100 + '%';
  $('draft').textContent = player.boost > 5 ? '» BOOST «' : player.drafting ? '≋ SLIPSTREAM' : '';
  for (const sh of ships) sh.dot.style.left = clamp(sh.s / C.len, 0, 1) * 100 + '%';
  if (state === 'race' && raceTime > 4 && !player.finished && place < lastPlace && raceTime - passAt > 1.2) { passAt = raceTime; $('pop')?.replaceChildren(); popText(place === 1 ? 'You lead!' : `Up to ${ordinal(place)}`); Sfx.pass(); }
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
    if (state === 'race' || state === 'count') { updateHud(dt); if (!player.finished) guide.update(dt); Sfx.setEngine(clamp((player.v - 40) / 80, 0, 1), player.boost > 5 ? 1 : 0); }
  }
  updateCamera(paused ? 0 : dt);
  gfx.render(dt);
}
modelsReady.then(() => {
  showMenu();
  requestAnimationFrame((t) => {
    frame(t); $('load')?.remove(); Portal.loaded();
    if (onPortal) startCamp(nextCampRace()); // every portal player lands straight in their next campaign race (CrazyGames QA 'First gameplay start')
  });
});

window.__tr = {
  get state() { return state; }, get ships() { return ships; }, get C() { return C; }, get player() { return player; }, get goals() { return { rings, draft: draftT }; },
  startRace, showMenu, camera, gfx, hold(v) { hold = v; },
  step(dt, cam) { update(dt); parts.update(dt); updateCamera(dt); cam?.(camera, player); gfx.render(0); },
  sim(sec, step = 1 / 60) { for (let t = 0; t < sec; t += step) { update(step); parts.update(step); updateCamera(step); } },
  courses: COURSES, courseLock,
  setCourse(i, d) { mode = 'quick'; courseIdx = i; if (d != null) diffIdx = d; },
  setRace(i) { mode = 'camp'; raceIdx = i; }, startCamp, CAMPAIGN, campBest, campStars, raceOpen, nextCampRace, get mode() { return mode; }, get raceIdx() { return raceIdx; },
  autopilot(on, acc) { auto = on; if (acc) PILOT.acc = acc; },
  get paused() { return paused; }, audio: Sfx, scene, parts, speedLines,
};
