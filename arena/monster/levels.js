// Sky Rush ladder: 20 levels over the same canyon. Each route is grown from a fixed seed, so every player flies the same
// rings. The generator only makes turns the Volt Star can fly (radius >= rmin, climb <= slope) and keeps the line off
// the runway, inside the canyon walls and away from itself.

// name, theme, rings, gap (m between rings), rmin (tightest turn radius, m), hy (height above ground, m), slope (max climb),
// scale (ring size), arches (rings under a rock arch), chains (runs of boost rings), moves (sliding rings), amp (slide, m)
export const LEVELS = [
  { name: 'First Flight', theme: 'day', seed: 3, rings: 15, gap: 118, rmin: 170, hy: [16, 22], slope: 0.1, scale: 1.45, tip: 'steer' },
  { name: 'Up and Over', theme: 'day', seed: 7, rings: 16, gap: 112, rmin: 160, hy: [14, 44], slope: 0.2, scale: 1.35, arches: 1, tip: 'climb' },
  { name: 'Boost Line', theme: 'dusk', seed: 12, rings: 17, gap: 112, rmin: 150, hy: [16, 34], slope: 0.18, scale: 1.3, chains: [4], tip: 'boost' },
  { name: 'Spire Run', theme: 'day', classic: true, cut: 10, rings: 14, scale: 1, tip: 'spires' },
  { name: 'Grand Tour', theme: 'dusk', seed: 21, rings: 26, gap: 104, rmin: 150, hy: [14, 50], slope: 0.24, scale: 1.15, arches: 1, chains: [4], showcase: true, tip: 'arch' },
  { name: 'Under the Arch', theme: 'day', seed: 33, rings: 18, gap: 100, rmin: 140, hy: [14, 40], slope: 0.24, scale: 1.12, arches: 3 },
  { name: 'Twist Canyon', theme: 'day', seed: 41, rings: 20, gap: 96, rmin: 115, hy: [16, 56], slope: 0.28, scale: 1.06 },
  { name: 'Sunset Slalom', theme: 'dusk', seed: 57, rings: 20, gap: 98, rmin: 110, hy: [14, 44], slope: 0.26, scale: 1.05, moves: 4, amp: 6, tip: 'move' },
  { name: 'Night Lights', theme: 'night', seed: 63, rings: 20, gap: 104, rmin: 130, hy: [16, 42], slope: 0.24, scale: 1.1, chains: [3], tip: 'night' },
  { name: 'Thunder Loop', theme: 'day', seed: 75, rings: 28, gap: 98, rmin: 110, hy: [12, 60], slope: 0.3, scale: 1.02, arches: 2, chains: [4], moves: 3, amp: 6, showcase: true },
  { name: 'Bridge Run', theme: 'day', seed: 88, rings: 22, gap: 96, rmin: 105, hy: [12, 40], slope: 0.28, scale: 1.0, arches: 4 },
  { name: 'Dune Dive', theme: 'dusk', seed: 94, rings: 22, gap: 96, rmin: 105, hy: [12, 66], slope: 0.34, scale: 1.0, moves: 4, amp: 7 },
  { name: 'Midnight Chain', theme: 'night', seed: 101, rings: 22, gap: 104, rmin: 115, hy: [14, 48], slope: 0.28, scale: 1.0, chains: [4, 4] },
  { name: 'Needle Eye', theme: 'day', seed: 117, rings: 24, gap: 94, rmin: 100, hy: [14, 50], slope: 0.3, scale: 0.92, moves: 5, amp: 7 },
  { name: 'Starlight Tour', theme: 'night', seed: 125, rings: 30, gap: 98, rmin: 100, hy: [12, 60], slope: 0.3, scale: 0.98, arches: 2, chains: [4], moves: 4, amp: 7, showcase: true },
  { name: 'Red Rock Rush', theme: 'dusk', seed: 139, rings: 24, gap: 94, rmin: 95, hy: [12, 54], slope: 0.32, scale: 0.92, arches: 3, moves: 4, amp: 7 },
  { name: 'Switchback', theme: 'day', seed: 146, rings: 26, gap: 92, rmin: 90, hy: [14, 60], slope: 0.34, scale: 0.9, moves: 5, amp: 8 },
  { name: 'Moonrise', theme: 'night', seed: 158, rings: 26, gap: 96, rmin: 95, hy: [12, 56], slope: 0.32, scale: 0.9, arches: 2, chains: [3, 3], moves: 3, amp: 7 },
  { name: 'Last Light', theme: 'dusk', seed: 163, rings: 26, gap: 92, rmin: 88, hy: [12, 64], slope: 0.34, scale: 0.88, arches: 3, moves: 6, amp: 8 },
  { name: 'Road Star Finale', theme: 'night', seed: 177, rings: 34, gap: 94, rmin: 90, hy: [12, 66], slope: 0.34, scale: 0.92, arches: 3, chains: [4, 4], moves: 6, amp: 8, showcase: true, finale: true },
];
LEVELS.forEach((L, i) => { L.n = i + 1; });

