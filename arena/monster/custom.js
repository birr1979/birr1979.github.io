// Truck customization: option lists, saved choices, body artwork.
import * as THREE from 'three';
import { store, onPortal } from '../shared.js';

export const PAINTS = [0xff4a1c, 0xd91e3a, 0xff5fa8, 0x8e44ff, 0x2b3fd6, 0x1fa2ff, 0x16c2b0, 0x53c41a, 0xffc400, 0xf4f4f0, 0x7b8794, 0x17171d];
// The number after a name is how many stars unlock it in the portal version. Everything is open on our own site.
export const OPTIONS = [
  { key: 'color', label: 'Paint', colors: PAINTS },
  { key: 'trim', label: 'Trim and wheels', colors: PAINTS },
  { key: 'art', label: 'Artwork', list: [['none', 'Plain'], ['stripes', 'Stripes'], ['flames', 'Flames'], ['bolt', 'Lightning'], ['tiger', 'Tiger'], ['checker', 'Checkers', 2], ['stars', 'Stars', 4], ['camo', 'Camo', 7]] },
  { key: 'finish', label: 'Finish', list: [['gloss', 'Gloss'], ['matte', 'Matte'], ['metal', 'Metallic', 3], ['neon', 'Neon', 10]] },
  { key: 'hub', label: 'Wheels', list: [['classic', 'Classic'], ['star', 'Star', 1], ['spikes', 'Spikes', 6], ['light', 'Light-up', 11]] },
  { key: 'topper', label: 'Roof', list: [['none', 'Nothing'], ['flag', 'Flag', 1], ['fin', 'Shark fin', 3], ['wing', 'Wing', 5], ['horns', 'Horns', 9], ['crown', 'Crown', 15]] },
  { key: 'glow', label: 'Underglow', colors: [0, 0x22b8ff, 0xff3fa8, 0x3dff6a, 0xffb300, 0x9b5cff], need: 8 },
];
const BASE = [{ art: 'flames' }, { art: 'bolt', trim: 0xf4f4f0 }, { art: 'tiger', trim: 0x17171d }, {}].map((b) => ({ finish: 'gloss', hub: 'classic', topper: 'none', glow: 0, num: '', ...b }));

let opened = store.get('mt-open', []) || [];
const needOf = (o, v) => (o.colors ? (v ? o.need || 0 : 0) : o.list.find((q) => q[0] === v)?.[2] || 0);
export const lockOf = (o, v, stars) => { const n = needOf(o, v); return onPortal && n > stars && !opened.includes(o.key + ':' + (o.colors ? '*' : v)) ? n : 0; };
export function openPart(o, v) { opened = [...opened, o.key + ':' + (o.colors ? '*' : v)]; store.set('mt-open', opened); }
// Names of the parts that become available when the star total goes from a to b.
export const unlockedBetween = (a, b) => (onPortal ? OPTIONS.flatMap((o) => (o.colors ? (o.need > a && o.need <= b ? [o.label] : []) : o.list.filter((q) => q[2] > a && q[2] <= b).map((q) => q[1]))) : []);

let saved = store.get('mt-custom', null) || {};
export const lookFor = (trucks, i) => ({ ...trucks[i], ...BASE[i], ...saved[i] });
export function setCustom(i, change) { saved = { ...saved, [i]: { ...saved[i], ...change } }; store.set('mt-custom', saved); }
export function resetCustom(i) { saved = { ...saved }; delete saved[i]; store.set('mt-custom', saved); }
export function randomCustom(i, stars) {
  const any = (a) => a[Math.floor(Math.random() * a.length)], c = {};
  for (const o of OPTIONS) c[o.key] = any((o.colors || o.list.map((q) => q[0])).filter((v) => !lockOf(o, v, stars)));
  while (c.trim === c.color) c.trim = any(PAINTS);
  c.num = String(1 + Math.floor(Math.random() * 99));
  setCustom(i, c);
}

/* ---------------- body artwork ----------------
   One square canvas: the upper half is the truck seen from above, the lower half from the side.
   Both are drawn in metres with the front of the truck on the left (-2.8). */
