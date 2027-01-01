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

/* ---------- saved settings ---------- */
const readJSON = (k, d) => { try { return { ...d, ...JSON.parse(Portal.getItem(k) || '{}') }; } catch (_) { return d; } };
export const settings = readJSON('arena-settings', { music: 0.8, sfx: 1, gfx: 'auto' });
const saveSettings = () => Portal.setItem('arena-settings', JSON.stringify(settings));
// Full-screen message for problems the player can act on.
function trouble(text) {
  let el = $('load');
  if (!el) { el = document.createElement('div'); el.id = 'load'; document.body.appendChild(el); }
  el.innerHTML = `<p>${text}</p><button class="btn" onclick="location.reload()">Reload</button>`;
}

/* ---------- renderer with optional bloom and automatic quality drop ---------- */
export function setupRenderer(canvas, scene, camera, opts = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' }); } catch (e) { trouble('This game needs 3D graphics (WebGL).<br>Turn on hardware acceleration in your browser settings, then reload.'); throw e; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); trouble('The graphics stopped working.<br>Your progress is saved.'); });
  const fullPr = Math.min(devicePixelRatio || 1, isTouch ? 1.5 : 2);
  let pr = fullPr;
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
    if (settings.gfx !== 'auto' || stage >= 5 || good >= 12 || dt <= 0) return;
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
  // 'low' turns the extras off, 'high' keeps them on, 'auto' adapts to the device.
  function setQuality(q) {
    const low = q === 'low';
    stage = good = slow = 0; warm = 120;
    if (low) { composer = bloom = null; } else if (wantBloom && !composer) buildComposer();
    pr = low ? Math.min(1, fullPr) : fullPr; renderer.setPixelRatio(pr); resize();
    low ? opts.onLow?.() : opts.onHigh?.();
  }
  if (settings.gfx === 'low') queueMicrotask(() => setQuality('low'));
  return {
    setQuality, renderer,
    get bloom() { return bloom; }, get stage() { return stage; },
    render(dt) { perf(dt); composer ? composer.render() : renderer.render(scene, camera); },
    resize,
  };
}

