// Spot Kick Cup 3D: a penalty shootout tournament under floodlights, with 3D players and slow-motion replays.
import * as THREE from 'three';
import {
  $, clamp, lerp, damp, rand, setupRenderer, Sound, Particles, store, banner, wireChrome, keys, down, Portal, onPortal, isTouch,
  wireSettings, dailyGoal, popText, autoNext, skyDome,
} from '../shared.js';

/* ---------------- rules and data ---------------- */
const HW = 3.66, GH = 2.44, SPOT = 11, BR = 0.11, DEPTH = 2;      // goal half width, height, spot distance, ball radius, net depth (metres)
const gx = (u) => u * HW, gy = (v) => Math.max(BR, v * GH);
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t;
const randn = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;
const TEAMS = [
  ['Brazil', '#f7d417', '#1d4fbf'], ['Argentina', '#75aadb', '#1b1b2a'], ['France', '#1f3a93', '#ffffff'], ['England', '#ffffff', '#1b2a5a'],
  ['Spain', '#c8102e', '#1f2d6b'], ['Germany', '#f2f2f2', '#111111'], ['Portugal', '#a50021', '#0a6b3a'], ['Netherlands', '#ff7a00', '#ffffff'],
  ['Italy', '#1f5fbf', '#ffffff'], ['Ethiopia', '#078930', '#fcdd09'], ['Morocco', '#c1272d', '#006233'], ['Japan', '#0b1f5c', '#ffffff'],
  ['USA', '#ffffff', '#0a3161'], ['Mexico', '#006847', '#ffffff'], ['Nigeria', '#008751', '#ffffff'], ['Korea', '#cd2e3a', '#0047a0'],
].map(([name, c1, c2], i) => ({ name, c1, c2, gk: ['#16d4ff', '#c6ff2e', '#ff4fd8', '#ff8a00', '#9b6bff', '#00e0a4', '#ffd400', '#ff3355'][i % 8] }));
const ROUNDS = [{ name: 'Round of 16', k: 0.18 }, { name: 'Quarter-final', k: 0.36 }, { name: 'Semi-final', k: 0.54 }, { name: 'Final', k: 0.72 }];
const SKIN = ['#f1c7a5', '#e0b08a', '#c68e66', '#9c6644', '#6e452c', '#4a2e1e'];
const HAIR = ['#14100e', '#2b1a10', '#4a2c16', '#7a4e26', '#c9a25a', '#0b0b0b'];

// Saved progress (the old 2D game's totals carry over on our own site).
const stats = store.get('sk-stats', null) || (() => {
  let old = {}; try { old = JSON.parse(localStorage.getItem('spotkick:v1')) || {}; } catch (_) { /* none */ }
  return { cups: old.cups || 0, goals: old.goals || 0, saves: old.saves || 0, team: old.team || 'Brazil', played: 0 };
})();
const saveStats = () => store.set('sk-stats', stats);
const daily = dailyGoal('sk', [
  { text: 'Score 4 penalties in one shootout', test: (q) => q.goals >= 4 },
  { text: 'Save 2 penalties in one match', test: (q) => q.saves >= 2 },
  { text: 'Win a match without missing a kick', test: (q) => q.won && q.misses === 0 },
  { text: 'Reach the semi-final', test: (q) => q.won && q.round >= 1 },
  { text: 'Score in a top corner', test: (q) => q.corner > 0 },
  { text: 'Win the cup', test: (q) => q.champ },
]);

/* ---------------- scene ---------------- */
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 700);
let low = false;
const gfx = setupRenderer($('c'), scene, camera, { exposure: 1.05, bloomStrength: 0.5, bloomRadius: 0.35, bloomThreshold: 0.92, onLow: () => setLow(true), onHigh: () => setLow(false) });
const R = gfx.renderer;
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
scene.environmentIntensity = 0.3;
scene.fog = new THREE.Fog(0x08101e, 70, 190);
skyDome(scene, [[0, '#03050c'], [0.42, '#0b1530'], [0.5, '#1d2c4c'], [0.56, '#0a1222'], [1, '#05070d']], 450);
const parts = new Particles(scene, 900, 0.22);
const aniso = Math.min(8, R.capabilities.getMaxAnisotropy());

scene.add(new THREE.HemisphereLight(0xa8bcff, 0x1d3a1d, 0.7));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.position.set(14, 32, 26); sun.target.position.set(0, 0, 6);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 15, bottom: -15, near: 10, far: 90 });
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xc8d8ff, 0.9);
fill.position.set(-18, 26, -14); scene.add(fill);

function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
const std = (color, rough = 0.7, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const shadowAll = (o, cast = true, recv = true) => o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } });

/* pitch: mown stripes, lines, spot */
const pitchTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#2f7d32'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#287229'; g.fillRect(0, h / 2, w, h / 2);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '200,255,150'},${Math.random() * 0.07})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
}, [12, 22]);
const pitch = new THREE.Mesh(new THREE.PlaneGeometry(132, 132), std(0xffffff, 0.92, 0, { map: pitchTex }));
pitch.rotation.x = -Math.PI / 2; pitch.position.set(0, 0, 50); pitch.receiveShadow = true; scene.add(pitch);
const lineMat = std(0xc9cec6, 0.95);
function line(x0, z0, x1, z1, w = 0.12) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), lineMat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(x1 - x0, z1 - z0) * -1;
  m.position.set((x0 + x1) / 2, 0.006, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m);
}
line(-34, 0, 34, 0); line(-34, 0, -34, 66); line(34, 0, 34, 66);
line(-20.16, 0, -20.16, 16.5); line(20.16, 0, 20.16, 16.5); line(-20.16, 16.5, 20.16, 16.5);
line(-9.16, 0, -9.16, 5.5); line(9.16, 0, 9.16, 5.5); line(-9.16, 5.5, 9.16, 5.5);
{
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), lineMat); spot.rotation.x = -Math.PI / 2; spot.position.set(0, 0.007, SPOT); scene.add(spot);
  const a = Math.asin(5.5 / 9.15);
  const arc = new THREE.Mesh(new THREE.RingGeometry(9.09, 9.21, 48, 1, Math.PI + a, Math.PI - 2 * a), lineMat);
  arc.rotation.x = -Math.PI / 2; arc.position.set(0, 0.006, SPOT); scene.add(arc);
  for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.02, 16, 1, sx > 0 ? Math.PI : Math.PI * 1.5, Math.PI / 2), lineMat); c.rotation.x = -Math.PI / 2; c.position.set(sx * 34, 0.006, 0); scene.add(c); }
}

/* goal: posts, bar, net that bulges where the ball hits it */
const goal = new THREE.Group(); scene.add(goal);
{
  const white = std(0xffffff, 0.3, 0.1);
  const postG = new THREE.CylinderGeometry(0.06, 0.06, GH + 0.06, 16);
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(postG, white); p.position.set(sx * (HW + 0.06), (GH + 0.06) / 2, 0); goal.add(p); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2 * HW + 0.24, 16), white); bar.rotation.z = Math.PI / 2; bar.position.set(0, GH + 0.06, 0); goal.add(bar);
  const grey = std(0x9aa0a6, 0.5, 0.4), rod = new THREE.CylinderGeometry(0.025, 0.025, 1, 8);
  const addRod = (a, b) => { const m = new THREE.Mesh(rod, grey); m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.y = a.distanceTo(b); m.lookAt(b); m.rotateX(Math.PI / 2); goal.add(m); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const sx of [-1, 1]) { addRod(V(sx * (HW + 0.06), GH + 0.06, 0), V(sx * (HW + 0.06), GH * 0.9, -DEPTH)); addRod(V(sx * (HW + 0.06), 0, -DEPTH), V(sx * (HW + 0.06), GH * 0.9, -DEPTH)); addRod(V(sx * (HW + 0.06), 0.02, 0), V(sx * (HW + 0.06), 0.02, -DEPTH)); }
  addRod(V(-HW - 0.06, 0.02, -DEPTH), V(HW + 0.06, 0.02, -DEPTH));
  shadowAll(goal, true, false);
}
const netTex = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); });
netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
const netMat = (rx, ry) => { const t = netTex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: 0xd4d8dc, transparent: true, opacity: 0.85, alphaTest: 0.04, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }); };
const backGeo = new THREE.PlaneGeometry(2 * HW + 0.12, GH * 0.9, 36, 12);
const backNet = new THREE.Mesh(backGeo, netMat(52, 16)); backNet.position.set(0, GH * 0.45, -DEPTH); goal.add(backNet);
const backBase = backGeo.attributes.position.array.slice();
{
  const top = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW + 0.12, Math.hypot(DEPTH, GH * 0.1)), netMat(52, 14));
  top.position.set(0, GH * 0.95 + 0.03, -DEPTH / 2); top.rotation.x = -Math.PI / 2 + Math.atan2(GH * 0.1, DEPTH); goal.add(top);
  for (const sx of [-1, 1]) {
    const sg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -DEPTH), new THREE.Vector3(0, GH * 0.9, -DEPTH), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, GH * 0.9, -DEPTH), new THREE.Vector3(0, GH + 0.06, 0)]);
    sg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1.1], 2)); sg.computeVertexNormals();
    const side = new THREE.Mesh(sg, netMat(14, 17)); side.position.x = sx * (HW + 0.06); goal.add(side);
  }
}
function bulgeNet(b) { // push the back net out around the ball when it is behind the goal line
  const pos = backGeo.attributes.position, a = pos.array;
  const push = b && Math.abs(b.x) < HW + 0.3 && b.y < GH ? Math.max(0, -DEPTH + BR - b.z) : 0;
  if (!push && !backNet.userData.bent) return;
  for (let i = 0; i < pos.count; i++) {
    const x = backBase[i * 3], y = backBase[i * 3 + 1] + GH * 0.45;
    a[i * 3 + 2] = push ? -push * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / 0.45) : 0;
  }
  pos.needsUpdate = true; backNet.userData.bent = push > 0;
}

