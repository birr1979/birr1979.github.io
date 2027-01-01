// Road Star sound: recorded CC0 samples (Kenney audio packs, OpenGameArt engine + music; see CREDITS.txt)
// played through the shared Sound buses, so mute, the volume sliders, portal ducking and the
// pause/blur silence all keep working. Any sample that fails to load falls back to the old synth voice.
import { Sound } from '../shared.js';

const FILES = ['click', 'pickup', 'nitro', 'ring', 'count', 'go', 'crash', 'crash2', 'land', 'boom', 'whoosh', 'win', 'lose', 'jet', 'truck'];
const MUSIC_LOOP = 28 * 4 * 60 / 165; // music.mp3 is a 28-bar loop at 165 bpm plus one second of run-out, looped on exact times
const base = new URL('assets/sfx/', document.baseURI).href;
const bufs = {}, raw = {};
const synth = { ...Sound }; // the original voices, kept as fallbacks

function decode(ac, data) {
  return new Promise((res) => { try { const p = ac.decodeAudioData(data, res, () => res(null)); if (p?.catch) p.catch(() => res(null)); } catch { res(null); } });
}
const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
let off = null;
async function load(f) {
  try {
    off ||= OAC ? new OAC(1, 2, 44100) : null;
    const r = await fetch(base + f + '.mp3'); if (!r.ok) return;
    raw[f] = await r.arrayBuffer();
    if (off) { const b = await decode(off, raw[f].slice(0)); if (b) bufs[f] = b; }
  } catch { /* keep the synth voice */ }
}
// Sound effects before the menu (never waiting more than timeoutMs: a slow line gets synth voices for what is late).
export function loadSfx(timeoutMs = 6000) {
  return Promise.race([Promise.all(FILES.map(load)), new Promise((res) => setTimeout(res, timeoutMs))]);
}
// The music comes after the menu is up; it starts by itself if a round is already asking for it.
let musicState = 'idle'; // idle -> loading -> ready | failed
export async function loadMusic() {
  if (musicState !== 'idle') return; musicState = 'loading';
  await load('music');
  musicState = bufs.music || raw.music ? 'ready' : 'failed';
  if (music?.waiting) { music = null; startMusic(); }
}
// Buffers that could not be decoded up front get decoded by the live context on first use.
function buf(name) {
  const ctx = Sound.ctx;
  if (!bufs[name] && raw[name] && ctx && !raw[name].pending) { raw[name].pending = true; decode(ctx, raw[name].slice(0)).then((b) => { if (b) bufs[name] = b; }); }
  return bufs[name];
}
function play(name, vol = 1, rate = 1, dest) {
  const ctx = Sound.ctx, b = buf(name);
  if (!ctx || !b) return false;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol * 0.8;
  s.connect(g).connect(dest || Sound.bus); s.start();
  return true;
}
const vary = () => 0.94 + Math.random() * 0.12;

/* engine: one looping recording per vehicle, pitched and filtered with speed */
let engine = null;
let engineWant = null;
Sound.whenReady(() => { if (engineWant) engineOn(engineWant); if (music?.waiting === 'ctx') { music = null; startMusic(); } });
function engineOn(kind = 'truck') {
  const ctx = Sound.ctx;
  if (!ctx) { engineWant = kind; return; } // before the first tap: starts when the sound is ready
  engineWant = null;
  if (engine) return;
  const b = buf(kind === 'jet' ? 'jet' : 'truck');
  if (!b) return synth.engineOn(kind), (engine = { synth: true });
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = b; src.loop = true; src.loopStart = 0.03; src.loopEnd = b.duration - 0.03;
  f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = 0;
  src.connect(f).connect(g).connect(Sound.bus); src.start(0, 0.03);
  engine = { src, f, g, kind };
}
function setEngine(x, boost = 0) {
  if (!engine) return;
  if (engine.synth) return synth.setEngine(x, boost);
  const t = Sound.ctx.currentTime, e = engine;
  if (e.kind === 'jet') {
    e.src.playbackRate.setTargetAtTime(0.78 + x * 0.5 + boost * 0.18, t, 0.15);
    e.f.frequency.setTargetAtTime(900 + x * 2600 + boost * 2500, t, 0.12);
    e.g.gain.setTargetAtTime((0.55 + x * 0.45 + boost * 0.25) * 0.34, t, 0.12);
  } else {
    e.src.playbackRate.setTargetAtTime(0.62 + x * 1.0 + boost * 0.12, t, 0.12);
    e.f.frequency.setTargetAtTime(700 + x * 2400 + boost * 1200, t, 0.1);
    e.g.gain.setTargetAtTime((0.6 + x * 0.5 + boost * 0.15) * 0.62, t, 0.1);
  }
}
function engineOff() {
  engineWant = null;
  if (!engine) return;
  const e = engine; engine = null;
  if (e.synth) return synth.engineOff();
  e.g.gain.setTargetAtTime(0, Sound.ctx.currentTime, 0.05);
  setTimeout(() => { try { e.src.stop(); } catch { /* already stopped */ } }, 300);
}

