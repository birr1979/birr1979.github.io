// Road Star art: CC0 low-poly models (Kenney Car Kit, Nature Kit, Racing Kit; see CREDITS.txt).
// Every model is baked into ONE geometry + ONE material so it costs a single draw call (or one InstancedMesh).
// If anything fails to load, ART.ok stays false for that model and the game keeps its own primitive shapes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ART = {};
const base = new URL('assets/models/', document.baseURI).href;

// Colours re-tuned so the nature kit sits in the desert palette (linear RGB, as glTF stores them).
const RECOLOR = {
  leafsGreen: [0.13, 0.42, 0.16], // cactus / palm leaves: warm desert green
  grass: [0.55, 0.42, 0.2],       // scrub on rock tops
  dirt: [0.72, 0.3, 0.14],        // canyon rock
  woodBark: [0.5, 0.28, 0.14],
  red: [0.9, 0.2, 0.06],          // racing kit accents -> the game's orange
  glass: [0.06, 0.16, 0.3],
  White: [0.66, 0.7, 0.76],       // Volt Star pearl
  Windows: [0.02, 0.05, 0.09],
  Headlights: [1, 0.92, 0.75],
  TailLights: [0.9, 0.05, 0.04],
};

// name: [file, how to normalise]. fit: 'len' = length along z, 'h' = height, 'unit' = largest side 1.
const LIST = {
  sedan: ['sedan', { fit: 'len', v: 4.4, car: true }],
  taxi: ['taxi', { fit: 'len', v: 4.4, car: true }],
  suv: ['suv', { fit: 'len', v: 4.5, car: true }],
  van: ['van', { fit: 'len', v: 4.7, car: true }],
  hatch: ['hatchback-sports', { fit: 'len', v: 4.2, car: true }],
  bus: ['delivery', { fit: 'box', v: [2.9, 3.4, 10], car: true }],
  coupe: ['volt-coupe', { fit: 'len', v: 5.1, parts: true, front: 'Headlights', paint: 'White' }], // Quaternius sports car: the Volt Star body
  cactusTall: ['cactus_tall', { fit: 'h', v: 1 }],
  cactusShort: ['cactus_short', { fit: 'h', v: 1 }],
  rockA: ['rock_largeA', { fit: 'unit' }], rockB: ['rock_largeB', { fit: 'unit' }], rockC: ['rock_largeC', { fit: 'unit' }],
  pebbleA: ['rock_smallA', { fit: 'unit' }], pebbleB: ['rock_smallB', { fit: 'unit' }],
  spireA: ['rock_tallA', { fit: 'foot' }], spireB: ['rock_tallB', { fit: 'foot' }], spireC: ['rock_tallC', { fit: 'foot' }], spireD: ['rock_tallD', { fit: 'foot' }],
  palm: ['tree_palmTall', { fit: 'h', v: 1 }], palmBend: ['tree_palmBend', { fit: 'h', v: 1 }],
  lamp: ['lightPostModern', { fit: 'h', v: 1 }],
  tent: ['tent', { fit: 'raw' }],
  gantry: ['overheadLights', { fit: 'raw' }],
  tower: ['bannerTowerRed', { fit: 'h', v: 1 }],
  pylon: ['pylon', { fit: 'h', v: 1 }],
};