/* stadium: stands with a crowd, LED boards, floodlights */
const crowdUni = { uTime: { value: 0 }, uCheer: { value: 0 } };
function bobMat(mat) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, crowdUni);
    sh.vertexShader = 'uniform float uTime; uniform float uCheer;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
      transformed.y += 0.03 * sin(uTime * 2.0 + ph * 30.0) + uCheer * step(0.25, ph) * abs(sin(uTime * (6.0 + ph * 5.0) + ph * 20.0)) * 0.32;`);
  };
  return mat;
}
const crowd = (() => {
  const body = new THREE.CylinderGeometry(0.17, 0.21, 0.62, 6, 1, true).translate(0, 0.31, 0);
  const head = new THREE.IcosahedronGeometry(0.125, 0).translate(0, 0.76, 0);
  const bodyMat = bobMat(new THREE.MeshLambertMaterial({ color: 0xa8a8a8 })), headMat = bobMat(new THREE.MeshLambertMaterial({ color: 0xb0b0b0 }));
  const stands = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), c = new THREE.Color();
  const stand = (cx, cz, width, rotY, rows) => {
    const grp = new THREE.Group(); grp.position.set(cx, 0, cz); grp.rotation.y = rotY; scene.add(grp);
    const concrete = std(0x2a3140, 0.9), seat = std(0x1d3f7a, 0.7), spots = [];
    for (let r = 0; r < rows; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(width, 0.55, 0.95), r % 2 ? concrete : seat);
      step.position.set(0, 0.6 + r * 0.55, -r * 0.95); step.receiveShadow = true; grp.add(step);
      for (let x = -width / 2 + 0.4; x < width / 2 - 0.3; x += 0.68) if (Math.random() < 0.88) spots.push(new THREE.Vector3(x + rand(-0.1, 0.1), 0.88 + r * 0.55, -r * 0.95 + 0.1));
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 2, 0.4, rows * 0.95 + 4), std(0x10151f, 0.8)); roof.position.set(0, rows * 0.55 + 6, -rows * 0.95 / 2 + 1); grp.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(width, rows * 0.55 + 6, 0.5), concrete); back.position.set(0, (rows * 0.55 + 6) / 2, -rows * 0.95 - 0.4); grp.add(back);
    grp.updateMatrixWorld(true); grp.getWorldQuaternion(q);
    for (let i = spots.length - 1; i > 0; i--) { const k = (Math.random() * (i + 1)) | 0; [spots[i], spots[k]] = [spots[k], spots[i]]; } // shuffled, so a lower count thins evenly
    const bodies = new THREE.InstancedMesh(body, bodyMat, spots.length), heads = new THREE.InstancedMesh(head, headMat, spots.length);
    spots.forEach((sp, i) => {
      m.compose(sp.clone().applyMatrix4(grp.matrixWorld), q, sc.setScalar(rand(0.9, 1.08))); bodies.setMatrixAt(i, m); heads.setMatrixAt(i, m);
      heads.setColorAt(i, c.set(SKIN[(Math.random() * SKIN.length) | 0])); bodies.setColorAt(i, c.set('#888'));
    });
    for (const im of [bodies, heads]) { im.computeBoundingSphere(); im.boundingSphere.radius += 1; scene.add(im); }
    stands.push({ spots, bodies, heads });
  };
  stand(0, -8, 74, 0, 20);           // behind the goal
  stand(0, 70, 74, Math.PI, 16);     // far end
  stand(-40, 31, 72, Math.PI / 2, 18);
  stand(40, 31, 72, -Math.PI / 2, 18);
  return {
    full: stands.reduce((n, st) => n + st.spots.length, 0),
    colors(a, b) { // the two teams' fans, plus neutrals
      for (const st of stands) {
        st.spots.forEach((sp, i) => {
          const r = Math.random();
          st.bodies.setColorAt(i, c.set(r < 0.15 ? ['#ddd', '#333', '#6a6f7a', '#b02020'][(Math.random() * 4) | 0] : (sp.x < 0 ? (r < 0.6 ? a.c1 : a.c2) : (r < 0.6 ? b.c1 : b.c2))));
        });
        st.bodies.instanceColor.needsUpdate = true;
      }
    },
    setCount(f) { for (const st of stands) st.bodies.count = st.heads.count = Math.floor(st.spots.length * f); },
  };
})();
const ledTex = canvasTex(1024, 64, (g, w, h) => {
  const items = [['SPOT KICK CUP', '#43f08a'], ['⚽ PENALTY NIGHT', '#ffd23d'], ['NEVER GIVE UP', '#7fd4ff'], ['SPOT KICK CUP', '#ff6ad5']];
  g.fillStyle = '#02060c'; g.fillRect(0, 0, w, h); g.font = '900 38px system-ui'; g.textBaseline = 'middle';
  items.forEach(([t, col], i) => { g.fillStyle = col; g.fillText(t, i * 256 + 14, h / 2 + 2, 230); });
}, [3, 1]);
const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false, color: 0xbbbbbb });
for (const [x, z, w, ry] of [[0, -4.6, 44, 0], [-23.5, 8, 26, Math.PI / 2], [23.5, 8, 26, -Math.PI / 2]]) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.15), [std(0x111111), std(0x111111), std(0x111111), std(0x111111), ledMat, std(0x111111)]);
  b.position.set(x, 0.45, z); b.rotation.y = ry; b.castShadow = true; scene.add(b);
}
for (const [x, z] of [[-44, -10], [44, -10], [-44, 72], [44, 72]]) {
  const t = new THREE.Group(); t.position.set(x, 0, z); t.lookAt(0, 0, 30); scene.add(t);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 34, 8), std(0x30343c, 0.6, 0.5)); pole.position.y = 17; t.add(pole);
  const head = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 0.6), std(0x1a1d22, 0.5, 0.4)); head.position.set(0, 35, 0.4); head.rotation.x = -0.35; t.add(head);
  const lamps = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff6e0).multiplyScalar(3), toneMapped: false, fog: false }));
  lamps.position.set(0, 35, 0.72); lamps.rotation.x = -0.35; t.add(lamps);
}

/* ball */
const ballTex = canvasTex(512, 256, (g, w, h) => {
  const img = g.createImageData(w, h), d = img.data, phi = (1 + Math.sqrt(5)) / 2;
  const vs = [[-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((q) => q / l); });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const lo = (x / w) * Math.PI * 2, la = (y / h) * Math.PI, dx = Math.sin(la) * Math.cos(lo), dy = Math.cos(la), dz = Math.sin(la) * Math.sin(lo);
    let best = -1; for (const v of vs) best = Math.max(best, v[0] * dx + v[1] * dy + v[2] * dz);
    const k = (y * w + x) * 4, black = best > 0.935, seam = !black && best > 0.92;
    const c = black ? 22 : seam ? 150 : 246; d[k] = c; d[k + 1] = c; d[k + 2] = black ? 30 : c; d[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
});
const ball = new THREE.Mesh(new THREE.SphereGeometry(BR, 28, 20), std(0xe6e6e6, 0.5, 0, { map: ballTex }));
ball.castShadow = true; scene.add(ball);

/* aim marker, predicted path, dive zone */
const glow = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, toneMapped: false, depthWrite: false });
const aimMark = new THREE.Group(); scene.add(aimMark);
aimMark.add(new THREE.Mesh(new THREE.RingGeometry(0.17, 0.23, 32), glow(0xffffff, 0.95)), new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), glow(0xffd23d)));
aimMark.position.z = 0.05;
const pathDots = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), glow(0xffffff, 0.55)); scene.add(m); return m; });
const zone = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(2 * HW - 0.2, GH - 0.15)), new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, dashSize: 0.25, gapSize: 0.18, toneMapped: false }));
zone.computeLineDistances(); zone.position.set(0, GH / 2, 0.08); scene.add(zone);
const diveMark = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 32), glow(0x43f08a, 0.9)); diveMark.position.z = 0.09; scene.add(diveMark);

/* ---------------- 3D people ---------------- */
// A jointed figure about 1.85 m tall, facing +z. Joints are groups; the meshes hang off them.
function makePerson(keeper) {
  const mat = { shirt: std('#fff', 0.75), shorts: std('#fff', 0.7), socks: std('#fff', 0.8), skin: std('#d9a37f', 0.55), hair: std('#222', 0.95), boot: std('#141414', 0.35, 0.2), glove: std('#fff', 0.6), eye: std('#120c0a', 0.3) };
  const G = () => new THREE.Group();
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const seg = (r0, r1, len, n = 12) => new THREE.CylinderGeometry(r0, r1, len, n).translate(0, -len / 2, 0);
  const root = G(), hips = G(); root.add(hips);
  add(hips, new THREE.CylinderGeometry(0.16, 0.17, 0.22, 14).scale(1, 1, 0.72), mat.shorts, 0, -0.03, 0);
  const spine = G(); spine.position.y = 0.06; hips.add(spine);
  add(spine, new THREE.CylinderGeometry(0.205, 0.155, 0.5, 16).translate(0, 0.25, 0).scale(1, 1, 0.6), mat.shirt);
  add(spine, new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.32, 0.6), mat.shirt, 0, 0.5, 0);
  const numTex = canvasTex(128, 128, () => {}), num = add(spine, new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshStandardMaterial({ map: numTex, transparent: true, roughness: 0.8 }), 0, 0.3, -0.118);
  num.rotation.y = Math.PI;
  const neck = G(); neck.position.y = 0.5; spine.add(neck);
  add(neck, new THREE.CylinderGeometry(0.048, 0.055, 0.1, 10).translate(0, 0.05, 0), mat.skin);
  const head = G(); head.position.y = 0.08; neck.add(head);
  add(head, new THREE.SphereGeometry(0.108, 24, 16).scale(0.9, 1.1, 1), mat.skin, 0, 0.12, 0);
  const hair = add(head, new THREE.SphereGeometry(0.115, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.92, 1.05, 1.04), mat.hair, 0, 0.14, -0.012);
  hair.rotation.x = -0.32;
  add(head, new THREE.SphereGeometry(0.02, 8, 6).scale(0.8, 1, 1.2), mat.skin, 0, 0.11, 0.1);
  for (const sx of [-1, 1]) { add(head, new THREE.SphereGeometry(0.014, 8, 6), mat.eye, sx * 0.037, 0.14, 0.092); add(head, new THREE.SphereGeometry(0.024, 8, 6).scale(0.5, 1, 0.8), mat.skin, sx * 0.098, 0.125, 0); }
  const arm = (sx) => {
    const sh = G(); sh.position.set(sx * 0.215, 0.44, 0); spine.add(sh);
    add(sh, new THREE.SphereGeometry(0.068, 12, 8), mat.shirt);
    add(sh, seg(0.05, 0.043, 0.29), keeper ? mat.shirt : mat.skin);
    add(sh, seg(0.064, 0.058, 0.14), mat.shirt);
    const el = G(); el.position.y = -0.29; sh.add(el);
    add(el, seg(0.042, 0.033, 0.26), keeper ? mat.shirt : mat.skin);
    add(el, new THREE.SphereGeometry(keeper ? 0.058 : 0.042, 10, 8).scale(0.75, 1.25, 0.5), keeper ? mat.glove : mat.skin, 0, -0.3, 0);
    return [sh, el];
  };
  const leg = (sx) => {
    const hp = G(); hp.position.set(sx * 0.095, -0.05, 0); hips.add(hp);
    add(hp, seg(0.084, 0.06, 0.44), mat.skin);
    add(hp, seg(0.097, 0.09, 0.2), mat.shorts);
    const kn = G(); kn.position.y = -0.44; hp.add(kn);
    add(kn, new THREE.SphereGeometry(0.06, 10, 8), mat.skin);
    add(kn, seg(0.064, 0.042, 0.42), mat.socks);
    const an = G(); an.position.y = -0.42; kn.add(an);
    add(an, new THREE.SphereGeometry(0.055, 12, 8).scale(0.85, 0.62, 2.0), mat.boot, 0, -0.03, 0.045);
    return [hp, kn, an];
  };
  const [shL, elL] = arm(1), [shR, elR] = arm(-1), [hipL, kneeL, ankL] = leg(1), [hipR, kneeR, ankR] = leg(-1);
  shadowAll(root, true, false);
  num.castShadow = false;
  scene.add(root);
  return {
    root, hips, spine, neck, head, shL, elL, shR, elR, hipL, kneeL, ankL, hipR, kneeR, ankR, mat,
    dress(team, n, skin, hairC) {
      const gk = keeper;
      mat.shirt.color.set(gk ? team.gk : team.c1).multiplyScalar(0.84); mat.shorts.color.set(gk ? '#151a22' : team.c2).multiplyScalar(0.84); mat.socks.color.set(gk ? team.gk : team.c1).multiplyScalar(0.84); // floodlit whites would glow
      mat.skin.color.set(skin); mat.hair.color.set(hairC); mat.glove.color.set(gk ? '#f4f4f4' : skin);
      const g = numTex.image.getContext('2d'); g.clearRect(0, 0, 128, 128);
      g.font = '900 96px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6;
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.fillStyle = gk ? '#111' : (team.c2.toLowerCase() === team.c1.toLowerCase() ? '#111' : team.c2);
      g.strokeText(String(n), 64, 70); g.fillText(String(n), 64, 70); numTex.needsUpdate = true;
    },
  };
}
const BASE = { y: 0, lean: 0.04, twist: 0, side: 0, hy: 0, hp: 0, laF: 0.05, laO: 0.12, laE: 0.2, raF: 0.05, raO: 0.12, raE: 0.2, llF: 0, llO: 0.03, llK: 0.05, rlF: 0, rlO: 0.03, rlK: 0.05, roll: 0 };
const P = (o) => ({ ...BASE, ...o });
function mix(a, b, t) { const o = {}; for (const k in BASE) o[k] = lerp(a[k], b[k], t); o.air = t < 0.5 ? a.air : b.air; return o; }
const legH = (f, k) => 0.05 + 0.44 * Math.cos(f) + 0.42 * Math.cos(f - k) + 0.065;
// Hips height that keeps the lower foot on the grass.
const grounded = (p, bob = 0) => { p.y = Math.max(legH(p.llF, p.llK), legH(p.rlF, p.rlK)) + bob; return p; };
function setPose(m, p) {
  m.hips.position.y = p.y; m.hips.rotation.set(0, 0, p.roll);
  m.spine.rotation.set(p.lean, p.twist, p.side);
  m.head.rotation.set(p.hp, p.hy, 0);
  m.shL.rotation.set(-p.laF, 0, p.laO); m.elL.rotation.x = -p.laE;
  m.shR.rotation.set(-p.raF, 0, -p.raO); m.elR.rotation.x = -p.raE;
  m.hipL.rotation.set(-p.llF, 0, p.llO); m.kneeL.rotation.x = p.llK; m.ankL.rotation.x = -0.25 * p.llK + 0.1;
  m.hipR.rotation.set(-p.rlF, 0, -p.rlO); m.kneeR.rotation.x = p.rlK; m.ankR.rotation.x = -0.25 * p.rlK + 0.1;
}
const stand = (t, ph = 0) => grounded(P({ lean: 0.03 + 0.01 * Math.sin(t * 1.7 + ph), laE: 0.25, raE: 0.25, laO: 0.14, raO: 0.14 }));
const runPose = (ph, amt = 1) => {
  const s = Math.sin(ph), c = Math.cos(ph);
  return grounded(P({ lean: 0.2, llF: 0.75 * s * amt + 0.1, rlF: -0.75 * s * amt + 0.1, llK: 0.15 + 1.3 * Math.max(0, c) ** 1.4 * amt, rlK: 0.15 + 1.3 * Math.max(0, -c) ** 1.4 * amt,
    laF: -0.65 * s * amt, raF: 0.65 * s * amt, laE: 1.3, raE: 1.3, laO: 0.2, raO: 0.2, twist: 0.15 * s * amt }), 0.03 * Math.abs(c) * amt);
};
const kickPose = (s) => { // s 0..1, foot meets the ball at 0.5
  const a = s < 0.5 ? easeIn(s / 0.5) : ease((s - 0.5) / 0.5);
  return grounded(P({
    rlF: s < 0.5 ? lerp(-0.85, 0.4, a) : lerp(0.4, 1.45, a), rlK: s < 0.5 ? lerp(1.7, 0.15, a) : lerp(0.15, 0.35, a),
    llF: 0.2, llK: 0.35, lean: s < 0.5 ? 0.18 : lerp(0.18, -0.12, a), side: -0.12, twist: s < 0.5 ? lerp(0.35, 0, a) : lerp(0, -0.3, a),
    laO: 1.25, laF: 0.35, laE: 0.3, raO: 0.45, raF: -0.5, raE: 0.4,
  }));
};
const cheerPose = (t) => { const j = Math.abs(Math.sin(t * 6.5)); return grounded(P({ laO: 2.75, raO: 2.75, laE: 0.35, raE: 0.35, laF: 0.2, raF: 0.2, hp: -0.35, llK: 0.25 * (1 - j), rlK: 0.25 * (1 - j), llF: 0.1 * (1 - j), rlF: 0.1 * (1 - j) }), j * 0.22); };
const sadPose = () => grounded(P({ laO: 2.15, raO: 2.15, laE: 2.35, raE: 2.35, laF: 0.55, raF: 0.55, hp: 0.4, lean: 0.12 }));
const readyPose = (t) => grounded(P({ lean: 0.38, llF: 0.45, rlF: 0.45, llK: 0.85, rlK: 0.85, llO: 0.2, rlO: 0.2, laO: 0.6, raO: 0.6, laF: 0.5, raF: 0.5, laE: 0.55, raE: 0.55, hp: -0.3 }), 0.025 * Math.sin(t * 9));
const divePose = P({ laO: 2.85, raO: 2.85, laE: 0.1, raE: 0.1, laF: 0.25, raF: 0.25, llF: -0.15, llK: 0.35, rlF: 0.35, rlK: 0.7, hp: -0.15, y: 0 });
const lowPose = grounded(P({ lean: 0.55, llF: 0.95, rlF: 0.95, llK: 1.7, rlK: 1.7, llO: 0.35, rlO: 0.35, laF: 1.1, raF: 1.1, laO: 0.25, raO: 0.25, laE: 0.2, raE: 0.2, hp: -0.4 }));
const jumpPose = P({ laO: 2.8, raO: 2.8, laE: 0.15, raE: 0.15, laF: 0.3, raF: 0.3, llF: 0.1, rlF: -0.05, llK: 0.4, rlK: 0.2, hp: -0.4, y: 0 });

const kicker = makePerson(false), keeper = makePerson(true);

/* ---------------- game state ---------------- */
let clock = 0, paused = false, hold = false, auto = false;
const S = {
  screen: 'menu', team: TEAMS.find((t) => t.name === stats.team) || TEAMS[0], opp: null, opps: [], round: 0,
  me: [], them: [], turn: 'shoot', phase: 'idle', phaseT: 0,
  aim: { u: 0.35, v: 0.55 }, charging: false, chargeT0: 0, power: 0,
  shot: null, keeper: null, dive: null, plan: null, hint: 0, early: false, kick: null,
  shake: 0, retryUsed: false, m: null, rp: null, kicks: 0,
};
const goals = (a) => a.filter(Boolean).length;
const k = () => ROUNDS[S.round].k;
let pt = 0; // the time the scene is drawn at: the clock, or the replay's own time

function resetKeeper() { S.keeper = { from: { u: 0, v: 0.35 }, to: { u: 0, v: 0.35 }, t0: 1e9, dur: 1 }; }
function keeperAt(t) { // in goal units, as the save test uses
  const kp = S.keeper; if (!kp) return { u: 0, v: 0.35 };
  const p = ease(clamp((t - kp.t0) / kp.dur, 0, 1));
  return { u: lerp(kp.from.u, kp.to.u, p), v: lerp(kp.from.v, kp.to.v, p) };
}

/* ---------------- DOM ---------------- */
const tip = $('tip');
function setTip(t) { tip.hidden = !t; tip.textContent = t || ''; }
const kitCss = (t) => `linear-gradient(135deg, ${t.c1} 50%, ${t.c2} 50%)`;
function renderHud() {
  const n = Math.max(5, S.me.length, S.them.length);
  for (const [row, arr, team, mine] of [[$('rowMe'), S.me, S.team, true], [$('rowThem'), S.them, S.opp, false]]) {
    row.querySelector('.kit').style.background = kitCss(team); row.querySelector('.nm').textContent = team.name + (mine ? ' (you)' : '');
    const nowIdx = (mine ? S.turn === 'shoot' : S.turn === 'save') && S.phase !== 'done' ? arr.length : -1;
    row.querySelector('.dots').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < arr.length ? (arr[i] ? 'g' : 'm') : (i === nowIdx ? 'now' : '')}"></i>`).join('');
    row.querySelector('.sc').textContent = goals(arr);
  }
  $('stage').textContent = ROUNDS[S.round].name + (S.me.length > 5 || S.them.length > 5 ? ' · sudden death' : '');
}
const teamsEl = $('teams');
teamsEl.innerHTML = TEAMS.map((t, i) => `<button role="option" data-i="${i}" title="${t.name}"><i class="kit" style="background:${kitCss(t)}"></i><span>${t.name}</span></button>`).join('');
teamsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; S.team = TEAMS[b.dataset.i]; stats.team = S.team.name; saveStats(); Sound.ensure(); Sound.pick(); paintMenu(); dressPreview(); });
function paintMenu() {
  teamsEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(TEAMS[b.dataset.i] === S.team)));
  $('teamName').textContent = '· ' + S.team.name;
  $('stats').textContent = stats.cups || stats.goals ? `🏆 Cups: ${stats.cups}  ·  ⚽ Goals: ${stats.goals}  ·  🧤 Saves: ${stats.saves}  ·  ★ ${daily.bonus}` : '';
  $('daily').innerHTML = daily.html();
}
function showMenu() {
  S.screen = 'menu'; S.phase = 'idle'; S.rp = null;
  for (const id of ['card', 'pause']) $(id).hidden = true;
  $('menu').hidden = false; $('board').hidden = true; $('pauseBtn').hidden = true; $('rp').hidden = true; $('meter').hidden = true; setTip('');
  paintMenu(); dressPreview(); Portal.playStop();
}
function dressPreview() {
  S.opp = S.opp || TEAMS.find((t) => t !== S.team);
  kicker.dress(S.team, 10, SKIN[2], HAIR[0]); keeper.dress(S.opp, 1, SKIN[1], HAIR[1]);
  S.shot = null; S.kick = null; resetKeeper();
}