/* ---------- synth audio (no files) ---------- */
export const Sound = (() => {
  let ctx = null, master = null, musicGain = null, fx = null, engine = null, musicTimer = null, step = 0, nextT = 0;
  let muted = Portal.getItem('arena-mute') === '1', duck = false;
  // hold: set by a game while its pause screen is up, so no tap (e.g. on the pause screen itself) and no tab return
  // brings the sound back before Resume. gestured: no audio context is made before the player's first tap or key
  // (browsers refuse it and log a warning).
  let hold = false, gestured = false;
  const activated = () => gestured || navigator.userActivation?.hasBeenActive === true;
  const ready = [];
  let musicWant = false, engineWant = null; // asked for before the first tap: started as soon as the sound is ready
  const level = () => (muted || duck || Portal.siteMuted ? 0 : 0.55);
  let musicOn = false;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !activated()) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = level();
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.4 * settings.music;
      musicGain.connect(master);
      fx = ctx.createGain(); fx.gain.value = settings.sfx; fx.connect(master);
      if (hold) ctx.suspend().catch(() => {});
      queueMicrotask(() => { if (musicWant) startMusic(); if (engineWant) engineOn(engineWant); ready.splice(0).forEach((f) => { try { f(); } catch (e) { console.warn(e); } }); });
    }
    if (ctx.state !== 'running' && !hold) ctx.resume().catch(() => {});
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
    o.connect(g).connect(dest || fx);
    o.start(t);
    o.stop(t + d + 0.03);
  }
  let noiseBuf = null;
  function noise(d, v = 0.25, freq = 900, q = 0.8, when = 0, type = 'lowpass', dest) {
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
    s.connect(f).connect(g).connect(dest || fx);
    s.start(t, Math.random() * 0.5);
    s.stop(t + d + 0.05);
  }
  // Continuous engine / whoosh voice controlled by 0..1
  // Big V8 for the monster trucks: a loop of uneven combustion thumps, sped up with the revs, driven
  // through a soft clipper and a lowpass, plus a turbo whine for nitro.
  let v8Buf = null;
  function v8() {
    if (!v8Buf) {
      const sr = ctx.sampleRate, n = sr; v8Buf = ctx.createBuffer(1, n, sr);
      const a = v8Buf.getChannelData(0), fires = 40, gaps = [1.1, 0.88, 1.05, 0.95, 1.12, 0.9, 1.0, 1.0]; // cross-plane burble
      let t = 0, k = 0; const span = n / fires;
      while (t < n - 1) {
        const amp = 0.65 + Math.random() * 0.35, f1 = 95 + Math.random() * 30, start = Math.floor(t);
        for (let i = 0; i < span * 1.6 && start + i < n; i++) { const s = i / sr; a[start + i] += amp * Math.exp(-s * 38) * (Math.sin(2 * Math.PI * f1 * s) + 0.5 * Math.sin(2 * Math.PI * f1 * 2.03 * s)) + amp * 0.12 * (Math.random() * 2 - 1) * Math.exp(-s * 90); }
        t += span * gaps[k++ % 8];
      }
      for (let i = 0; i < 400; i++) { a[n - 400 + i] *= 1 - i / 400; a[i] *= i / 400; } // seamless loop
    }
    const src = ctx.createBufferSource(); src.buffer = v8Buf; src.loop = true;
    const sh = ctx.createWaveShaper(), curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.6); }
    sh.curve = curve;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 1.2;
    const g = ctx.createGain(); g.gain.value = 0;
    const tw = ctx.createOscillator(), tg = ctx.createGain(); tw.type = 'sine'; tw.frequency.value = 1800; tg.gain.value = 0;
    src.connect(sh).connect(f).connect(g).connect(fx); tw.connect(tg).connect(fx);
    src.start(); tw.start();
    engine = { src, f, g, tw, tg, kind: 'truck', o1: src, o2: tw };
  }
  function engineOn(kind = 'car') {
    if (!ctx) { engineWant = kind; return; }
    engineWant = null;
    if (engine) return;
    if (kind === 'truck') return v8();
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = kind === 'car' ? 'square' : 'sawtooth';
    o1.frequency.value = 60; o2.frequency.value = 61;
    f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 3;
    g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g).connect(fx);
    o1.start(); o2.start();
    engine = { o1, o2, f, g, kind };
  }
  function setEngine(x, boost = 0) {
    if (!engine) return;
    const t = ctx.currentTime;
    if (engine.kind === 'truck') {
      engine.src.playbackRate.setTargetAtTime(0.75 + x * 2.6 + boost * 0.35, t, 0.12);
      engine.f.frequency.setTargetAtTime(320 + x * 1300 + boost * 600, t, 0.1);
      engine.g.gain.setTargetAtTime(0.1 + x * 0.075 + boost * 0.025, t, 0.1);
      engine.tw.frequency.setTargetAtTime(1500 + x * 2200, t, 0.2);
      engine.tg.gain.setTargetAtTime(boost * 0.03, t, 0.15);
      return;
    }
    const base = engine.kind === 'car' ? 55 + x * 170 : 90 + x * 260;
    engine.o1.frequency.setTargetAtTime(base, t, 0.06);
    engine.o2.frequency.setTargetAtTime(base * 1.502, t, 0.06);
    engine.f.frequency.setTargetAtTime(400 + x * 1800 + boost * 1500, t, 0.08);
    engine.g.gain.setTargetAtTime(0.05 + x * 0.06 + boost * 0.03, t, 0.1);
  }
  function engineOff() {
    engineWant = null;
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
      if (s8 % 2 === 1) noise(0.04, 0.15, 7000, 1, nextT - ctx.currentTime, 'highpass', musicGain);
      if (s8 === 4) noise(0.14, 0.36, 1800, 0.7, nextT - ctx.currentTime, 'bandpass', musicGain);
      nextT += spb;
      step++;
    }
  }
  function startMusic() {
    if (!ensure()) { musicWant = true; return; }
    musicWant = false;
    if (musicOn) return;
    musicOn = true;
    nextT = ctx.currentTime + 0.05;
    musicTimer = setInterval(schedule, 60);
  }
  function stopMusic() { musicWant = false; musicOn = false; clearInterval(musicTimer); musicTimer = null; }
  function setMuted(m) {
    muted = m;
    Portal.setItem('arena-mute', m ? '1' : '0');
    apply();
  }
  function apply() { if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02); }
  Portal.on('audio', apply);                              // the portal's own mute switch always wins
  Portal.on('pause', () => { duck = true; apply(); });    // silent while an ad plays
  Portal.on('resume', () => { duck = false; apply(); });
  // Browsers keep audio off until the first tap or key. iPhone needs more: the context must be made or resumed
  // inside the tap (touchend counts, pointerdown may not), a sound must start in that tap, it comes back
  // 'interrupted' after a call or app switch, and Web Audio stays silent on the ring/silent switch unless
  // the audio session is 'playback' (Safari 16.4+). Capture phase, so a game that stops the event still unlocks.
  let unlocked = false;
  const unlock = () => {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
    gestured = true;
    if (!ctx) ensure();
    if (!ctx) return;
    if (ctx.state !== 'running' && !hold) ctx.resume().catch(() => {});
    if (!unlocked) {
      unlocked = true;
      try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch { /* fine */ }
    }
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click']) addEventListener(ev, (e) => { if (e.isTrusted) unlock(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running' && unlocked && !hold) ctx.resume().catch(() => {}); });
  return {
    ensure, tone, noise, engineOn, setEngine, engineOff, startMusic, stopMusic,
    get muted() { return muted; }, setMuted,
    // Pause screens: setHold(true) suspends the sound and keeps it off until setHold(false) (Resume).
    get hold() { return hold; },
    setHold(on) { hold = !!on; if (!ctx) return; if (hold) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); } else if (activated() && ctx.state !== 'running') ctx.resume().catch(() => {}); },
    // Runs once the audio context exists (after the first tap or key), e.g. to start music for a game that began without one.
    whenReady(f) { if (ctx) f(); else ready.push(f); },
    get ctx() { return ctx; }, get bus() { return fx; }, get musicBus() { return musicGain; },   // for games that build their own sound graphs
    volumes() { if (ctx) { musicGain.gain.setTargetAtTime(0.4 * settings.music, ctx.currentTime, 0.03); fx.gain.setTargetAtTime(settings.sfx, ctx.currentTime, 0.03); } },
    crowd: (v = 1) => { // a crowd shouting "whoa": many voices gliding up then down, through vowel formants, plus a little breath
      if (!ctx) return;
      const t = ctx.currentTime, out = ctx.createGain(); out.gain.value = 1.4 * v;
      for (const [fq, q, k] of [[700, 5, 1], [1150, 6, 0.7], [2600, 8, 0.25]]) { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = k; out.connect(f).connect(g).connect(fx); }
      for (let i = 0; i < 12; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain(), d = 0.9 + Math.random() * 0.8, w = Math.random() * 0.15;
        const f0 = (i % 3 ? 150 : 240) * (0.85 + Math.random() * 0.4);
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t + w); o.frequency.linearRampToValueAtTime(f0 * 1.35, t + w + 0.3); o.frequency.linearRampToValueAtTime(f0 * 0.95, t + w + d);
        vib.frequency.value = 5 + Math.random() * 2; vg.gain.value = f0 * 0.025; vib.connect(vg).connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t + w); g.gain.exponentialRampToValueAtTime(0.05, t + w + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + w + d);
        o.connect(g).connect(out); o.start(t + w); vib.start(t + w); o.stop(t + w + d + 0.05); vib.stop(t + w + d + 0.05);
      }
      noise(1.2, 0.05 * v, 1300, 0.7, 0, 'bandpass');
    },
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
const pad = new Set();
export const down = (...codes) => codes.some((c) => keys.has(c) || pad.has(c));
addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });

