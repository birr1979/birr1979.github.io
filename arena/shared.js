// Shared engine bits for the arena games: renderer + bloom, synth audio, input, particles, storage.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const params = new URLSearchParams(location.search);
// On a game portal, portal.js defines window.Portal (SDK, ads, cloud saves). On our own site this quiet stand-in is used.
const local = { getItem(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, setItem(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
export const Portal = window.Portal || { kind: 'none', ads: false, siteMuted: false, device: null, loaded() {}, playStart() {}, playStop() {}, async midgame() {}, async rewarded() { return false; }, celebrate() {}, on() {}, ...local };
export const onPortal = Portal.kind !== 'none';
export const isTouch = params.get('touch') === '1' || (Portal.device ? Portal.device !== 'desktop' : matchMedia('(pointer: coarse)').matches);
if (isTouch) document.body.classList.add('touch');
export const $ = (id) => document.getElementById(id);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const rand = (a, b) => a + Math.random() * (b - a);
export const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
export const fmtTime = (t) => {
  if (!isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
};

/* ---------- renderer with optional bloom and automatic quality drop ---------- */
export function setupRenderer(canvas, scene, camera, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
  let pr = Math.min(devicePixelRatio || 1, isTouch ? 1.5 : 2);
  renderer.setPixelRatio(pr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts.exposure || 1.1;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  let composer = null, bloom = null;
  let wantBloom = params.get('bloom') !== '0' && (params.get('bloom') === '1' || !isTouch);
  function buildComposer() {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), opts.bloomStrength ?? 0.85, opts.bloomRadius ?? 0.45, opts.bloomThreshold ?? 0.62);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  if (wantBloom) buildComposer();

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
  }
  addEventListener('resize', resize);
  resize();

  // Watch frame times; on slow devices step down: bloom, then extras (shadows, crowd), then resolution.
  let samples = 0, acc = 0, stage = 0, good = 0, slow = 0, warm = 120; // the first frames compile shaders and say nothing about speed
  function perf(dt) {
    if (stage >= 5 || good >= 12 || dt <= 0) return;
    if (warm > 0) { warm--; return; }
    samples++; acc += dt;
    if (samples < 70) return;
    const fps = samples / acc;
    samples = 0; acc = 0;
    if (fps > 45) { good++; slow = 0; return; }
    if (++slow < 2) return;
    slow = 0; stage++;
    if (stage === 1 && composer) { composer = null; bloom = null; resize(); return; }
    if (stage <= 2) { stage = 2; opts.onLow?.(); return; }
    pr = Math.max(0.6, pr * 0.75); renderer.setPixelRatio(pr); resize();
  }
  return {
    renderer,
    get bloom() { return bloom; }, get stage() { return stage; },
    render(dt) { perf(dt); composer ? composer.render() : renderer.render(scene, camera); },
    resize,
  };
}

/* ---------- synth audio (no files) ---------- */
export const Sound = (() => {
  let ctx = null, master = null, musicGain = null, engine = null, musicTimer = null, step = 0, nextT = 0;
  let muted = Portal.getItem('arena-mute') === '1', duck = false;
  const level = () => (muted || duck || Portal.siteMuted ? 0 : 0.55);
  let musicOn = false;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = level();
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.32;
      musicGain.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(f, d, type = 'square', v = 0.15, slide = 0, when = 0, dest) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(dest || master);
    o.start(t);
    o.stop(t + d + 0.03);
  }
  let noiseBuf = null;
  function noise(d, v = 0.25, freq = 900, q = 0.8, when = 0, type = 'lowpass') {
    if (!ctx) return;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const a = noiseBuf.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(g).connect(master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + d + 0.05);
  }
  // Continuous engine / whoosh voice controlled by 0..1
  function engineOn(kind = 'car') {
    if (!ctx || engine) return;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = kind === 'car' ? 'square' : 'sawtooth';
    o1.frequency.value = 60; o2.frequency.value = 61;
    f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 3;
    g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g).connect(master);
    o1.start(); o2.start();
    engine = { o1, o2, f, g, kind };
  }
  function setEngine(x, boost = 0) {
    if (!engine) return;
    const t = ctx.currentTime;
    const base = engine.kind === 'car' ? 55 + x * 170 : 90 + x * 260;
    engine.o1.frequency.setTargetAtTime(base, t, 0.06);
    engine.o2.frequency.setTargetAtTime(base * 1.502, t, 0.06);
    engine.f.frequency.setTargetAtTime(400 + x * 1800 + boost * 1500, t, 0.08);
    engine.g.gain.setTargetAtTime(0.05 + x * 0.06 + boost * 0.03, t, 0.1);
  }
  function engineOff() {
    if (!engine) return;
    const e = engine; engine = null;
    e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    setTimeout(() => { try { e.o1.stop(); e.o2.stop(); } catch (_) {} }, 300);
  }
  // Driving synthwave loop, scheduled ahead.
  const ROOTS = [45, 41, 48, 43]; // A, F, C, G (midi)
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  function schedule() {
    const spb = 60 / 124 / 2; // eighth notes
    while (nextT < ctx.currentTime + 0.25) {
      const bar = Math.floor(step / 8) % 4, s8 = step % 8, root = ROOTS[bar];
      const minor = bar === 0 || bar === 3 ? 3 : 4;
      // bass: driving eighths with octave jumps
      tone(midi(root - 12 + (s8 % 2 ? 12 : 0)), spb * 0.9, 'sawtooth', 0.11, 0, nextT - ctx.currentTime, musicGain);
      // arp
      const arp = [0, minor, 7, 12, 7, minor, 12, 19][s8];
      tone(midi(root + 12 + arp), spb * 0.7, 'square', 0.035, 0, nextT - ctx.currentTime, musicGain);
      // kick + hat
      if (s8 % 2 === 0) tone(110, 0.16, 'sine', 0.35, -70, nextT - ctx.currentTime, musicGain);
      if (s8 % 2 === 1) noise(0.04, 0.05, 7000, 1, nextT - ctx.currentTime, 'highpass');
      if (s8 === 4) noise(0.14, 0.12, 1800, 0.7, nextT - ctx.currentTime, 'bandpass');
      nextT += spb;
      step++;
    }
  }
  function startMusic() {
    if (!ensure() || musicOn) return;
    musicOn = true;
    nextT = ctx.currentTime + 0.05;
    musicTimer = setInterval(schedule, 60);
  }
  function stopMusic() { musicOn = false; clearInterval(musicTimer); musicTimer = null; }
  function setMuted(m) {
    muted = m;
    Portal.setItem('arena-mute', m ? '1' : '0');
    apply();
  }
  function apply() { if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02); }
  Portal.on('audio', apply);                              // the portal's own mute switch always wins
  Portal.on('pause', () => { duck = true; apply(); });    // silent while an ad plays
  Portal.on('resume', () => { duck = false; apply(); });
  // browsers keep audio suspended until the first tap or key
  for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, () => { if (ctx && ctx.state === 'suspended') ctx.resume(); });
  return {
    ensure, tone, noise, engineOn, setEngine, engineOff, startMusic, stopMusic,
    get muted() { return muted; }, setMuted,
    beep: (hi) => tone(hi ? 880 : 440, hi ? 0.5 : 0.22, 'square', 0.16),
    hit: (v = 1) => { noise(0.18, 0.25 * v, 500 + 600 * v); tone(140, 0.15, 'sine', 0.25 * v, -80); },
    boom: () => { noise(0.9, 0.45, 300, 0.5); tone(80, 0.7, 'sine', 0.4, -50); },
    boost: () => { noise(0.6, 0.2, 2400, 0.6, 0, 'bandpass'); tone(300, 0.5, 'sawtooth', 0.08, 600); },
    pick: () => { tone(660, 0.09, 'square', 0.1); tone(990, 0.14, 'square', 0.1, 0, 0.07); },
    win: () => [0, 4, 7, 12, 16].forEach((n, i) => tone(midi(72 + n), 0.3, 'square', 0.12, 0, i * 0.09)),
    lose: () => [7, 3, 0, -5].forEach((n, i) => tone(midi(60 + n), 0.35, 'triangle', 0.15, 0, i * 0.14)),
  };
})();