/* ---------------- cup flow ---------------- */
function startCup() {
  Sound.ensure();
  const pool = TEAMS.filter((t) => t !== S.team).sort(() => Math.random() - 0.5);
  S.opps = pool.slice(0, 4); S.round = 0; S.retryUsed = false;
  $('menu').hidden = true;
  matchCard();
}
function bracketHtml(state) {
  return ROUNDS.map((r, i) => {
    const cls = i < S.round || state === 'champ' ? 'won' : i === S.round ? (state === 'lost' ? 'lost' : 'now') : '';
    return `<div class="${cls}">${r.name}<b>${S.opps[i].name}</b></div>`;
  }).join('');
}
let cardStop = null;
function card(eyebrow, title, text, state, buttons, dayLine, autoSecs) {
  cardStop?.(); cardStop = null;
  $('cardEyebrow').textContent = eyebrow; $('cardTitle').textContent = title; $('cardText').textContent = text;
  $('bracket').innerHTML = bracketHtml(state);
  $('cardDay').hidden = !dayLine; $('cardDay').textContent = dayLine || '';
  const box = $('cardBtns'); box.innerHTML = '';
  for (const [label, cls, fn] of buttons) {
    const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = label;
    b.addEventListener('click', async () => { cardStop?.(); cardStop = null; box.querySelectorAll('button').forEach((x) => { x.disabled = true; }); Sound.ensure(); await fn(); });
    box.appendChild(b);
  }
  S.screen = 'card';
  $('card').hidden = false; $('board').hidden = true; $('pauseBtn').hidden = true; $('meter').hidden = true; setTip('');
  if (autoSecs) cardStop = autoNext(box.querySelector('.btn'), autoSecs);
}
function matchCard() {
  S.opp = S.opps[S.round];
  const hard = ['Warm-up', 'Getting tougher', 'Sharp keepers', 'Their best penalty takers'][S.round];
  dressPreview();
  card(ROUNDS[S.round].name, `${S.team.name} vs ${S.opp.name}`, `${hard}. You shoot first.`, 'now', [['⚽ Kick off', '', startMatch]], null, 6);
}
function startMatch() {
  $('card').hidden = true; $('menu').hidden = true; $('board').hidden = false; $('pauseBtn').hidden = false;
  S.screen = 'match'; S.opp = S.opps[S.round]; S.matchId = (S.matchId || 0) + 1;
  S.me = []; S.them = []; S.m = { round: S.round, goals: 0, saves: 0, misses: 0, corner: 0, won: false, champ: false };
  crowd.colors(S.team, S.opp);
  keeperLooks.me = [SKIN[(Math.random() * SKIN.length) | 0], HAIR[(Math.random() * HAIR.length) | 0]];
  keeperLooks.them = [SKIN[(Math.random() * SKIN.length) | 0], HAIR[(Math.random() * HAIR.length) | 0]];
  Portal.playStart(); whistle(2);
  nextKick();
}
const keeperLooks = { me: [SKIN[1], HAIR[0]], them: [SKIN[3], HAIR[1]] };
function decided() {
  const a = goals(S.me), b = goals(S.them), na = S.me.length, nb = S.them.length;
  if (na <= 5 && nb <= 5) {
    if (a + (5 - na) < b) return 'lost';
    if (b + (5 - nb) < a) return 'won';
  }
  if (na >= 5 && na === nb && a !== b) return a > b ? 'won' : 'lost';
  return null;
}
const touchTips = isTouch || matchMedia('(pointer: coarse)').matches;
function nextKick() {
  const end = decided();
  if (end) return finishMatch(end);
  S.turn = S.me.length === S.them.length ? 'shoot' : 'save';
  S.shot = null; S.dive = null; S.early = false; S.charging = false; S.power = 0; S.rp = null; S.kicks++;
  resetKeeper();
  const shooterTeam = S.turn === 'shoot' ? S.team : S.opp, keeperTeam = S.turn === 'shoot' ? S.opp : S.team;
  const nums = [9, 10, 7, 11, 8, 4, 5, 6, 2, 3, 14, 17, 19, 21, 23];
  const arr = S.turn === 'shoot' ? S.me : S.them;
  kicker.dress(shooterTeam, nums[arr.length % nums.length], SKIN[(Math.random() * SKIN.length) | 0], HAIR[(Math.random() * HAIR.length) | 0]);
  keeper.dress(keeperTeam, 1, ...(S.turn === 'shoot' ? keeperLooks.them : keeperLooks.me));
  S.kick = { run0: 1e9, tk: 1e9 };
  renderHud();
  const veteran = stats.goals > 12;
  if (S.turn === 'shoot') {
    S.phase = 'aim'; S.phaseT = clock;
    setTip(veteran ? '' : touchTips ? 'Touch where to shoot · hold · let go in the green' : 'Aim with the mouse · hold to power up · let go in the green');
  } else {
    S.phase = 'runup'; S.phaseT = clock;
    const honest = Math.random() < 0.82 - 0.4 * k();
    S.plan = oppTarget();
    S.hint = honest ? Math.sign(S.plan.u) || (Math.random() < 0.5 ? -1 : 1) : -(Math.sign(S.plan.u) || 1);
    S.kick = { run0: clock + 0.45, tk: clock + 1.3 };
    setTip(veteran ? '' : touchTips ? 'Watch the taker\'s eyes · tap where to dive' : 'Watch the taker\'s eyes · click where to dive');
  }
}
function finishMatch(res) {
  if (S.phase === 'done') return;
  const id = S.matchId;
  S.phase = 'done'; renderHud(); Portal.playStop(); setTip(''); $('pauseBtn').hidden = true;
  const a = goals(S.me), b = goals(S.them);
  const score = `${S.team.name} ${a}–${b} ${S.opp.name}`;
  const champ = res === 'won' && S.round === ROUNDS.length - 1;
  Object.assign(S.m, { won: res === 'won', champ });
  stats.played++; if (champ) stats.cups++; saveStats();
  const justDone = daily.check(S.m);
  const dayLine = daily.result(justDone);
  setTimeout(() => {
    if (S.screen !== 'match' || S.matchId !== id) return;
    if (champ) {
      Sound.win(); Portal.celebrate(); confetti();
      card('Champions!', `🏆 ${S.team.name} win the cup!`, `${score} in the final.`, 'champ', [
        ['↻ Play again', '', async () => { await Portal.midgame(); startCup(); }],
        ['Change team', 'ghost', () => showMenu()],
      ], dayLine);
    } else if (res === 'won') {
      S.round++;
      card('Through to the ' + ROUNDS[S.round].name, score, `You beat ${S.opp.name}. Next up: ${S.opps[S.round].name}.`, 'now', [['Next match ▶', '', async () => {
        await Portal.midgame(); S.opp = S.opps[S.round]; startMatchCardless();
      }], ['Menu', 'ghost', () => showMenu()]], dayLine, 8);
    } else {
      Sound.lose();
      const retryLabel = Portal.ads ? '▶ Watch an ad to retry' : '↻ Retry match';
      card('Knocked out', score, `${S.opp.name} go through in the ${ROUNDS[S.round].name}.`, 'lost', [
        [retryLabel, '', async () => { const ok = Portal.ads ? await Portal.rewarded() : true; if (ok) startMatchCardless(); else matchCard(); }],
        ['New cup', 'ghost', async () => { await Portal.midgame(); showMenu(); }],
      ], dayLine);
    }
  }, 1400);
}
function startMatchCardless() { dressPreview(); startMatch(); popText(`${ROUNDS[S.round].name} · vs ${S.opp.name}`); }