/* music: one CC0 loop, resumed where it paused */
let music = null, musicAt = 0;
const MUSIC_GAIN = 2.1; // the shared music bus is set for the quieter synth loop
function startMusic() {
  if (music) return;
  const ctx = Sound.ensure();
  if (!ctx) { music = { waiting: 'ctx' }; return; }
  const b = buf('music');
  if (!b) {
    if (musicState === 'failed') return synth.startMusic(), (music = { synth: true });
    music = { waiting: 'file' }; return; // still loading: starts when it arrives
  }
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = b; s.loop = true; g.gain.value = 0;
  if (b.duration > MUSIC_LOOP) { s.loopStart = 0; s.loopEnd = MUSIC_LOOP; }
  g.gain.setTargetAtTime(MUSIC_GAIN, ctx.currentTime, 0.4);
  s.connect(g).connect(Sound.musicBus || Sound.bus);
  const off = musicAt % (b.duration > MUSIC_LOOP ? MUSIC_LOOP : b.duration); s.start(0, off);
  music = { s, g, t0: ctx.currentTime - off };
}
function stopMusic() {
  if (!music) return;
  const m = music; music = null;
  if (m.waiting) return;
  if (m.synth) return synth.stopMusic();
  const ctx = Sound.ctx; musicAt = ctx.currentTime - m.t0;
  m.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  setTimeout(() => { try { m.s.stop(); } catch { /* fine */ } }, 400);
}

// Pause and blur: stop everything and suspend the audio context, so not even a tail keeps playing.
export function silence(on) {
  const ctx = Sound.ctx; if (!ctx) return;
  if (on) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); } else if (!Sound.hold && ctx.state !== 'running' && navigator.userActivation?.hasBeenActive !== false) ctx.resume().catch(() => {});
}

Object.assign(Sound, {
  engineOn, setEngine, engineOff, startMusic, stopMusic,
  beep: (hi) => play(hi ? 'go' : 'count', hi ? 0.9 : 0.8) || synth.beep(hi),
  hit: (v = 1) => play(v > 0.6 ? 'crash' : 'land', 0.45 + 0.55 * v, vary()) || synth.hit(v),
  crush: () => play('crash2', 1, vary()) || synth.hit(1),
  land: (v = 1) => play('land', 0.5 + 0.5 * v, vary()) || synth.hit(v),
  boom: () => (play('boom', 1) && play('crash2', 0.6, 0.8)) || synth.boom(),
  boost: () => play('whoosh', 0.9, vary()) || synth.boost(),
  pick: () => play('click', 0.8) || synth.pick(),
  pickup: () => play('pickup', 0.75, vary()) || synth.pick(),
  nitroCan: () => play('nitro', 0.8) || synth.pick(),
  ring: () => play('ring', 0.8, 1 + Math.random() * 0.04) || synth.pick(),
  crowd: () => play('ring', 0.5, 1.12) || synth.crowd(),
  win: () => play('win', 0.9) || synth.win(),
  lose: () => play('lose', 0.9) || synth.lose(),
});