/* Gamepad: stick or d-pad steers, right trigger gas, left trigger or B brake, A nitro/drift (and "yes" in menus), Y reset, Start pause. */
let padOld = [];
const tap = (code) => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code })); };
function readPad() {
  requestAnimationFrame(readPad);
  const p = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
  if (!p) { if (pad.size) pad.clear(); return; }
  const b = p.buttons.map((q) => q.pressed || q.value > 0.3), x = p.axes[0] || 0, hit = (i) => b[i] && !padOld[i];
  const set = (c, on) => (on ? pad.add(c) : pad.delete(c));
  set('ArrowLeft', x < -0.3 || b[14]); set('ArrowRight', x > 0.3 || b[15]); set('ArrowUp', b[7]); set('ArrowDown', b[6] || b[1]);
  const menu = [...document.querySelectorAll('.screen')].find((q) => !q.hidden);
  set('Space', b[0] && !menu);
  if (hit(0) && menu) { Sound.ensure(); menu.querySelector('.btns .btn')?.click(); }
  if (hit(3)) tap('KeyR');
  if (hit(9)) tap('KeyP');
  padOld = b;
}
if (navigator.getGamepads) try { navigator.getGamepads(); requestAnimationFrame(readPad); } catch (_) { /* not allowed in this frame */ }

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
// Line icons drawn the same way (emoji and text glyphs render differently on every system).
const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  home: svg('<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/>'),
  pause: svg('<path d="M9 5.5v13M15 5.5v13"/>'),
  sound: svg('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  muted: svg('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
};
export function wireChrome(onPause) {
  const mute = $('muteBtn');
  document.querySelectorAll('.icons a.ic').forEach((a) => { a.innerHTML = ICONS.home; });
  if ($('pauseBtn')) $('pauseBtn').innerHTML = ICONS.pause;
  const paint = () => { mute.innerHTML = Sound.muted ? ICONS.muted : ICONS.sound; mute.setAttribute('aria-label', Sound.muted ? 'Sound off' : 'Sound on'); };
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

/* ---------- settings window: opened by any element with data-settings ---------- */
export function wireSettings(gfx) {
  const el = document.createElement('div'); el.className = 'screen'; el.id = 'settings'; el.hidden = true;
  const bar = (k, name) => `<label class="slide"><span>${name}</span><input type="range" min="0" max="1" step="0.05" value="${settings[k]}" data-v="${k}" aria-label="${name}"></label>`;
  el.innerHTML = `<div class="card" style="width:min(430px,100%)"><h2 class="title" style="font-size:38px">Settings</h2>${bar('music', 'Music')}${bar('sfx', 'Sound effects')}
    <div class="lbl">Graphics</div><div class="row" id="gfxOpts">${[['auto', 'Auto', 'fits your device'], ['high', 'High', 'all effects'], ['low', 'Low', 'fastest']].map(([v, n, d]) => `<button class="opt" data-q="${v}">${n}<small>${d}</small></button>`).join('')}</div>
    <div class="btns"><button class="btn" id="setDone">Done</button></div></div>`;
  document.body.appendChild(el);
  const paint = () => el.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === settings.gfx));
  paint();
  el.addEventListener('input', (e) => { const k = e.target.dataset.v; if (!k) return; settings[k] = +e.target.value; Sound.ensure(); Sound.volumes(); saveSettings(); });
  el.addEventListener('change', (e) => { if (e.target.dataset.v === 'sfx') Sound.pick(); });
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (!b) return; settings.gfx = b.dataset.q; saveSettings(); gfx.setQuality(settings.gfx); paint(); });
  $('setDone').addEventListener('click', () => { el.hidden = true; });
  document.querySelectorAll('[data-settings]').forEach((b) => b.addEventListener('click', () => { el.hidden = false; b.blur(); }));
}