/* ---------------- shooting ---------------- */
function powerNow() {
  const period = 1.25 - 0.3 * k();
  const ph = ((clock - S.chargeT0) / period) % 1;
  return ph < 0.5 ? ph * 2 : 2 - ph * 2;
}
function startCharge() {
  if (S.screen !== 'match' || S.phase !== 'aim' || S.charging || paused) return;
  S.charging = true; S.chargeT0 = clock;
}
function releaseShot() {
  if (S.phase !== 'aim' || !S.charging) return;
  S.charging = false;
  const p = powerNow(); S.power = p;
  const sd = 0.035 + (p > 0.85 ? (p - 0.85) * 0.5 : 0) + (p < 0.3 ? 0.06 : 0);
  let u = S.aim.u + randn() * sd, v = S.aim.v + randn() * sd * 0.7;
  if (p > 0.88) v += (p - 0.88) * 5.5;               // too much power: it flies up
  if (p < 0.3) v *= 0.55;                            // too little: it dribbles low
  const T = 0.95 - 0.47 * p;
  const tk = clock + 0.62;                           // a short run-up, then the strike
  S.kick = { run0: clock, tk };
  S.shot = { by: 'me', u, v, T, t0: tk, power: p, curve: rand(-0.26, 0.26) };
  // Their keeper reads the shot sometimes, then dives.
  const side = Math.abs(u) < 0.25 ? 0 : Math.sign(u);
  const read = Math.random() < 0.3 + 0.38 * k();
  const guess = read ? side : [-1, 0, 1].filter((x) => x !== side)[(Math.random() * 2) | 0];
  const to = guess === side ? { u: clamp(u + randn() * 0.18, -1, 1), v: clamp(v + randn() * 0.15, 0.1, 1) } : { u: guess * rand(0.5, 0.8), v: rand(0.2, 0.6) };
  S.keeper = { from: { u: 0, v: 0.35 }, to, t0: tk + 0.1 + 0.16 * (1 - k()), dur: 0.36 };
  S.keeperReach = (72 + 42 * k()) * (1.18 - 0.5 * p);
  S.phase = 'runup'; setTip(''); $('meter').hidden = true;
}