const _box = new THREE.Box3(), _v = new THREE.Vector3();
let texCanvas = null, carMat = null;
function texelColor(tex, u, v) {
  const img = tex.image;
  if (!texCanvas) { texCanvas = document.createElement('canvas'); texCanvas.width = img.width; texCanvas.height = img.height; texCanvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0); }
  const x = Math.min(img.width - 1, Math.floor(u * img.width)), y = Math.min(img.height - 1, Math.floor((tex.flipY ? 1 - v : v) * img.height));
  const d = texCanvas.getContext('2d').getImageData(x, y, 1, 1).data;
  return (d[0] << 16) | (d[1] << 8) | d[2];
}
// Most used paint swatch of a mesh: its body colour.
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function mainSwatch(geo, tex) {
  const uv = geo.attributes.uv, pos = geo.attributes.position, tally = new Map();
  for (let i = 0; i + 2 < uv.count; i += 3) { // area-weighted, colourful swatches only (skip tyres, glass, chrome)
    const c = texelColor(tex, (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3, (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3);
    const r = c >> 16, g = (c >> 8) & 255, bl = c & 255;
    if (Math.max(r, g, bl) - Math.min(r, g, bl) < 50) continue;
    _a.fromBufferAttribute(pos, i); _b.fromBufferAttribute(pos, i + 1).sub(_a); _c.fromBufferAttribute(pos, i + 2).sub(_a);
    tally.set(c, (tally.get(c) || 0) + _b.cross(_c).length());
  }
  const best = [...tally.entries()].sort((x, y) => y[1] - x[1])[0];
  return best ? best[0] : 0x888888;
}

function bake(root, opt) {
  root.updateMatrixWorld(true);
  const geos = [], parts = [];
  let map = null, mat0 = null, frontZ = null;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const m = o.material;
    if (m.map) { map = m.map; mat0 = m; }
    if (!opt.car) { // flat-colour kit: material colour -> vertex colour
      const c = RECOLOR[m.name] || [m.color.r, m.color.g, m.color.b], n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set(c, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.deleteAttribute('uv');
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const ng = g.index ? g.toNonIndexed() : g;
    if (opt.front && m.name === opt.front) { ng.computeBoundingBox(); frontZ = ng.boundingBox.getCenter(_v).z; }
    geos.push(ng); parts.push({ name: o.name || o.parent?.name || '', geo: ng });
  });
  // orient (car kit faces +z, the game faces -z) and normalise size, base on the ground
  const all = mergeGeometries(geos, false);
  all.computeBoundingBox(); _box.copy(all.boundingBox);
  const size = _box.getSize(new THREE.Vector3()), ctr = _box.getCenter(new THREE.Vector3());
  let sx = 1, sy = 1, sz = 1;
  if (opt.fit === 'len') sx = sy = sz = opt.v / size.z;
  else if (opt.fit === 'h') sx = sy = sz = opt.v / size.y;
  else if (opt.fit === 'unit') sx = sy = sz = 1 / Math.max(size.x, size.y, size.z);
  else if (opt.fit === 'foot') { sx = sz = 2 / Math.max(size.x, size.z); sy = 1 / size.y; }
  else if (opt.fit === 'box') { sx = opt.v[0] / size.x; sy = opt.v[1] / size.y; sz = opt.v[2] / size.z; }
  const xf = new THREE.Matrix4().makeScale(sx, sy, sz).multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -_box.min.y, -ctr.z));
  if (opt.car || (frontZ != null && frontZ > ctr.z)) xf.premultiply(new THREE.Matrix4().makeRotationY(Math.PI)); // the game drives towards -z
  const done = (g) => { g.applyMatrix4(xf); g.computeBoundingBox(); g.computeBoundingSphere(); return g; };
  const material = opt.car
    ? (carMat ||= new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0.15 }))
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true });
  if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
  const out = { mat: material, map, mat0 };
  if (opt.parts) { // player car: body + separate wheels that can spin and fold
    const body = [], wheels = [];
    const raw = []; // wheel pieces (tyre, rim...) grouped by where they sit, then merged into one wheel each
    const addWheel = (geo) => { geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3()); const w = raw.find((q) => q.c.distanceTo(c) < 0.5); w ? w.g.push(geo) : raw.push({ c, g: [geo] }); };
    for (const p of parts) {
      if (/wheel/i.test(p.name)) {
        p.geo.applyMatrix4(xf); p.geo.computeBoundingBox();
        const bb = p.geo.boundingBox;
        if (bb.min.x < -0.2 && bb.max.x > 0.2) for (const side of [-1, 1]) addWheel(splitX(p.geo, side)); // one mesh for both rear wheels
        else addWheel(p.geo);
      } else body.push(p.geo);
    }
    for (const w of raw) { const geo = w.g.length > 1 ? mergeGeometries(w.g, false) : w.g[0]; geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3()); geo.translate(-c.x, -c.y, -c.z); geo.computeBoundingBox(); wheels.push({ pos: c, geo }); }
    out.geo = done(mergeGeometries(body, false)); out.wheels = wheels;
    if (map) out.paint = mainSwatch(out.geo, map);
  } else {
    out.geo = done(all);
    if (map) out.paint = mainSwatch(out.geo, map);
  }
  out.size = out.geo.boundingBox.getSize(new THREE.Vector3());
  return out;
}

// Triangles of a non-indexed geometry on one side of x = 0.
function splitX(geo, side) {
  const out = new THREE.BufferGeometry(), keep = [], pos = geo.attributes.position;
  for (let i = 0; i + 2 < pos.count; i += 3) if (Math.sign(pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) === side) keep.push(i, i + 1, i + 2);
  for (const [k, a] of Object.entries(geo.attributes)) { const arr = new Float32Array(keep.length * a.itemSize); keep.forEach((v, j) => { for (let c = 0; c < a.itemSize; c++) arr[j * a.itemSize + c] = a.array[v * a.itemSize + c]; }); out.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize)); }
  return out;
}
// Player paint: a copy of the colour atlas with the body swatch (and its shades) swapped for pearl white.
export function repaint(entry, rgb = [236, 242, 248]) {
  const img = entry.map.image, c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data, pr = (entry.paint >> 16) & 255, pg = (entry.paint >> 8) & 255, pb = entry.paint & 255;
  const hue = (r, gg, b) => { const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx === mn) return -1; const h = mx === r ? (gg - b) / (mx - mn) : mx === gg ? 2 + (b - r) / (mx - mn) : 4 + (r - gg) / (mx - mn); return ((h * 60) + 360) % 360; };
  const h0 = hue(pr, pg, pb), l0 = Math.max(pr, pg, pb);
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], gg = p[i + 1], b = p[i + 2], h = hue(r, gg, b), mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    if (h < 0 || mx - mn < 60) continue;
    const dh = Math.min(Math.abs(h - h0), 360 - Math.abs(h - h0));
    if (dh > 14) continue;
    const k = mx / l0;
    p[i] = Math.min(255, rgb[0] * k); p[i + 1] = Math.min(255, rgb[1] * k); p[i + 2] = Math.min(255, rgb[2] * k);
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = entry.map.flipY; t.magFilter = entry.map.magFilter; t.minFilter = entry.map.minFilter; t.anisotropy = 4;
  return t;
}

export function loadModels(timeoutMs = 12000) {
  const loader = new GLTFLoader();
  const jobs = Object.entries(LIST).map(([key, [file, opt]]) => loader.loadAsync(base + file + '.glb')
    .then((gltf) => { ART[key] = bake(gltf.scene, opt); })
    .catch((e) => { console.warn('Road Star: model failed, using built-in shape:', file, e?.message || e); }));
  return Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, timeoutMs))]);
}
export const has = (...k) => k.every((n) => ART[n]);