/* ---------- daily goal: one per calendar day, with a streak and bonus stars ---------- */
export function dailyGoal(id, goals) {
  const today = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  const read = () => store.get(id + '-daily', null) || { day: 0, streak: 0, total: 0 };
  return {
    get goal() { return goals[today() % goals.length]; },
    get done() { return read().day === today(); },
    get streak() { const q = read(); return q.day >= today() - 1 ? q.streak : 0; },
    get bonus() { return read().total; },
    // Give it the round that just ended; returns true when that completes today's goal.
    check(round) {
      if (this.done || !this.goal.test(round)) return false;
      store.set(id + '-daily', { day: today(), streak: this.streak + 1, total: this.bonus + 1 });
      return true;
    },
    // The line for the results card: just done, done earlier today, or what is still to do.
    result(justDone) {
      const n = this.streak;
      return justDone ? `📅 Daily goal done! +1 bonus ★ · 🔥 ${n} day streak · new goal tomorrow`
        : this.done ? `✅ Today's goal is done${n > 1 ? ` · 🔥 ${n} days` : ''} · come back tomorrow for a new one` : `📅 Today: ${this.goal.text} (+1 ★)`;
    },
    html() { const n = this.streak; return `<b>📅 Today</b><span>${this.goal.text}</span><i>${this.done ? '✅ Done' : '+1 ★'}${n > 0 ? ` · 🔥 ${n} day${n > 1 ? 's' : ''}` : ''}</i>`; },
  };
}
// Count a results-screen button down and press it, so the results card is not a place to stop. Any tap or key on the
// screen stops the count; nothing counts while the tab is hidden or the game frame has lost focus. Returns a function that cancels the count.
export function autoNext(btn, secs = 8) {
  const screen = btn.closest('.screen'), base = btn.textContent;
  const own = getComputedStyle(btn).backgroundImage; // keep the button's own colours under the progress fill
  let left = secs, t = 0;
  const paint = () => { btn.textContent = `${base} (${left})`; btn.style.backgroundImage = `linear-gradient(90deg, rgba(255,255,255,.3) ${(secs - left) / secs * 100}%, transparent 0)` + (own && own !== 'none' ? ', ' + own : ''); };
  const stop = (e) => {
    if (e && e.target === btn) return;
    clearInterval(t); btn.textContent = base; btn.style.backgroundImage = '';
    screen?.removeEventListener('pointerdown', stop, true); removeEventListener('keydown', stop, true);
  };
  paint();
  t = setInterval(() => {
    if (screen?.hidden) return stop();
    // hold the count while the page is hidden, the frame has lost focus (portal rule: nothing starts while the
    // player is away) or a pause screen or the sound hold is up; it carries on once the player is back
    if (document.hidden || !document.hasFocus() || Sound.hold || document.querySelector('#pause:not([hidden])')) return;
    if (--left <= 0) { stop(); btn.click(); } else paint();
  }, 1000);
  screen?.addEventListener('pointerdown', stop, true); addEventListener('keydown', stop, true);
  return stop;
}
export function popText(text) {
  let box = $('pop');
  if (!box) { box = document.createElement('div'); box.id = 'pop'; document.body.appendChild(box); }
  if (box.firstChild && box.firstChild.textContent === text) return; // same message still showing: don't stack a copy
  const d = document.createElement('div'); d.textContent = text; box.prepend(d);
  setTimeout(() => d.remove(), 1400); while (box.children.length > 2) box.lastChild.remove();
}