/* ---------------- saving ---------------- */
function oppTarget() {
  const kk = k();
  let u, v;
  if (Math.random() < 0.14) { u = rand(-0.25, 0.25); v = rand(0.1, 0.75); }
  else { u = (Math.random() < 0.5 ? -1 : 1) * rand(0.42, 0.62 + 0.36 * kk); v = Math.pow(Math.random(), 0.85) * (0.65 + 0.33 * kk); }
  if (Math.random() < 0.13 - 0.09 * kk) {          // they miss
    if (Math.random() < 0.6) u = Math.sign(u || 1) * rand(1.06, 1.3); else v = rand(1.07, 1.3);
  }
  return { u, v };
}
function diveTo(u, v) {
  if (S.screen !== 'match' || S.turn !== 'save' || !(S.phase === 'runup' || S.phase === 'flight') || S.dive || paused) return;
  const to = { u: clamp(u, -1.05, 1.05), v: clamp(v, 0.08, 1.02) };
  S.dive = to; S.early = S.phase === 'runup';
  S.keeper = { from: { u: 0, v: 0.35 }, to, t0: clock, dur: 0.3 };
  setTip('');
}
function oppKick() {
  let { u, v } = S.plan;
  if (S.early && S.dive && Math.random() < 0.5 * k() && Math.abs(u) <= 1) {   // the taker waits and goes the other way
    u = Math.abs(u) < 0.3 ? -Math.sign(S.dive.u || 1) * 0.72 : -u;
  }
  S.shot = { by: 'them', u, v, T: 0.86 - 0.3 * k(), t0: clock, power: 0.6, curve: rand(-0.2, 0.2) };
  S.keeperReach = 96 - 14 * k();
  S.phase = 'flight'; kickSound();
}