const S = 1024, css = (c) => '#' + c.toString(16).padStart(6, '0');
export function artUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const top = Math.abs(n.getY(i)) > 0.6;
    uv.setXY(i, p.getZ(i) / 5.6 + 0.5, top ? 0.75 - (p.getX(i) / 2.2) * 0.25 : (p.getY(i) / 2.1) * 0.5);
  }
  return geo;
}
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }
function star(g, x, y, r) { poly(g, Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, q = k % 2 ? r * 0.42 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; })); }
function flames(g, lo, hi, n, reach) {
  const w = (hi - lo) / n; g.beginPath(); g.moveTo(-3, lo);
  for (let i = 0; i < n; i++) {
    const y = lo + i * w, tip = reach * [0.75, 1, 0.6, 0.9, 0.7][i % 5] - 2.8, m = (tip - 2.2) / 2;
    g.bezierCurveTo(m - 0.4, y - w * 0.1, m + 0.2, y + w * 0.75, tip, y + w * 0.6);
    g.bezierCurveTo(m + 0.3, y + w * 0.95, m - 0.5, y + w * 0.75, -2.2, y + w);
  }
  g.lineTo(-3, hi); g.closePath(); g.fill();
}
function drawArt(g, art, trim, lo, hi, top) {
  const r = rng(top ? 77 : 4242), h = hi - lo;
  g.fillStyle = css(trim);
  if (art === 'stripes') { if (top) for (const s of [-1, 1]) g.fillRect(-3, s * 0.36 - 0.2, 6, 0.4); else g.fillRect(-3, 0.3, 6, 0.1); }
  if (art === 'flames') { const n = top ? 5 : 3; flames(g, lo, hi, n, 4.8); g.fillStyle = trim === 0xffc400 || trim === 0xffd23c ? '#fff6c8' : '#ffe45c'; flames(g, lo, hi, n, 2.9); }
  if (art === 'bolt') {
    const b = (y, s) => poly(g, [[-2.8, y + 0.1 * s], [-0.9, y + 0.24 * s], [-1.1, y + 0.02 * s], [0.9, y + 0.2 * s], [0.7, y - 0.02 * s], [2.8, y + 0.06 * s], [0.4, y - 0.24 * s], [0.6, y - 0.03 * s], [-1.5, y - 0.2 * s], [-1.3, y - 0.01 * s]]);
    if (top) { b(-0.55, 1.4); b(0.55, 1.4); } else b(0.62, 1.7);
  }
  if (art === 'tiger') for (let k = 0; k < 11; k++) { const x = -2.6 + k * 0.52; for (const s of [-1, 1]) { const e = s < 0 ? lo : hi; poly(g, [[x, e], [x + 0.28, e], [x + 0.2 + r() * 0.3, e - s * h * 0.55 * (0.6 + r() * 0.4)]]); } }
  if (art === 'checker') for (let i = 0; i < 14; i++) for (let j = 0; j < 10; j++) if ((i + j) % 2 && (i > 3 || r() < 0.2 + i * 0.22)) g.fillRect(-0.2 + i * 0.24, lo + j * 0.24, 0.24, 0.24);
  if (art === 'stars') for (let k = 0; k < 26; k++) star(g, -2.6 + r() * 5.2, lo + r() * h, 0.1 + r() * 0.2);
  if (art === 'camo') for (let k = 0; k < 46; k++) { g.fillStyle = k % 3 === 0 ? css(trim) : k % 3 === 1 ? 'rgba(0,0,0,.42)' : 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(-2.8 + r() * 5.6, lo + r() * h, 0.15 + r() * 0.4, 0.07 + r() * 0.16, r() * 3, 0, 7); g.fill(); }
}
const cache = new Map();
export function artTexture(look) {
  const key = `${look.color}|${look.trim}|${look.art}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = css(look.color); g.fillRect(0, 0, S, S);
  g.save(); g.beginPath(); g.rect(0, 0, S, S / 2); g.clip(); g.setTransform(S / 5.6, 0, 0, S / 4.4, S / 2, S / 4); drawArt(g, look.art, look.trim, -1.1, 1.1, true); g.restore();
  g.save(); g.beginPath(); g.rect(0, S / 2, S, S / 2); g.clip(); g.setTransform(S / 5.6, 0, 0, -S / 4.2, S / 2, S); drawArt(g, look.art, look.trim, 0.1, 1.15, false); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  cache.set(key, t);
  if (cache.size > 14) { const [k, old] = cache.entries().next().value; old.dispose(); cache.delete(k); } // still usable: it re-uploads if drawn again
  return t;
}
const numCache = new Map();
export function numberTexture(num) {
  if (numCache.has(num)) return numCache.get(num);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#111'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill();
  g.fillStyle = '#111'; g.font = `900 ${num.length > 1 ? 68 : 84}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, 64, 69);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; numCache.set(num, t); return t;
}