// Autopilot time (s) on each route, measured at 30, 60 and 144 fps (within 1.2% of each other): the par for the stars.
// 1 star: finish the level. 2 stars: within 25% (+3 s) of par. 3 stars: within 10% (+1.5 s) of par and every ring
// (the first three levels get 15% + 2 s).
const PAR = [30.5, 30.9, 31.1, 21.2, 43.7, 31.0, 32.8, 34.4, 34.3, 44.7, 36.4, 37.2, 36.0, 39.7, 48.9, 39.7, 42.4, 41.0, 43.1, 52.3];
export const STAR_TIMES = PAR.map((p, i) => [Math.round(p * 1.25 + 3), Math.round(i < 3 ? p * 1.15 + 2 : p * 1.1 + 1.5)]);

export function rng(seed) { // mulberry32: small, fast, same numbers on every browser
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const DS = 4, BOUND = 305, START = { x: 0, z: 300 };
// The xz line: arcs and straights, each checked against the walls, the runway and the line flown so far.
function walk(L, R, len) {
  const kmax = 1 / L.rmin, kmin = Math.min(kmax, 1 / 600);
  const pts = [{ x: START.x, z: START.z, h: 0 }];
  const ok = (x, z, s, i0) => {
    if (Math.abs(x) > BOUND || Math.abs(z) > BOUND + (s < 140 ? 60 : 0)) return Infinity * -1;
    let near = Infinity;
    for (let j = 0, e = Math.min(pts.length, i0 - 36); j < e; j += 2) { const q = pts[j]; near = Math.min(near, Math.hypot(q.x - x, q.z - z)); }
    return near;
  };
  while (pts.length * DS < len) {
    const last = pts[pts.length - 1], s = pts.length * DS;
    let best = null, bestScore = -Infinity;
    const tries = s < 100 ? 1 : 40;
    for (let t = 0; t < tries; t++) {
      const k = s < 100 ? 0 : t >= tries - 2 ? (t % 2 ? 1 : -1) * kmax * 0.97 : R() < 0.18 ? 0 : (R() < 0.5 ? -1 : 1) * (kmin + (kmax - kmin) * Math.pow(R(), 0.8)); // the last two tries: full lock either way
      const segLen = s < 100 ? 100 : 60 + R() * 130, n = Math.round(segLen / DS), seg = [];
      let { x, z, h } = last, worst = Infinity;
      for (let i = 0; i < n; i++) {
        h += k * DS; x -= Math.sin(h) * DS; z -= Math.cos(h) * DS;
        const d = ok(x, z, s + i * DS, pts.length + i); worst = Math.min(worst, d); if (d < 0) break;
        seg.push({ x, z, h });
      }
      // look ahead: the end is a trap unless a full-lock turn one way or the other still fits between the walls
      const fits = (sd) => { const cx = x + Math.cos(h) * L.rmin * sd, cz = z - Math.sin(h) * L.rmin * sd; return Math.abs(cx) + L.rmin < BOUND - 8 && Math.abs(cz) + L.rmin < BOUND - 8 ; };
      const trap = s > 100 && !fits(1) && !fits(-1);
      const score = seg.length < n ? -1e6 + seg.length : (trap ? -1000 : 0) + Math.min(worst, 90) + R() * 8;
      if (score > bestScore) { bestScore = score; best = seg; }
      if (score > 80) break;
    }
    if (bestScore < -500) return null; // boxed in by the walls: try another seed (crossing the old line is allowed, just not preferred)
    pts.push(...best);
  }
  return pts;
}

// Heights along the line: wander between the level's bands, dip under arches, never steeper than the level allows.
function heights(L, R, pts, ground, lows) {
  const n = pts.length, g = pts.map((p) => ground(p.x, p.z)), gs = new Float32Array(n), y = new Float32Array(n), floor = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let j = Math.max(0, i - 10); j <= Math.min(n - 1, i + 10); j++) { a += g[j]; c++; } gs[i] = a / c; }
  let i = 0, c0 = 6, c1 = L.hy[0] + R() * (L.hy[1] - L.hy[0]), step = 30;
  for (let s = 0; s < n; s++) {
    if (s - i >= step) { i = s; c0 = c1; c1 = L.hy[0] + R() * (L.hy[1] - L.hy[0]); step = Math.round((70 + R() * 90) / DS); }
    const u = (s - i) / step, e = u * u * (3 - 2 * u);
    y[s] = gs[s] + c0 + (c1 - c0) * e;
  }
  for (let s = 0; s < n; s++) { // the dip under each arch
    for (const lo of lows) { const d = Math.abs(s - lo.i) * DS; if (d < 140) { const w = d < 24 ? 1 : 1 - (d - 24) / 116, t = w * w * (3 - 2 * w); y[s] = y[s] * (1 - t) + (gs[s] + lo.clear) * t; } }
    floor[s] = g[s] + 11;
  }
  const rise = L.slope * DS;
  for (let s = 0; s < n; s++) y[s] = Math.max(y[s], floor[s]);
  for (let s = 1; s < n; s++) y[s] = Math.max(y[s], y[s - 1] - rise);
  for (let s = n - 2; s >= 0; s--) y[s] = Math.max(y[s], y[s + 1] - rise);
  for (let s = 1; s < n; s++) y[s] = Math.min(y[s], y[s - 1] + rise * 1.6); // rises follow the ground but not too steeply
  for (let s = 0; s < n; s++) y[s] = Math.min(150, Math.max(y[s], floor[s]));
  // light smoothing so the climb never kinks
  const out = new Float32Array(n);
  for (let s = 0; s < n; s++) { let a = 0, c = 0; for (let j = Math.max(0, s - 4); j <= Math.min(n - 1, s + 4); j++) { a += y[j]; c++; } out[s] = Math.max(a / c, floor[s]); }
  return out;
}