/* ---------------- ball path ---------------- */
const SPOTV = new THREE.Vector3(0, BR, SPOT);
function flightPos(sh, f, out) { // f 0..1 from the spot to the goal line
  const ex = gx(sh.u), ey = gy(sh.v);
  const arc = (0.25 + 0.55 * sh.power) * (1 - 0.5 * clamp(sh.v, 0, 1));
  const sf = Math.sin(Math.PI * f);
  return out.set(lerp(0, ex, f) + sh.curve * sf, lerp(BR, ey, f) + arc * sf, lerp(SPOT, 0, f));
}
// After the goal line the ball is simulated once (net, keeper's hands, post, or wide) and the path is kept for replays.
function afterPath(sh) {
  const p = flightPos(sh, 1, new THREE.Vector3()), q = flightPos(sh, 0.98, new THREE.Vector3());
  const v = p.clone().sub(q).divideScalar(0.02 * sh.T);
  const kind = sh.kind;
  if (kind === 'save') {
    const kp = keeperAt(sh.t0 + sh.T), dir = Math.sign(sh.u - kp.u) || (Math.random() < 0.5 ? -1 : 1);
    v.set(dir * rand(2.5, 4.5) + v.x * 0.2, rand(1, 4), Math.abs(v.z) * rand(0.15, 0.3));
    if (Math.random() < 0.35) v.set(dir * rand(1.5, 3), rand(3, 5), -rand(1, 2.5)); // tipped round the post / over the bar
  } else if (kind === 'post') {
    const bar = sh.v > 0.955 && Math.abs(sh.u) <= 0.955;
    v.set(bar ? v.x * 0.4 : -Math.sign(sh.u) * rand(1.5, 3), bar ? rand(-1, 3) : v.y * 0.3, Math.abs(v.z) * rand(0.35, 0.55));
  }
  const pts = [], dt = 1 / 120;
  let inNet = false;
  for (let i = 0; i < 300; i++) {
    if (i % 2 === 0) pts.push(p.clone());
    v.y -= 9.8 * dt;
    if (kind === 'goal' || inNet) {
      if (p.z < -DEPTH + BR) { inNet = true; v.z += (-DEPTH + BR - p.z) * 240 * dt; v.multiplyScalar(1 - 6 * dt); } // the net stretches and catches it
      if (Math.abs(p.x) > HW - BR && p.z < 0) { v.x *= -0.2; p.x = Math.sign(p.x) * (HW - BR); }
      if (p.y > GH * 0.9 && p.z < 0) { v.y = -Math.abs(v.y) * 0.2; }
    }
    p.addScaledVector(v, dt);
    if (p.y < BR) { p.y = BR; v.y = Math.abs(v.y) * 0.45; v.x *= 0.85; v.z *= 0.85; if (v.y < 0.4) v.y = 0; }
  }
  return pts;
}
const _b = new THREE.Vector3();
function ballAt(t, out = _b) {
  const sh = S.shot;
  if (!sh || t < sh.t0) return out.copy(SPOTV);
  const f = (t - sh.t0) / sh.T;
  if (f <= 1 || !sh.after) return flightPos(sh, Math.min(f, 1), out);
  const a = sh.after, x = (t - sh.t0 - sh.T) * 60, i = Math.min(a.length - 2, Math.floor(x)), r = Math.min(1, x - i);
  return out.copy(a[i]).lerp(a[i + 1], r);
}

/* ---------------- result of a shot ---------------- */
function resolve() {
  const sh = S.shot, t = sh.t0 + sh.T;
  const au = Math.abs(sh.u);
  let kind;
  if (au > 1.04 || sh.v > 1.06 || sh.v < 0) kind = 'miss';
  else if (au > 0.955 || sh.v > 0.955) kind = 'post';
  else {
    const kp = keeperAt(t);
    const dx = (sh.u - kp.u) * 250, dy = (sh.v - kp.v) * 180 * 0.85;
    let reach = S.keeperReach;
    if (au > 0.8 && sh.v > 0.72) reach *= 0.62;          // top corner
    kind = Math.hypot(dx, dy) < reach ? 'save' : 'goal';
  }
  sh.kind = kind; sh.t1 = clock; sh.after = afterPath(sh);
  const scored = kind === 'goal';
  const corner = scored && au > 0.7 && sh.v > 0.6;
  if (sh.by === 'me') { S.me.push(scored); if (scored) { stats.goals++; S.m.goals++; if (corner) S.m.corner++; } else S.m.misses++; }
  else { S.them.push(scored); if (!scored && kind === 'save') { stats.saves++; S.m.saves++; } }
  saveStats();
  const mineGood = sh.by === 'me' ? scored : !scored;
  if (kind === 'post') { postSound(); S.shake = 0.6; } else if (kind === 'save') { saveSound(); S.shake = 0.4; }
  if (scored) { netSound(); S.shake = 0.35; }
  if (mineGood) { crowdRoar(); crowdUni.uCheer.value = 1; } else groan();
  const text = sh.by === 'me'
    ? { goal: corner ? 'TOP CORNER!' : 'GOAL!', save: 'Saved!', post: sh.v > 0.955 && au <= 0.955 ? 'Off the bar!' : 'Off the post!', miss: sh.v > 1.06 ? 'Over the bar!' : 'Wide!' }[kind]
    : { goal: 'They score', save: 'SAVED!', post: 'Off the post!', miss: sh.v > 1.06 ? 'Over the bar!' : 'Wide!' }[kind];
  banner(text, text.length > 9);
  $('banner')?.classList.toggle('bad', !mineGood);
  S.phase = 'result'; S.phaseT = clock;
  // Slow-motion replay of the moments worth seeing again: your goals and saves, woodwork, and the kick that settles the match.
  const big = decided() !== null;
  S.wantReplay = (sh.by === 'me' && scored) || (sh.by === 'them' && kind === 'save') || kind === 'post' || big;
  renderHud();
}

/* ---------------- replay ---------------- */
function startReplay() {
  const sh = S.shot;
  S.rp = { t: S.kick.run0 > sh.t0 - 1 ? Math.max(S.kick.run0, sh.t0 - 0.75) : sh.t0 - 0.75, end: sh.t0 + sh.T + (sh.kind === 'goal' ? 1.3 : 1.0), speed: 0.42, side: Math.sign(gx(sh.u)) || 1 };
  S.phase = 'replay'; $('rp').hidden = false; $('board').hidden = true;
}
function endReplay() {
  if (S.phase !== 'replay') return;
  S.rp = null; $('rp').hidden = true; $('board').hidden = false;
  S.phase = 'between'; nextKick();
}

/* ---------------- input ---------------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), goalPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
function toGoal(e) { // screen point -> goal units
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (!ray.ray.intersectPlane(goalPlane, hit)) return null;
  return { u: hit.x / HW, v: hit.y / GH };
}
function setAim(g) { if (!g) return; S.aim.u = clamp(g.u, -1.5, 1.5); S.aim.v = g.v < 0 ? 0.06 : clamp(g.v, 0.04, 1.6); }
let pointerDown = false;
const cv = $('c');
cv.addEventListener('pointerdown', (e) => {
  Sound.ensure();
  if (S.phase === 'replay') { endReplay(); return; }
  if (S.screen !== 'match' || paused) return;
  pointerDown = true;
  try { cv.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  const g = toGoal(e);
  if (S.turn === 'shoot' && S.phase === 'aim') { setAim(g); startCharge(); } else if (S.turn === 'save' && g) diveTo(g.u, g.v);
});
cv.addEventListener('pointermove', (e) => { if (S.turn === 'shoot' && S.phase === 'aim' && (e.pointerType === 'mouse' || pointerDown)) setAim(toGoal(e)); });
const up = () => { if (!pointerDown) return; pointerDown = false; releaseShot(); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
const KEYS = { KeyQ: [-0.75, 0.8], KeyW: [0, 0.82], KeyE: [0.75, 0.8], KeyA: [-0.75, 0.28], KeyS: [0, 0.15], KeyD: [0.75, 0.28],
  ArrowLeft: [-0.75, 0.3], ArrowRight: [0.75, 0.3], ArrowUp: [0, 0.82], ArrowDown: [0, 0.15] };
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyP' || (e.code === 'Escape' && !onPortal)) { setPaused(!paused); return; } // Escape belongs to the portal's fullscreen
  if (S.phase === 'replay' && (e.code === 'Space' || e.code === 'Enter')) { endReplay(); e.preventDefault(); return; }
  if (!$('menu').hidden && $('settings')?.hidden !== false && (e.code === 'Enter' || e.code === 'Space') && e.target.tagName !== 'BUTTON') { e.preventDefault(); startCup(); return; }
  if (S.screen !== 'match' || paused) return;
  if (e.code === 'Space' && S.turn === 'shoot') { Sound.ensure(); startCharge(); e.preventDefault(); }
  else if (KEYS[e.code] && S.turn === 'save') { const [u, v] = KEYS[e.code]; diveTo(u, v); e.preventDefault(); }
  else if (KEYS[e.code] && S.turn === 'shoot' && S.phase === 'aim') { const [u, v] = KEYS[e.code]; S.aim.u = u * 0.95; S.aim.v = v; e.preventDefault(); }
});
addEventListener('keyup', (e) => { if (e.code === 'Space') releaseShot(); });
function setPaused(p) {
  if (S.screen !== 'match' || p === paused) return;
  paused = p; keys.clear(); S.charging = false; pointerDown = false;
  p ? Portal.playStop() : Portal.playStart();
  $('pause').hidden = !p;
}
$('resume').addEventListener('click', () => setPaused(false));
$('quit').addEventListener('click', () => { paused = false; showMenu(); });
wireChrome(() => setPaused(!paused));
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) setPaused(true); });
Portal.on('pause', () => { if (S.screen === 'match' && !paused) setPaused(true); });
$('go').addEventListener('click', startCup);
$('daily').addEventListener('click', () => { Sound.ensure(); Sound.pick(); startCup(); });
wireSettings(gfx);
function setLow(on) {
  low = on; R.shadowMap.enabled = !on; sun.castShadow = !on;
  crowd.setCount(on ? 0.4 : 1);
  scene.traverse((o) => { if (o.material && o.isMesh) o.material.needsUpdate = true; });
}

/* ---------------- sound ---------------- */
function whistle(n = 1) { for (let i = 0; i < n; i++) { Sound.tone(2900, 0.32, 'sine', 0.12, 80, i * 0.42); Sound.tone(2960, 0.32, 'triangle', 0.06, 60, i * 0.42); } }
const kickSound = () => { Sound.tone(170, 0.16, 'sine', 0.5, -120); Sound.noise(0.09, 0.25, 900); };
const postSound = () => { Sound.tone(980, 0.6, 'triangle', 0.2, -60); Sound.tone(1460, 0.45, 'triangle', 0.12, -40); };
const saveSound = () => { Sound.tone(120, 0.12, 'sine', 0.4, -60); Sound.noise(0.15, 0.3, 600); };
const netSound = () => Sound.noise(0.35, 0.18, 2400, 0.5, 0, 'bandpass');
const crowdRoar = () => { Sound.noise(2.2, 0.32, 1100, 0.6, 0, 'bandpass'); Sound.noise(1.8, 0.2, 2000, 0.8, 0.15, 'bandpass'); Sound.noise(1.6, 0.15, 500, 0.6, 0.05, 'bandpass'); };
const groan = () => { Sound.noise(1.3, 0.25, 420, 0.6); Sound.tone(180, 1.0, 'sine', 0.04, -60); };
let murmurT = 0;