/* ---------- keyboard + touch input ---------- */
export const keys = new Set();
const blockKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
addEventListener('keydown', (e) => { keys.add(e.code); if (blockKeys.has(e.code)) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
export const down = (...codes) => codes.some((c) => keys.has(c));

// A touch button that holds a virtual key code while pressed.
export function bindTouch(el, code) {
  const on = (e) => { e.preventDefault(); keys.add(code); el.classList.add('down'); Sound.ensure(); };
  const off = () => { keys.delete(code); el.classList.remove('down'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
}
// A virtual joystick; returns live {x, y} in -1..1 (y up = -1, like screen).
export function joystick(el) {
  const knob = el.querySelector('i');
  const st = { x: 0, y: 0, id: null };
  const move = (e) => {
    const r = el.getBoundingClientRect(), rad = r.width / 2;
    let dx = e.clientX - (r.left + rad), dy = e.clientY - (r.top + rad);
    const len = Math.hypot(dx, dy), max = rad * 0.75;
    if (len > max) { dx *= max / len; dy *= max / len; }
    st.x = dx / max; st.y = dy / max;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); st.id = e.pointerId; el.setPointerCapture(e.pointerId); move(e); Sound.ensure(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === st.id) move(e); });
  const end = (e) => { if (e.pointerId !== st.id) return; st.id = null; st.x = st.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  return st;
}

/* ---------- glowing particle pool ---------- */
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,.75)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export class Particles {
  constructor(scene, max = 600, size = 0.9) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.base = new Float32Array(max * 3);
    this.grav = new Float32Array(max);
    this.n = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.PointsMaterial({ size, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -9999;
  }
  emit(p, v, color, life = 0.6, spread = 1, grav = 0) {
    const i = this.n++ % this.max, j = i * 3;
    this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
    this.vel[j] = v.x + (Math.random() - 0.5) * spread;
    this.vel[j + 1] = v.y + (Math.random() - 0.5) * spread;
    this.vel[j + 2] = v.z + (Math.random() - 0.5) * spread;
    const c = color.isColor ? color : new THREE.Color(color);
    this.base[j] = c.r * 2.2; this.base[j + 1] = c.g * 2.2; this.base[j + 2] = c.b * 2.2;
    this.life[i] = life;
    this.grav[i] = grav;
  }
  burst(p, color, count = 30, speed = 10, life = 0.8, grav = 0) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1), s = speed * (0.4 + Math.random() * 0.6);
      _v.set(Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s);
      this.emit(p, _v, color, life * (0.6 + Math.random() * 0.6), 0, grav);
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = -9999; continue; }
      this.life[i] -= dt;
      this.vel[j + 1] -= this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = Math.min(1, this.life[i] * 2.5);
      this.col[j] = this.base[j] * f; this.col[j + 1] = this.base[j + 1] * f; this.col[j + 2] = this.base[j + 2] * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
const _v = new THREE.Vector3();

/* ---------- small helpers ---------- */
export const store = {
  get(k, d) { try { const v = Portal.getItem('arena-' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { Portal.setItem('arena-' + k, JSON.stringify(v)); } catch (_) {} },
};
export function banner(text, small = false) {
  let el = $('banner');
  if (!el) { el = document.createElement('div'); el.id = 'banner'; el.className = 'banner'; document.body.appendChild(el); }
  el.textContent = text;
  el.classList.toggle('small', small);
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
// Canvas gradient sky dome.
export function skyDome(scene, stops, radius = 1500) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  stops.forEach(([t, col]) => gr.addColorStop(t, col));
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10;
  scene.add(m);
  return m;
}
export function starField(scene, n = 1200, r = 1300, minY = 0.05) {
  const p = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, y = minY + Math.random() * (1 - minY), s = Math.sqrt(1 - y * y);
    p[i * 3] = Math.cos(a) * s * r; p[i * 3 + 1] = y * r; p[i * 3 + 2] = Math.sin(a) * s * r;
    const b = 0.5 + Math.random() * 1.2;
    col[i * 3] = b; col[i * 3 + 1] = b; col[i * 3 + 2] = b * (1 + Math.random() * 0.3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, toneMapped: false, transparent: true, opacity: 0.9 }));
  scene.add(pts);
  return pts;
}
// Mute + back buttons wired the same way in every game.
export function wireChrome(onPause) {
  const mute = $('muteBtn');
  const paint = () => { mute.textContent = Sound.muted ? '🔇' : '🔊'; };
  paint();
  mute.addEventListener('click', () => { Sound.ensure(); Sound.setMuted(!Sound.muted); paint(); mute.blur(); });
  const p = $('pauseBtn');
  if (p && onPause) p.addEventListener('click', () => { onPause(); p.blur(); });
}
export function fitRows(rows) {
  return rows.map((r) => `<tr class="${r.me ? 'me' : ''}"><td>${r.place}</td><td>${r.name}</td><td>${r.info}</td></tr>`).join('');
}

/* ---------- first-run coach: shows one control at a time until the player has used it ---------- */
export function coach(id, steps) {
  if (store.get('coach-' + id, false)) return { update() {}, hide() {} };
  const el = document.createElement('div'); el.id = 'coach'; el.hidden = true; document.body.appendChild(el);
  steps = steps.filter((q) => (isTouch ? q.touch : q.keys));
  let i = 0, shown = -1, t = 0, ok = 0;
  return {
    hide() { el.hidden = true; shown = -1; },
    update(dt) {
      const q = steps[i];
      if (!q) return;
      if (q.when && shown !== i && !q.when()) { el.hidden = true; return; }
      if (shown !== i) { shown = i; t = ok = 0; el.hidden = false; el.innerHTML = (isTouch ? `<b>${q.touch}</b>` : q.keys.map((k) => `<kbd>${keyLabel(k)}</kbd>`).join('')) + `<span>${q.text}</span>`; }
      t += dt; if (q.done()) ok += dt;
      if (ok > 0.3 || t > (q.max || 10)) { i++; el.hidden = true; if (i >= steps.length) store.set('coach-' + id, true); }
    },
  };
}
// Show the letter printed on the player's own keyboard (W is Z on French keyboards). Controls use key positions, so they already work.
let layout = null;
const keyLabel = (k) => (layout && /^[A-Z]$/.test(k) && layout.get('Key' + k)?.toUpperCase()) || k;
navigator.keyboard?.getLayoutMap?.().then((m) => { layout = m; document.querySelectorAll('kbd').forEach((k) => { k.textContent = keyLabel(k.textContent); }); }).catch(() => {});