// Pick k ring numbers spread over the middle of the route.
const spread = (k, rings, from, R, taken) => {
  const out = [];
  for (let j = 0; j < k; j++) {
    let i = Math.round(from + ((j + 0.5) / k) * (rings - from - 2) + (R() - 0.5) * 2);
    while (taken.has(i) || taken.has(i - 1) || taken.has(i + 1)) i++;
    if (i < rings - 1) { out.push(i); taken.add(i); }
  }
  return out;
};

// Returns rings [{x, y, z, tx, ty, tz, boost, arch, move: {ax, ay, w, ph}}] and the line (for keeping rocks away).
export function buildRoute(L, ground) {
  const first = 70;
  for (let attempt = 0; attempt < 60; attempt++) {
    const R = rng(L.seed * 977 + attempt * 7919 + 1);
    const len = first + (L.rings - 1) * L.gap + 60;
    const pts = walk(L, R, len);
    if (!pts) continue;
    const taken = new Set([0]), ringI = (k) => Math.round((first + k * L.gap) / DS);
    const arches = spread(L.arches || 0, L.rings, 3, R, taken);
    const chainStarts = (L.chains || []).map((c, j, a) => { let i = Math.round(3 + ((j + 0.5) / a.length) * (L.rings - 4 - c)); while ([...Array(c + 2).keys()].some((q) => taken.has(i + q - 1))) i++; for (let q = 0; q < c; q++) taken.add(i + q); return [i, c]; });
    const moves = spread(L.moves || 0, L.rings, 4, R, taken);
    const size = 7 * L.scale;
    const lows = arches.map((k) => ({ i: ringI(k), clear: size + 4 }));
    const y = heights(L, R, pts, ground, lows);
    const rings = [];
    for (let k = 0; k < L.rings; k++) {
      const i = Math.min(ringI(k), pts.length - 2), a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)], p = pts[i];
      const tx = b.x - a.x, tz = b.z - a.z, ty = y[Math.min(pts.length - 1, i + 2)] - y[Math.max(0, i - 2)], tl = Math.hypot(tx, ty, tz);
      const r = { x: p.x, y: y[i], z: p.z, tx: tx / tl, ty: ty / tl, tz: tz / tl, boost: false, arch: arches.includes(k), move: null };
      const ch = chainStarts.find(([s, c]) => k >= s && k < s + c); if (ch) r.boost = true;
      if (moves.includes(k)) r.move = { ax: (L.amp || 6) * (R() < 0.5 ? 1 : -1), ay: R() < 0.4 ? (L.amp || 6) * 0.5 : 0, w: 0.8 + R() * 0.5, ph: R() * 6.28 };
      // lift the ring clear of the ground under its whole disc (and its slide)
      const rx = tz / Math.hypot(tx, tz), rz = -tx / Math.hypot(tx, tz), reach = size * 1.2 + Math.abs(r.move?.ax || 0);
      let gmax = -1e9; for (const o of [-1, -0.5, 0, 0.5, 1]) gmax = Math.max(gmax, ground(p.x + rx * reach * o, p.z + rz * reach * o));
      r.y = Math.max(r.y, gmax + size + (r.arch ? 3 : 7) + Math.abs(r.move?.ay || 0));
      rings.push(r);
    }
    // two rings must never sit close together (other than neighbours): the next ring has to be obvious
    if (rings.some((a, i) => rings.some((b, j) => j > i + 1 && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 48))) continue;
    return { rings, line: pts.map((p, i) => ({ x: p.x, y: y[i], z: p.z })), attempt };
  }
  throw new Error('Sky Rush: no route for level ' + L.n);
}

// Volt Star colours, unlocked by ladder stars.
export const SKINS = [
  { name: 'Pearl', color: 0xf2f5fa, trim: 0x19d3ff, paint: [0.66, 0.7, 0.76], need: 0 },
  { name: 'Sunburst', color: 0xffb21f, trim: 0xff5a1f, paint: [0.95, 0.56, 0.12], need: 10 },
  { name: 'Lime Volt', color: 0x8be21c, trim: 0xd6ff3a, paint: [0.38, 0.72, 0.12], need: 20 },
  { name: 'Crimson', color: 0xd6203a, trim: 0xffd23c, paint: [0.72, 0.1, 0.16], need: 30 },
  { name: 'Ultraviolet', color: 0x7a3cff, trim: 0xff4fd8, paint: [0.36, 0.2, 0.82], need: 40 },
  { name: 'Midnight', color: 0x1d2a44, trim: 0x2ef2ff, paint: [0.1, 0.14, 0.24], need: 50 },
  { name: 'Gold Star', color: 0xffd23c, trim: 0xffffff, paint: [0.9, 0.7, 0.2], need: 60 },
];