/* ---------------- drawing the moment ---------------- */
const _a = new THREE.Vector3(), _c = new THREE.Vector3(), _l = new THREE.Vector3();
const K0 = new THREE.Vector3(-1.2, 0, 13.7), HP = new THREE.Vector3(-0.08, 0, 11.48);
function poseKicker(t) {
  const kk = S.kick, sh = S.shot;
  const tall = camera.aspect < 0.8, theirs = S.turn === 'save'; // keep the taker in view on tall phone screens and in the keeper's view
  K0.x = tall ? -0.7 : theirs ? -0.95 : -1.2; K0.z = tall ? 13.3 : theirs ? 13.0 : 13.7;
  let pose, pos = _a, yaw;
  if (!kk || t < kk.run0) {
    pos.copy(K0); yaw = Math.atan2(-K0.x, SPOT - K0.z);
    pose = stand(t);
    if (S.turn === 'shoot' && S.charging) pose = mix(pose, grounded(P({ lean: 0.2, llK: 0.3, rlK: 0.3, llF: 0.15, rlF: 0.15, laO: 0.4, raO: 0.4 })), 0.8);
  } else if (t < kk.tk - 0.22) {
    const f = clamp((t - kk.run0) / (kk.tk - 0.22 - kk.run0), 0, 1);
    pos.copy(K0).lerp(HP, f); pos.z += 0.18 * (1 - f) * 0;
    yaw = lerp(Math.atan2(HP.x - K0.x, HP.z - K0.z), Math.PI, ease(f));
    const strides = (kk.tk - kk.run0) * 2.6;
    pose = runPose(f * strides * Math.PI * 2, Math.min(1, f * 4));
  } else {
    const s = clamp((t - (kk.tk - 0.22)) / 0.48, 0, 1);
    const after = clamp((t - kk.tk - 0.42) / 0.55, 0, 1); // hold the follow-through a moment
    pos.copy(HP); pos.z -= 0.35 * s + 0.4 * ease(after); yaw = Math.PI;
    pose = mix(kickPose(s), stand(t), ease(after));
    if (sh && sh.kind && t > sh.t0 + sh.T + 0.15) {
      const scored = sh.kind === 'goal', r = clamp((t - sh.t0 - sh.T - 0.15) / 0.35, 0, 1);
      pose = mix(pose, scored ? cheerPose(t) : sadPose(), ease(r));
    }
  }
  // the taker's eyes give a hint before their kick (sometimes a lie)
  if (S.turn === 'save' && kk && t < kk.tk) {
    const g = clamp((t - kk.run0 + 0.35) / 0.4, 0, 1) * (1 - clamp((t - kk.tk + 0.25) / 0.2, 0, 1));
    const look = Math.atan2(gx(S.hint * 0.85) - pos.x, 0 - pos.z) - yaw;
    const w = ((look + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    pose.hy = lerp(pose.hy, clamp(w, -1, 1), g); pose.twist += clamp(w, -1, 1) * 0.25 * g; pose.hp = lerp(pose.hp, -0.12, g);
  }
  kicker.root.position.copy(pos); kicker.root.rotation.y = yaw;
  setPose(kicker, pose);
}
function poseKeeper(t) {
  const kp = S.keeper, x0 = gx(kp.from.u);
  let pose, hx = x0, hy, roll = 0;
  if (t < kp.t0) {
    pose = readyPose(t); hx = x0 + 0.06 * Math.sin(t * 1.6); hy = pose.y;
  } else {
    if (!kp.cfg) {
      const T = new THREE.Vector2(gx(kp.to.u), gy(kp.to.v)), dx = T.x - x0, s = Math.sign(dx) || 1;
      if (Math.abs(dx) < 0.7) kp.cfg = T.y < 0.85 ? { type: 'low', x: T.x, y: lowPose.y, roll: 0 } : { type: 'jump', x: T.x, y: Math.max(0.97, T.y - 1.12), roll: -s * clamp(Math.abs(dx), 0, 0.5) * 0.5 };
      else {
        const th = clamp(Math.atan2(Math.abs(dx), Math.max(0.15, T.y - 0.3)), 0.55, 1.45), L = 1.17;
        kp.cfg = { type: 'dive', x: T.x - s * L * Math.sin(th), y: Math.max(0.3, T.y - L * Math.cos(th)), roll: -s * th, s };
      }
    }
    const c = kp.cfg, p = ease(clamp((t - kp.t0) / kp.dur, 0, 1));
    const fall = clamp((t - kp.t0 - kp.dur - 0.04) / 0.45, 0, 1);
    const end = c.type === 'low' ? lowPose : c.type === 'jump' ? jumpPose : divePose;
    pose = mix(readyPose(t), end, Math.min(1, p * 1.4));
    hx = lerp(x0, c.x, p); hy = lerp(0.88, c.y, p) + (c.type === 'dive' ? Math.sin(Math.PI * p) * 0.22 : c.type === 'jump' ? Math.sin(Math.PI * p) * 0.1 : 0);
    roll = lerp(0, c.roll, p);
    if (fall > 0) {
      if (c.type === 'dive') { hy = lerp(c.y, 0.3, easeIn(fall)); roll = lerp(c.roll, -c.s * 1.5, fall); }
      if (c.type === 'jump') { hy = lerp(c.y, 0.97, easeIn(fall)); pose = mix(pose, stand(t), fall); roll = lerp(roll, 0, fall); }
    }
  }
  pose.y = hy; pose.roll = roll;
  keeper.root.position.set(hx, 0, 0.32); keeper.root.rotation.y = 0;
  setPose(keeper, pose);
}
function poseBall(t) {
  ballAt(t, ball.position);
  const sh = S.shot;
  if (sh && t >= sh.t0) {
    const f = t - sh.t0, spin = f < sh.T ? f * 28 : sh.T * 28 + (1 - Math.exp(-(f - sh.T) * 2)) * 8;
    ball.rotation.set(-spin, sh.curve * f * 6, 0);
  } else ball.rotation.set(0, 0, 0);
  bulgeNet(sh && t > sh.t0 + sh.T * 0.9 ? ball.position : null);
}

/* ---------------- cameras ---------------- */
const camPos = new THREE.Vector3(0, 1.6, 17), camLook = new THREE.Vector3(0, 1.1, 0);
let camFov = 40, lastTurn = '', lastPhase = '';
function fitFov(pos, look, halfW, base) { // widen the view so the goal (plus margin) fits a narrow screen
  const d = Math.max(1, pos.distanceTo(look));
  const vNeed = 2 * Math.atan(Math.tan(Math.atan(halfW / d)) / camera.aspect) * 180 / Math.PI;
  return clamp(Math.max(base, vNeed), base, 95);
}
function updateCamera(dt) {
  let pos, look, fov, snap = false;
  if (S.phase === 'replay' && S.rp) {
    const sh = S.shot, rp = S.rp, b = ball.position, s = rp.side;
    const late = rp.t > sh.t0 + sh.T * 0.45;
    if (!late && sh.by === 'them') { pos = _c.set(0.9 * s, 1.9, -6.4); look = _l.set(0, 1.0, 8); fov = 44; } // their run-up seen from behind your keeper
    else if (!late) { pos = _c.set(1.6 * s, 0.55, SPOT + 3.4); look = _l.set(b.x * 0.6, 1.0, b.z - 4); fov = 38; }
    else if (sh.kind === 'goal') { pos = _c.set(clamp(gx(sh.u) * 0.4, -2, 2), 2.3, -6.8); look = _l.set(b.x * 0.4, 0.9, 6); fov = 44; }
    else { pos = _c.set(7.2 * s, 1.25, 3.2); look = _l.set(gx(sh.u) * 0.6, 0.95, 0.3); fov = 46; }
    if (late !== rp.late) { rp.late = late; snap = true; }
    if (rp.first !== false) { rp.first = false; snap = true; }
    fov = fitFov(pos, look, 3.2, fov);
  } else if (S.screen === 'menu' || S.screen === 'card') {
    const a = pt * 0.06;
    pos = _c.set(Math.sin(a) * 7 + 3, 2.2, 15 + Math.cos(a) * 2); look = _l.set(0, 1.1, 4); fov = fitFov(pos, look, 4.6, 40);
  } else if (S.turn === 'shoot') {
    const sh = S.shot, f = sh ? clamp((pt - sh.t0) / sh.T, 0, 1.4) : 0;
    pos = _c.set(0.5, 1.72, 18.6 - 2.6 * ease(Math.min(1, f))); look = _l.set(sh ? ball.position.x * 0.25 * f : 0, 1.08, 0);
    fov = fitFov(pos, look, 5.0, 38);
  } else {
    pos = _c.set(3.1, 2.75, 18.4); look = _l.set(-0.45, 1.05, 1.0); fov = fitFov(pos, look, 5.0, 36);
  }
  if (S.turn !== lastTurn || (S.phase === 'replay') !== (lastPhase === 'replay')) snap = true;
  lastTurn = S.turn; lastPhase = S.phase;
  if (snap || !dt) { camPos.copy(pos); camLook.copy(look); camFov = fov; }
  else { camPos.x = damp(camPos.x, pos.x, 4, dt); camPos.y = damp(camPos.y, pos.y, 4, dt); camPos.z = damp(camPos.z, pos.z, 4, dt); camLook.x = damp(camLook.x, look.x, 5, dt); camLook.y = damp(camLook.y, look.y, 5, dt); camLook.z = damp(camLook.z, look.z, 5, dt); camFov = damp(camFov, fov, 4, dt); }
  camera.position.copy(camPos);
  if (S.shake > 0.01) { camera.position.x += rand(-1, 1) * S.shake * 0.06; camera.position.y += rand(-1, 1) * S.shake * 0.06; }
  camera.lookAt(camLook); camera.fov = camFov; camera.updateProjectionMatrix();
}

/* ---------------- helpers on screen ---------------- */
const meter = $('meter'), meterBar = meter.querySelector('i');
function updateMarks() {
  const aiming = S.screen === 'match' && S.turn === 'shoot' && S.phase === 'aim' && !paused;
  aimMark.visible = aiming; pathDots.forEach((d) => { d.visible = aiming; });
  if (aiming) {
    aimMark.position.set(gx(S.aim.u), Math.max(0.06, S.aim.v * GH), 0.05);
    aimMark.scale.setScalar(1 + 0.08 * Math.sin(clock * 6));
    const pseudo = { u: S.aim.u, v: S.aim.v, power: 0.7, curve: 0, T: 1 };
    pathDots.forEach((d, i) => flightPos(pseudo, (i + 1) / (pathDots.length + 1), d.position));
  }
  meter.hidden = !(aiming && (S.charging || !touchTips));
  const p = S.charging ? S.power : 0;
  meterBar.style.height = p * 100 + '%'; meterBar.className = p > 0.88 ? 'hi' : p >= 0.55 ? 'ok' : '';
  const saving = S.screen === 'match' && S.turn === 'save' && (S.phase === 'runup' || S.phase === 'flight');
  zone.visible = saving && !S.dive; zone.material.opacity = 0.25 + 0.15 * Math.sin(clock * 5);
  diveMark.visible = S.screen === 'match' && S.turn === 'save' && !!S.dive && S.phase !== 'replay' && S.phase !== 'result';
  if (S.dive) diveMark.position.set(gx(S.dive.u), gy(S.dive.v), 0.09);
}
function confetti() {
  for (let i = 0; i < 6; i++) setTimeout(() => parts.burst(new THREE.Vector3(rand(-4, 4), rand(3, 5), rand(1, 6)), [0xffd23d, 0x43f08a, 0xffffff, 0xff4fd8][i % 4], 60, 5, 2.2, 3), i * 180);
}

/* ---------------- update ---------------- */
function update(dt) {
  crowdUni.uTime.value += dt;
  crowdUni.uCheer.value = Math.max(0, crowdUni.uCheer.value - dt * 0.28);
  ledTex.offset.x = (ledTex.offset.x + dt * 0.03) % 1;
  S.shake = Math.max(0, S.shake - dt * 1.5);
  if (S.phase === 'replay') {
    S.rp.t += dt * S.rp.speed;
    if (S.rp.t >= S.rp.end) endReplay();
  } else if (S.screen === 'match') {
    clock += dt;
    if (S.charging) S.power = powerNow();
    if (S.phase === 'runup' && clock >= S.kick.tk) {
      if (S.turn === 'shoot') { S.phase = 'flight'; kickSound(); } else oppKick();
    }
    if (S.phase === 'flight' && clock >= S.shot.t0 + S.shot.T) resolve();
    if (S.phase === 'result') {
      const wait = S.wantReplay ? 1.25 : 1.7;
      if (clock - S.phaseT > wait) { if (S.wantReplay) startReplay(); else { S.phase = 'between'; nextKick(); } }
    }
    murmurT -= dt;
    if (murmurT < 0) { murmurT = 1.9; Sound.noise(2.3, 0.035, 650, 0.5, 0, 'bandpass'); }
    if (auto) autopilot();
    padInput(dt);
  } else clock += dt;
  pt = S.phase === 'replay' ? S.rp.t : clock;
  parts.update(dt);
}
// Gamepad (the shared reader turns it into virtual keys): stick/d-pad aims or picks the dive, A holds the shot.
const pad = (c) => down(c) && !keys.has(c);
let padWas = {};
function padInput(dt) {
  const now = { a: pad('Space'), l: pad('ArrowLeft'), r: pad('ArrowRight'), u: pad('ArrowUp'), d: pad('ArrowDown') };
  if (S.turn === 'shoot' && S.phase === 'aim') {
    S.aim.u = clamp(S.aim.u + ((now.r ? 1 : 0) - (now.l ? 1 : 0)) * 1.3 * dt, -1.1, 1.1);
    S.aim.v = clamp(S.aim.v + ((now.u ? 1 : 0) - (now.d ? 1 : 0)) * 1.1 * dt, 0.05, 1.05);
    if (now.a && !padWas.a) { S.padShot = true; startCharge(); }
    if (!now.a && padWas.a && S.padShot) { S.padShot = false; releaseShot(); }
  } else if (S.turn === 'save') {
    const pick = now.l && !padWas.l ? 'ArrowLeft' : now.r && !padWas.r ? 'ArrowRight' : now.u && !padWas.u ? 'ArrowUp' : now.d && !padWas.d ? 'ArrowDown' : null;
    if (pick) diveTo(...KEYS[pick]);
  }
  padWas = now;
}
function autopilot() {
  if (S.turn === 'shoot' && S.phase === 'aim') {
    if (!S.charging && clock - S.phaseT > 0.5) { S.aim.u = (Math.random() < 0.5 ? -1 : 1) * rand(0.55, 0.85); S.aim.v = rand(0.15, 0.8); startCharge(); }
    else if (S.charging && S.power > 0.62 && S.power < 0.8 && clock - S.chargeT0 > 0.2) releaseShot();
  }
  if (S.turn === 'save' && S.phase === 'runup' && !S.dive && clock > S.kick.tk - 0.15) {
    if (Math.random() < 0.5) diveTo(S.plan.u, S.plan.v); else diveTo(-S.plan.u, rand(0.2, 0.7));
  }
}
function render(dt) {
  poseKicker(pt); poseKeeper(pt); poseBall(pt); updateMarks(); updateCamera(dt);
  gfx.render(dt);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (hold) return;
  if (!paused) update(dt);
  render(paused ? 0 : dt);
}
showMenu();
requestAnimationFrame((t) => {
  frame(t); $('load')?.remove(); Portal.loaded();
  if (onPortal && !stats.played && !stats.goals) { startCup(); startMatchCardless(); } // new players land straight in a match
});

window.__sk = {
  get S() { return S; }, get clock() { return clock; }, get stats() { return stats; }, camera, gfx, kicker, keeper, ball, crowd, daily,
  get state() { return S.screen + '/' + S.phase; },
  startCup, startMatch() { if (!S.opps.length) startCup(); startMatchCardless(); }, showMenu, nextKick, setTeam(i) { S.team = TEAMS[i]; },
  hold(v) { hold = v; }, autopilot(on) { auto = on; },
  step(dt, cam) { update(dt); poseKicker(pt); poseKeeper(pt); poseBall(pt); updateMarks(); updateCamera(dt); cam?.(camera); gfx.render(0); },
  sim(sec, step = 1 / 60) { for (let t = 0; t < sec; t += step) { update(step); poseKicker(pt); poseKeeper(pt); poseBall(pt); } },
  shoot(u, v, power = 0.7) { if (S.phase !== 'aim') return false; S.aim.u = u; S.aim.v = v; startCharge(); S.chargeT0 = clock - power * (1.25 - 0.3 * k()) / 2; releaseShot(); return true; },
  dive: diveTo, replay: startReplay, endReplay,
};
