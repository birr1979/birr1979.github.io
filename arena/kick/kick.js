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
const crowdUni = { uTime: { value: 0 }, uBeat: { value: 0 }, uCheerA: { value: 0 }, uCheerB: { value: 0 }, uSadA: { value: 0 }, uSadB: { value: 0 }, uDance: { value: 0 } };
// Fans move in the vertex shader. aSide: 0 = your fans, 1 = theirs, -1 = neutral. They jump, sway and dance when
// their team does well, and put their hands to their heads when it goes wrong.
function bobMat(mat, arms = false) {
  mat.customProgramCacheKey = () => 'fans' + arms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, crowdUni);
    sh.vertexShader = 'uniform float uTime, uBeat, uCheerA, uCheerB, uSadA, uSadB, uDance;\nattribute float aSide;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
      float isA = 1.0 - step(0.5, abs(aSide)), isB = step(0.5, aSide), neutral = step(aSide, -0.5);
      float cheer = isA * uCheerA + isB * uCheerB + neutral * 0.5 * max(uCheerA, uCheerB);
      float sad = isA * uSadA + isB * uSadB;
      float on = step(0.18, ph), dancer = step(0.35, fract(ph * 3.0));
      float dance = uDance * dancer * (1.0 - sad);
      ${arms ? `
      float sx = sign(position.x);
      float up = clamp(cheer * on + 0.7 * dance * step(0.55, ph) + sad, 0.0, 1.0);
      float ang = mix(0.12, mix(2.85, 2.45, clamp(sad - cheer, 0.0, 1.0)), up) + cheer * on * 0.3 * sin(uTime * 10.0 + ph * 12.0) + dance * 0.35 * sin(uTime * 5.0 + ph * 9.0);
      vec2 q = transformed.xy - vec2(sx * 0.215, 0.55);
      q *= mix(1.0, 0.62, clamp(sad - cheer, 0.0, 1.0));      // elbows bent: hands to the head
      float c = cos(ang * sx), s = sin(ang * sx);
      transformed.xy = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + vec2(sx * 0.215, 0.55);` : ''}
      transformed.y += 0.03 * sin(uTime * 2.0 + ph * 30.0)
        + cheer * on * abs(sin(uTime * (6.0 + ph * 5.0) + ph * 20.0)) * 0.34
        + dance * abs(sin(uTime * 4.2 + ph * 6.0)) * 0.1
        + uBeat * step(0.4, fract(ph * 7.0)) * 0.11 * (1.0 - sad)
        - sad * 0.07;
      transformed.x += (dance + cheer * 0.4) * sin(uTime * (3.0 + ph) + ph * 30.0) * 0.13;
      transformed.z += sad * 0.06 * step(0.3, ph);`);
  };
  return mat;
}
const crowd = (() => {
  const body = new THREE.CylinderGeometry(0.17, 0.21, 0.62, 6, 1, true).translate(0, 0.31, 0);
  const head = new THREE.IcosahedronGeometry(0.125, 0).translate(0, 0.76, 0);
  const armGeo = (() => { // two arms hanging from the shoulders, as one piece
    const a = new THREE.BoxGeometry(0.075, 0.48, 0.075).translate(0.215, 0.31, 0), b = a.clone().translate(-0.43, 0, 0), g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) { const x = a.attributes[k].array, y = b.attributes[k].array, m = new Float32Array(x.length + y.length); m.set(x); m.set(y, x.length); g.setAttribute(k, new THREE.BufferAttribute(m, 3)); }
    const ia = a.index.array, n = a.attributes.position.count; g.setIndex([...ia, ...Array.from(ia, (i) => i + n)]);
    return g;
  })();
  const bodyMat = bobMat(new THREE.MeshLambertMaterial({ color: 0xa8a8a8 })), headMat = bobMat(new THREE.MeshLambertMaterial({ color: 0xb0b0b0 })), armMat = bobMat(new THREE.MeshLambertMaterial({ color: 0x9a9a9a }), true);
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
    const side = new THREE.InstancedBufferAttribute(new Float32Array(spots.length).fill(-1), 1);
    const geo = (g) => { const c2 = g.clone(); c2.setAttribute('aSide', side); return c2; };
    const bodies = new THREE.InstancedMesh(geo(body), bodyMat, spots.length), heads = new THREE.InstancedMesh(geo(head), headMat, spots.length), arms = new THREE.InstancedMesh(geo(armGeo), armMat, spots.length);
    spots.forEach((sp, i) => {
      m.compose(sp.clone().applyMatrix4(grp.matrixWorld), q, sc.setScalar(rand(0.9, 1.08))); bodies.setMatrixAt(i, m); heads.setMatrixAt(i, m); arms.setMatrixAt(i, m); arms.setColorAt(i, c.set('#888'));
      heads.setColorAt(i, c.set(SKIN[(Math.random() * SKIN.length) | 0])); bodies.setColorAt(i, c.set('#888'));
    });
    for (const im of [bodies, heads, arms]) { im.computeBoundingSphere(); im.boundingSphere.radius += 1.5; scene.add(im); }
    stands.push({ spots, bodies, heads, arms, side });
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
          c.set(r < 0.15 ? ['#ddd', '#333', '#6a6f7a', '#b02020'][(Math.random() * 4) | 0] : (sp.x < 0 ? (r < 0.6 ? a.c1 : a.c2) : (r < 0.6 ? b.c1 : b.c2)));
          st.bodies.setColorAt(i, c); st.arms.setColorAt(i, c.multiplyScalar(0.92));
          st.side.array[i] = r < 0.15 ? -1 : sp.x < 0 ? 0 : 1;
        });
        st.bodies.instanceColor.needsUpdate = true; st.arms.instanceColor.needsUpdate = true; st.side.needsUpdate = true;
      }
    },
    setCount(f) { for (const st of stands) st.bodies.count = st.heads.count = st.arms.count = Math.floor(st.spots.length * f); },
  };
})();
/* flags and banners in the stands, in the two teams' colours */
const tifo = (() => {
  const texA = canvasTex(64, 64, () => {}), texB = canvasTex(64, 64, () => {});
  const banA = canvasTex(1024, 160, () => {}), banB = canvasTex(1024, 160, () => {});
  const wave = (mat) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = crowdUni.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float fp = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.21;
        transformed.z += sin(position.x * 4.0 - uTime * 6.0 + fp) * 0.13 * (position.x / 1.5);
        transformed.y += sin(position.x * 3.0 - uTime * 4.0 + fp) * 0.04 * (position.x / 1.5);`);
    };
    return mat;
  };
  const flagMatA = wave(new THREE.MeshLambertMaterial({ map: texA, side: THREE.DoubleSide, color: 0xcfcfcf }));
  const flagMatB = wave(new THREE.MeshLambertMaterial({ map: texB, side: THREE.DoubleSide, color: 0xcfcfcf }));
  const flagGeo = new THREE.PlaneGeometry(1.5, 1.0, 12, 6).translate(0.75, 0, 0), poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 2.2, 5), poleMat = std(0x777777, 0.6);
  const flag = (x, y, z, ry, teamB) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.y = 1.1; g.add(pole);
    const f = new THREE.Mesh(flagGeo, teamB ? flagMatB : flagMatA); f.position.y = 1.7; g.add(f);
  };
  for (let i = 0; i < 12; i++) { const x = rand(-33, 33), r = (rand(1, 17)) | 0; flag(x, 0.88 + r * 0.55, -8 - r * 0.95 + 0.1, 0, x > 0); }
  for (let i = 0; i < 4; i++) { const r = (rand(1, 15)) | 0, lx = rand(6, 30); flag(-40 - r * 0.95 + 0.1, 0.88 + r * 0.55, 31 - lx, Math.PI / 2, false); }
  for (let i = 0; i < 4; i++) { const r = (rand(1, 15)) | 0, lx = rand(-30, -6); flag(40 + r * 0.95 - 0.1, 0.88 + r * 0.55, 31 + lx, -Math.PI / 2, true); }
  for (const [x, tex] of [[-13, banA], [13, banB]]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.56), new THREE.MeshLambertMaterial({ map: tex, color: 0xcfcfcf }));
    b.position.set(x, 1.62, -7.44); scene.add(b);
  }
  const paintFlag = (tex, t) => { const g = tex.image.getContext('2d'); g.fillStyle = t.c1; g.fillRect(0, 0, 64, 64); g.fillStyle = t.c2; g.fillRect(0, 21, 64, 22); tex.needsUpdate = true; };
  const paintBanner = (tex, t) => {
    const g = tex.image.getContext('2d'), W = 1024, H = 160;
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? t.c2 : t.c1; g.fillRect((i * W) / 8, 0, W / 8 + 1, H); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 26, W, H - 52);
    g.font = '900 92px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText(t.name.toUpperCase(), W / 2, H / 2 + 4, W - 80); tex.needsUpdate = true;
  };
  return { paint(a, b) { paintFlag(texA, a); paintFlag(texB, b); paintBanner(banA, a); paintBanner(banB, b); } };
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
// A jointed figure about 1.85 m tall, facing +z. Joints are groups; smooth lathe-turned body parts hang off them.
const NAMES = ['SILVA', 'MARTIN', 'KIM', 'OKAFOR', 'TESFAYE', 'MÜLLER', 'ROSSI', 'GARCÍA', 'SATO', 'SMITH', 'HADDAD', 'LOPEZ', 'DIAZ', 'ABEBE', 'SANTOS', 'NOVAK',
  'MENSAH', 'COSTA', 'PARK', 'BAKER', 'FERREIRA', 'DUBOIS', 'JANSEN', 'MORENO', 'ALVES', 'GIRMA', 'KONÉ', 'IBRAHIM', 'TANAKA', 'REYES'];
const BOOTS = [['#111111', '#e8e8e8'], ['#f2f2f2', '#222222'], ['#ff3d6e', '#ffffff'], ['#2ef0ff', '#111111'], ['#ffd400', '#111111'], ['#ff7a00', '#111111'], ['#7cff4f', '#111111']];
const pick = (a) => a[(Math.random() * a.length) | 0];
const randLook = (tall = 1) => ({
  skin: pick(SKIN), hair: pick(HAIR), style: (Math.random() * 6) | 0, beard: Math.random() < 0.35, boot: pick(BOOTS), name: pick(NAMES), scale: rand(0.96, 1.04) * tall,
});
const V2 = (r, y) => new THREE.Vector2(Math.max(0.0005, r), y);
// Turn a profile [[radius, y], ...] (listed bottom to top) into a smooth solid.
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), n);
function makePerson(keeper, role = 'player') {
  const mat = {
    shirt: std('#fff', 0.72), shorts: std('#fff', 0.66), socks: std('#fff', 0.8), band: std('#fff', 0.8), skin: std('#d9a37f', 0.52),
    hair: std('#222', 0.95), boot: std('#141414', 0.35, 0.15), sole: std('#eee', 0.5), glove: std('#fff', 0.6), cuff: std('#fff', 0.6),
    eye: std('#f4f1ea', 0.25), iris: std('#2a1a10', 0.2), lip: std('#9a5a48', 0.5),
  };
  const kitTex = canvasTex(512, 256, () => {}); mat.shirt.map = kitTex; mat.shirt.color.set(0xd6d6d6); // floodlit whites would glow
  const G = () => new THREE.Group();
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const root = G(), hips = G(); root.add(hips);
  // pelvis in shorts
  add(hips, lathe([[0.12, -0.16], [0.158, -0.11], [0.172, -0.03], [0.17, 0.04], [0.158, 0.1]], 18).scale(1, 1, 0.74), mat.shorts);
  const spine = G(); spine.position.y = 0.06; hips.add(spine);
  // torso: waist, ribs, chest, shoulders; even steps so the kit texture maps evenly
  const torso = [0.146, 0.148, 0.153, 0.163, 0.177, 0.19, 0.2, 0.203, 0.186, 0.13, 0.062].map((r, i) => [r, i * 0.053]);
  const tg = lathe(torso, 24); tg.scale(1, 1, 0.62);
  { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (z > 0) p.setZ(i, z * (1 + 0.16 * Math.max(0, 1 - Math.abs(y - 0.36) / 0.16))); } tg.computeVertexNormals(); } // chest
  add(spine, tg, mat.shirt);
  const neck = G(); neck.position.y = 0.5; spine.add(neck);
  add(neck, lathe([[0.06, -0.02], [0.05, 0.04], [0.047, 0.1], [0.04, 0.13]], 12), mat.skin);
  add(neck, new THREE.TorusGeometry(0.058, 0.012, 6, 18).rotateX(Math.PI / 2).scale(1, 1, 0.8), mat.band, 0, 0.0, 0); // collar
  const head = G(); head.position.y = 0.08; neck.add(head);
  add(head, new THREE.SphereGeometry(0.104, 24, 18).scale(0.87, 1.05, 0.98), mat.skin, 0, 0.135, -0.004);           // skull
  add(head, new THREE.SphereGeometry(0.08, 18, 12).scale(0.92, 0.82, 0.98), mat.skin, 0, 0.07, 0.018);               // jaw
  add(head, new THREE.SphereGeometry(0.014, 10, 8).scale(0.8, 1.45, 1.0), mat.skin, 0, 0.113, 0.1); // nose
  add(head, new THREE.BoxGeometry(0.032, 0.008, 0.01), mat.lip, 0, 0.074, 0.093);
  for (const sx of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.0125, 10, 8).scale(1.25, 0.8, 0.6), mat.eye, sx * 0.034, 0.136, 0.085);
    add(head, new THREE.SphereGeometry(0.0065, 8, 6), mat.iris, sx * 0.034, 0.136, 0.0915);
    const brow = add(head, new THREE.BoxGeometry(0.036, 0.008, 0.012), mat.hair, sx * 0.036, 0.158, 0.092); brow.rotation.z = -sx * 0.12;
    add(head, new THREE.SphereGeometry(0.024, 8, 6).scale(0.45, 1, 0.75), mat.skin, sx * 0.091, 0.12, -0.004);       // ears
  }
  // hair styles (one shows at a time) and a beard
  const cap = (r, th) => new THREE.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, Math.PI * th);
  const hairs = [];
  const style = (...meshes) => { hairs.push(meshes); return meshes; };
  { const m = add(head, cap(0.11, 0.5).scale(0.9, 1.0, 1.02), mat.hair, 0, 0.142, -0.012); m.rotation.x = -0.32; style(m); }                 // short
  { const m = add(head, cap(0.106, 0.46).scale(0.89, 0.98, 1.0), mat.hair, 0, 0.14, -0.008); m.rotation.x = -0.3; style(m); }                // buzz cut
  { const g = new THREE.SphereGeometry(0.125, 28, 18); const p = g.attributes.position;                                                       // curls
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), n = 1 + 0.07 * Math.sin(v.x * 140) * Math.sin(v.y * 130) * Math.sin(v.z * 150); p.setXYZ(i, v.x * n, v.y * n, v.z * n); }
    g.computeVertexNormals(); const m = add(head, g.scale(0.9, 0.78, 0.95), mat.hair, 0, 0.175, -0.02); style(m); }
  { const a = add(head, cap(0.11, 0.5).scale(0.9, 1.0, 1.02), mat.hair, 0, 0.142, -0.012); a.rotation.x = -0.32;                              // tied back
    const b = add(head, new THREE.SphereGeometry(0.045, 12, 10), mat.hair, 0, 0.2, -0.1); style(a, b); }
  { const a = add(head, cap(0.106, 0.46).scale(0.89, 0.98, 1.0), mat.hair, 0, 0.14, -0.008); a.rotation.x = -0.3;                            // mohawk
    const b = add(head, new THREE.BoxGeometry(0.03, 0.04, 0.17), mat.hair, 0, 0.245, -0.01); b.rotation.x = 0.15; style(a, b); }
  style();                                                                                                                                    // shaved
  const beard = add(head, new THREE.SphereGeometry(0.084, 18, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.5).scale(0.94, 0.86, 1.0), mat.hair, 0, 0.078, 0.02);
  const shirtMat = mat.sleeve = std('#fff', 0.72);
  const arm = (sx) => {
    const sh = G(); sh.position.set(sx * 0.212, 0.44, 0); spine.add(sh);
    add(sh, new THREE.SphereGeometry(0.07, 14, 10).scale(1, 0.95, 0.9), shirtMat);                                             // shoulder
    add(sh, lathe([[0.037, -0.3], [0.042, -0.26], [0.05, -0.17], [0.055, -0.08], [0.058, 0.0]], 12), keeper ? shirtMat : mat.skin); // upper arm
    add(sh, lathe([[0.063, -0.16], [0.066, -0.1], [0.068, -0.02], [0.06, 0.04]], 14), shirtMat);           // sleeve
    if (!keeper) add(sh, new THREE.CylinderGeometry(0.064, 0.064, 0.016, 14, 1, true), mat.band, 0, -0.157, 0);                  // cuff stripe
    const el = G(); el.position.y = -0.29; el.rotation.order = 'YXZ'; sh.add(el);
    add(el, lathe([[0.027, -0.26], [0.03, -0.22], [0.038, -0.12], [0.041, -0.05], [0.037, 0.02]], 12), keeper ? shirtMat : mat.skin); // forearm
    if (keeper) {
      add(el, new THREE.CylinderGeometry(0.045, 0.042, 0.06, 12), mat.cuff, 0, -0.25, 0);
      add(el, new THREE.SphereGeometry(0.062, 12, 10).scale(0.82, 1.35, 0.5), mat.glove, 0, -0.33, 0.005);
      add(el, new THREE.CapsuleGeometry(0.022, 0.05, 4, 8), mat.glove, sx * -0.045, -0.3, 0.02).rotation.z = sx * 0.6;
    } else {
      add(el, new THREE.SphereGeometry(0.044, 10, 8).scale(0.62, 1.15, 0.38), mat.skin, 0, -0.3, 0.004);                       // hand
      add(el, new THREE.CapsuleGeometry(0.012, 0.035, 4, 6), mat.skin, sx * -0.026, -0.285, 0.012).rotation.z = sx * 0.55;      // thumb
    }
    return [sh, el];
  };
  const leg = (sx) => {
    const hp = G(); hp.position.set(sx * 0.095, -0.05, 0); hips.add(hp);
    add(hp, lathe([[0.05, -0.45], [0.058, -0.4], [0.073, -0.3], [0.085, -0.16], [0.09, -0.05], [0.085, 0.03]], 14), mat.skin);   // thigh
    add(hp, lathe([[0.104, -0.22], [0.1, -0.15], [0.096, -0.05], [0.09, 0.04]], 16), mat.shorts);                                 // short leg
    const kn = G(); kn.position.y = -0.44; hp.add(kn);
    add(kn, new THREE.SphereGeometry(0.056, 12, 10), mat.skin);
    const calf = lathe([[0.034, -0.42], [0.036, -0.36], [0.047, -0.24], [0.06, -0.11], [0.057, -0.04], [0.05, 0.02]], 14); calf.scale(1, 1, 1.08);
    add(kn, calf, mat.skin);
    const sock = lathe([[0.038, -0.43], [0.04, -0.36], [0.051, -0.24], [0.064, -0.11], [0.062, -0.07]], 14); sock.scale(1, 1, 1.08);
    add(kn, sock, mat.socks);
    add(kn, new THREE.CylinderGeometry(0.064, 0.065, 0.025, 14, 1, true).scale(1, 1, 1.08), mat.band, 0, -0.085, 0);              // sock band
    const an = G(); an.position.y = -0.42; kn.add(an);
    add(an, new THREE.SphereGeometry(0.05, 14, 10).scale(0.9, 0.62, 2.05), mat.boot, 0, -0.03, 0.045);                            // boot
    add(an, new THREE.BoxGeometry(0.085, 0.016, 0.235), mat.sole, 0, -0.062, 0.045);
    return [hp, kn, an];
  };
  const [shL, elL] = arm(1), [shR, elR] = arm(-1), [hipL, kneeL, ankL] = leg(1), [hipR, kneeR, ankR] = leg(-1);
  shadowAll(root, true, false);
  scene.add(root);
  return {
    root, hips, spine, neck, head, shL, elL, shR, elR, hipL, kneeL, ankL, hipR, kneeR, ankR, mat,
    // kit colours, shirt number and name, and the player's own looks
    dress(team, n, look = randLook()) {
      const gk = keeper, c1 = gk ? team.gk : team.c1, c2 = gk ? '#151a22' : team.c2;
      const trim = c2.toLowerCase() === c1.toLowerCase() ? '#111111' : c2;
      mat.sleeve.color.set(c1).multiplyScalar(0.84);
      mat.shorts.color.set(gk ? '#151a22' : team.c2).multiplyScalar(0.84); mat.socks.color.set(c1).multiplyScalar(0.84);
      mat.band.color.set(gk ? '#111111' : trim).multiplyScalar(0.84); mat.cuff.color.set(team.c1).multiplyScalar(0.84);
      mat.skin.color.set(look.skin); mat.hair.color.set(look.hair); mat.glove.color.set('#f4f4f4');
      mat.lip.color.set(look.skin).multiplyScalar(0.72);
      mat.boot.color.set(look.boot[0]).multiplyScalar(0.85); mat.sole.color.set(look.boot[1]).multiplyScalar(0.7);
      hairs.forEach((ms, i) => ms.forEach((m) => { m.visible = i === look.style; }));
      beard.visible = look.beard && role !== 'ref';
      root.scale.setScalar(look.scale);
      // the shirt: u runs round the body from the chest (0) past the left side (0.25) to the back (0.5)
      const g = kitTex.image.getContext('2d'), W = 512, H = 256;
      g.fillStyle = c1; g.fillRect(0, 0, W, H);
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, 'rgba(255,255,255,.06)'); grd.addColorStop(1, 'rgba(0,0,0,.16)');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.fillStyle = trim;
      for (const u of [0.25, 0.75]) g.fillRect(u * W - 9, 40, 18, H);                // side panels
      g.fillRect(0, 0, W, 10);                                                       // shoulder seam / collar edge
      if (role !== 'ref') {
        // badge on the left chest and a small number on the right chest
        const bx = 0.075 * W, by = 72;
        g.beginPath(); g.moveTo(bx - 13, by - 14); g.lineTo(bx + 13, by - 14); g.lineTo(bx + 13, by + 2); g.quadraticCurveTo(bx, by + 18, bx - 13, by + 2); g.closePath(); g.fill();
        g.fillStyle = c1; g.font = '900 16px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', bx, by - 3);
        g.fillStyle = trim; g.font = '900 30px system-ui'; g.fillText(String(n), (1 - 0.075) * W, 78);
        // name and big number on the back
        g.font = '900 30px system-ui'; g.fillText(look.name, 0.5 * W, 52, 150);
        g.font = '900 104px system-ui'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.25)';
        g.strokeText(String(n), 0.5 * W, 128); g.fillText(String(n), 0.5 * W, 128);
      }
      kitTex.needsUpdate = true;
    },
  };
}
const BASE = { y: 0, lean: 0.04, twist: 0, side: 0, hy: 0, hp: 0, laF: 0.05, laO: 0.12, laE: 0.2, laT: 0, raF: 0.05, raO: 0.12, raE: 0.2, raT: 0, llF: 0, llO: 0.03, llK: 0.05, rlF: 0, rlO: 0.03, rlK: 0.05, roll: 0 };
const P = (o) => ({ ...BASE, ...o });
function mix(a, b, t) { const o = {}; for (const k in BASE) o[k] = lerp(a[k], b[k], t); o.air = t < 0.5 ? a.air : b.air; return o; }
const legH = (f, k) => 0.05 + 0.44 * Math.cos(f) + 0.42 * Math.cos(f - k) + 0.065;
// Hips height that keeps the lower foot on the grass.
const grounded = (p, bob = 0) => { p.y = Math.max(legH(p.llF, p.llK), legH(p.rlF, p.rlK)) + bob; return p; };
function setPose(m, p) {
  m.hips.position.y = p.y; m.hips.rotation.set(0, 0, p.roll);
  m.spine.rotation.set(p.lean, p.twist, p.side);
  m.head.rotation.set(p.hp, p.hy, 0);
  m.shL.rotation.set(-p.laF, 0, p.laO); m.elL.rotation.set(-p.laE, p.laT, 0);
  m.shR.rotation.set(-p.raF, 0, -p.raO); m.elR.rotation.set(-p.raE, -p.raT, 0);
  m.hipL.rotation.set(-p.llF, 0, p.llO); m.kneeL.rotation.x = p.llK; m.ankL.rotation.x = -0.25 * p.llK + 0.1;
  m.hipR.rotation.set(-p.rlF, 0, -p.rlO); m.kneeR.rotation.x = p.rlK; m.ankR.rotation.x = -0.25 * p.rlK + 0.1;
}
const breathe = (t) => 0.012 * Math.sin(t * 1.9);
const stand = (t, ph = 0) => grounded(P({ lean: 0.03 + 0.01 * Math.sin(t * 1.7 + ph) + breathe(t), laE: 0.25, raE: 0.25, laO: 0.14, raO: 0.14 }));
// waiting to shoot: hands on hips, deep breaths, weight shifting
const hipsPose = (t) => grounded(P({ lean: 0.02 + breathe(t), side: 0.025 * Math.sin(t * 0.7), hp: -0.06, laO: 0.72, raO: 0.72, laE: 1.25, raE: 1.25, laT: -1.35, raT: -1.35, laF: -0.12, raF: -0.12,
  llO: 0.06, rlO: 0.06, llF: 0.04 * Math.sin(t * 0.7), rlF: -0.04 * Math.sin(t * 0.7), rlK: 0.1 + 0.06 * Math.max(0, Math.sin(t * 0.7)) }));
const runPose = (ph, amt = 1, arms = 0) => {
  const s = Math.sin(ph), c = Math.cos(ph);
  return grounded(P({ lean: 0.2, llF: 0.75 * s * amt + 0.1, rlF: -0.75 * s * amt + 0.1, llK: 0.15 + 1.3 * Math.max(0, c) ** 1.4 * amt, rlK: 0.15 + 1.3 * Math.max(0, -c) ** 1.4 * amt,
    laF: -0.65 * s * amt * (1 - arms), raF: 0.65 * s * amt * (1 - arms), laE: 1.3 * (1 - arms) + 0.1, raE: 1.3 * (1 - arms) + 0.1, laO: 0.2 + 1.35 * arms, raO: 0.2 + 1.35 * arms, twist: 0.15 * s * amt }), 0.03 * Math.abs(c) * amt);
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
// both fists clenched and pumped, chest out
const roarPose = (t) => { const p = 0.5 + 0.5 * Math.sin(t * 7); return grounded(P({ lean: -0.18, hp: -0.4, laO: 1.05, raO: 1.05, laF: 0.5 + 0.3 * p, raF: 0.5 + 0.3 * p, laE: 1.9, raE: 1.9, laT: 0.4, raT: 0.4, llO: 0.14, rlO: 0.14, llK: 0.15, rlK: 0.15 })); };
// on both knees, sliding, arms up and head back
const slidePose = () => P({ y: 0.6, lean: -0.32, hp: -0.55, laO: 2.4, raO: 2.4, laE: 0.3, raE: 0.3, laF: 0.5, raF: 0.5, llF: -0.05, rlF: -0.05, llO: 0.12, rlO: 0.12, llK: 1.95, rlK: 1.95 });
const sadPose = () => grounded(P({ laO: 2.15, raO: 2.15, laE: 2.35, raE: 2.35, laF: 0.55, raF: 0.55, hp: 0.4, lean: 0.12 }));
// bent over, hands on knees
const slumpPose = (t) => grounded(P({ lean: 0.85 + breathe(t) * 2, hp: -0.5, laF: 0.95, raF: 0.95, laO: 0.25, raO: 0.25, laE: 0.15, raE: 0.15, llF: 0.35, rlF: 0.35, llK: 0.55, rlK: 0.55, llO: 0.1, rlO: 0.1 }));
const readyPose = (t) => grounded(P({ lean: 0.38, llF: 0.45, rlF: 0.45, llK: 0.85, rlK: 0.85, llO: 0.2, rlO: 0.2, laO: 0.6, raO: 0.6, laF: 0.5, raF: 0.5, laE: 0.55, raE: 0.55, hp: -0.3 }), 0.025 * Math.sin(t * 9));
// a keeper making himself big on the line before the taker starts
const bigPose = (t) => { const w = Math.sin(t * 2.2); return grounded(P({ lean: 0.12, llO: 0.22, rlO: 0.22, llF: 0.15, rlF: 0.15, llK: 0.35, rlK: 0.35, laO: 1.45 + 0.25 * w, raO: 1.45 - 0.25 * w, laE: 0.25, raE: 0.25, laF: 0.1, raF: 0.1, hp: -0.15 }), 0.03 * Math.abs(Math.sin(t * 4.4))); };
const divePose = P({ laO: 2.85, raO: 2.85, laE: 0.1, raE: 0.1, laF: 0.25, raF: 0.25, llF: -0.15, llK: 0.35, rlF: 0.35, rlK: 0.7, hp: -0.15, y: 0 });
const lowPose = grounded(P({ lean: 0.55, llF: 0.95, rlF: 0.95, llK: 1.7, rlK: 1.7, llO: 0.35, rlO: 0.35, laF: 1.1, raF: 1.1, laO: 0.25, raO: 0.25, laE: 0.2, raE: 0.2, hp: -0.4 }));
const jumpPose = P({ laO: 2.8, raO: 2.8, laE: 0.15, raE: 0.15, laF: 0.3, raF: 0.3, llF: 0.1, rlF: -0.05, llK: 0.4, rlK: 0.2, hp: -0.4, y: 0 });

const kicker = makePerson(false), keeper = makePerson(true);
// match officials: the referee by the penalty area, the assistant on the goal line
const REF_KIT = { c1: '#e9e14a', c2: '#141414', gk: '#e9e14a' };
const referee = makePerson(false, 'ref'), assistant = makePerson(false, 'ref');
referee.dress(REF_KIT, '', { ...randLook(), style: 1, beard: false, boot: BOOTS[0] });
assistant.dress(REF_KIT, '', { ...randLook(), style: 0, beard: false, boot: BOOTS[0] });
{ // the assistant's flag
  const f = new THREE.Group(); f.position.set(0, -0.3, 0.02); f.rotation.x = Math.PI - 0.35; assistant.elR.add(f);
  f.add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6).translate(0, 0.12, 0), std('#222', 0.5)));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), new THREE.MeshStandardMaterial({ color: 0xd8c020, side: THREE.DoubleSide, roughness: 0.8 }));
  flag.position.set(-0.15, 0.25, 0); f.add(flag);
}
referee.root.position.set(5.0, 0, 10.2); referee.root.rotation.y = Math.atan2(-5.0, -10.2 + 5);
assistant.root.position.set(-(HW + 5.5), 0, 0.05); assistant.root.rotation.y = Math.PI / 2;
function poseOfficials(t) {
  const b = ball.position;
  const rp = stand(t, 1); rp.hy = clamp(Math.atan2(b.x - 5.0, b.z - 10.2) - referee.root.rotation.y, -0.9, 0.9) * 0.8;
  if (S.screen === 'match' && S.phase === 'aim' && t - S.phaseT < 1.2) { rp.raO = 1.5; rp.raF = 0.9; rp.raE = 0.1; } // signals the kick can be taken
  setPose(referee, rp);
  const ap = stand(t, 2); ap.raO = 0.25; ap.raE = 0.5; ap.raF = 0.25; ap.hy = -0.35; ap.lean = 0.08;
  setPose(assistant, ap);
}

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
  kicker.dress(S.team, 10, previewLooks.kicker); keeper.dress(S.opp, 1, previewLooks.keeper);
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
  crowd.colors(S.team, S.opp); tifo.paint(S.team, S.opp);
  keeperLooks.me = randLook(1.04); keeperLooks.them = randLook(1.04);
  Portal.playStart(); whistle(2);
  nextKick();
}
const keeperLooks = { me: randLook(1.04), them: randLook(1.04) };
const previewLooks = { kicker: randLook(), keeper: randLook(1.04) };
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
  kicker.dress(shooterTeam, nums[arr.length % nums.length], (S.kickerLook = randLook()));
  keeper.dress(keeperTeam, 1, S.turn === 'shoot' ? keeperLooks.them : keeperLooks.me);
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
  S.lastGood = mineGood;
  if (kind === 'post') { postSound(); S.shake = 0.6; } else if (kind === 'save') { saveSound(); S.shake = 0.4; }
  if (scored) { netSound(); S.shake = 0.35; }
  if (mineGood) crowdRoar(); else groan();
  // your fans and theirs react in opposite ways
  const u = crowdUni; (mineGood ? u.uCheerA : u.uCheerB).value = 1; (mineGood ? u.uSadB : u.uSadA).value = 1;
  if (mineGood) u.uDance.value = Math.max(u.uDance.value, 0.9);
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
  S.rp = { t: S.kick.run0 > sh.t0 - 1 ? Math.max(S.kick.run0, sh.t0 - 0.75) : sh.t0 - 0.75, end: sh.t0 + sh.T + (sh.kind === 'goal' ? 1.6 : 1.2), speed: 0.42, side: Math.sign(gx(sh.u)) || 1 };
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
  Fans.pause(p);
  $('pause').hidden = !p;
}
$('resume').addEventListener('click', () => setPaused(false));
$('quit').addEventListener('click', () => { paused = false; Fans.pause(false); showMenu(); });
wireChrome(() => setPaused(!paused));
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) setPaused(true); Fans.pause(document.hidden || paused); });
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
// The supporters: a constant crowd bed, drums and rhythmic clapping, sung chants, whistles at the other team's taker,
// a yell for goals and a groan for misses, all through a stadium echo. Everything is synthesised (no sound files).
const Fans = (() => {
  let ctx = null, out = null, wet = null, bedGain = null, chatGain = null, noiseBuf = null, timer = null;
  let mood = '', nextT = 0, step = 0, bpm = 120, pattern = 0, drums = 0, drumsTarget = 0, singing = false, chantEnd = 0, hushed = false, stopped = false;
  const onBeat = [];
  function impulse(sec, decay) { // a big open stadium: long, diffuse tail
    const n = ctx.sampleRate * sec, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < ctx.sampleRate * 0.02 ? i / (ctx.sampleRate * 0.02) : 1); }
    return b;
  }
  function init() {
    if (out) return true;
    ctx = Sound.ensure(); if (!ctx || !Sound.bus) return false;
    out = ctx.createGain(); out.gain.value = 0.9; out.connect(Sound.bus);
    const conv = ctx.createConvolver(); conv.buffer = impulse(2.6, 2.4);
    wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(out);
    // pink noise, stereo, for the crowd bed and for claps
    const len = ctx.sampleRate * 4; noiseBuf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = noiseBuf.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    }
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800; lp.Q.value = 0.4;
    bedGain = ctx.createGain(); bedGain.gain.value = 0;
    src.connect(lp).connect(bedGain).connect(out); bedGain.connect(wet);
    // the chatter band, slowly swelling and fading like thousands of conversations
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.9;
    chatGain = ctx.createGain(); chatGain.gain.value = 0;
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.17; lfoG.gain.value = 0.25;
    const chatMod = ctx.createGain(); chatMod.gain.value = 1; lfo.connect(lfoG).connect(chatMod.gain); lfo.start();
    src.connect(bp).connect(chatMod).connect(chatGain).connect(out);
    src.start();
    timer = setInterval(sched, 40);
    return true;
  }
  const g0 = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const panTo = (node, p) => { if (!ctx.createStereoPanner) return node; const s = ctx.createStereoPanner(); s.pan.value = p; node.connect(s); return s; };
  function drum(t, v, f0 = 105, f1 = 46, pan = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.16);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    const p = panTo(o.connect(g), pan); p.connect(out); p.connect(wet);
    o.start(t); o.stop(t + 0.55);
    // the stick on the skin
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), sg = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = 1500;
    sg.gain.setValueAtTime(v * 0.6, t); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    s.connect(f).connect(sg); sg.connect(out); sg.connect(wet);
    s.start(t, Math.random() * 3); s.stop(t + 0.08);
  }
  function clap(t, v) { // a few thousand people clapping on the same beat: many short bursts, slightly out of time
    for (let i = 0; i < 9; i++) {
      const tt = t + Math.random() * 0.045, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = rand(900, 2400); f.Q.value = 1.1;
      g.gain.setValueAtTime(v * rand(0.5, 1), tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + rand(0.05, 0.09));
      const p = panTo(s.connect(f).connect(g), rand(-0.85, 0.85)); p.connect(out); p.connect(wet);
      s.start(tt, Math.random() * 3); s.stop(tt + 0.12);
    }
  }
  // Voices: detuned saws through vowel formants. vowel: [F1, F2]
  function voices(t, dur, notes, vowel, v, spread = 1) {
    const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), mixG = ctx.createGain();
    f1.type = f2.type = 'bandpass'; f1.frequency.value = vowel[0]; f2.frequency.value = vowel[1]; f1.Q.value = 5; f2.Q.value = 7;
    lp.type = 'lowpass'; lp.frequency.value = 2600;
    mixG.connect(f1); mixG.connect(f2); f1.connect(g); f2.connect(g); g.connect(lp); lp.connect(out); lp.connect(wet);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.12); g.gain.setValueAtTime(v, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const oct = i % 3 === 0 ? 0.5 : 1, det = Math.pow(2, rand(-28, 28) * spread / 1200);
      o.frequency.setValueAtTime(440 * Math.pow(2, (notes[0][1] - 69) / 12) * oct * det, t);
      for (const [time, midiN, glide] of notes) {
        const f = 440 * Math.pow(2, (midiN - 69) / 12) * oct * det;
        if (glide) o.frequency.exponentialRampToValueAtTime(f, t + time); else o.frequency.setTargetAtTime(f, t + time + rand(0, 0.04), 0.03);
      }
      const og = g0(1 / n); o.connect(og).connect(mixG);
      o.start(t); o.stop(t + dur + 0.05);
    }
    // breath: the hiss of many voices
    const s = ctx.createBufferSource(), sg = g0(0.6); s.buffer = noiseBuf; s.connect(sg).connect(mixG); s.start(t, Math.random() * 3); s.stop(t + dur);
  }
  const OH = [430, 820], AH = [720, 1150], OO = [320, 780];
  // two short original terrace tunes, in beats: [beat, midi]
  const TUNES = [
    [[0, 62], [1, 62], [1.5, 62], [2, 66], [3, 64], [4, 62], [5, 59], [6, 62], [8, null]],
    [[0, 57], [0.5, 62], [1.5, 62], [2, 64], [2.5, 66], [3, 69], [4.5, 66], [5, 64], [6, 62], [8, null]],
    [[0, 64], [1, 64], [2, 64], [2.5, 62], [3, 64], [3.5, 66], [4, 67], [5, 66], [6, 64], [8, null]],
  ];
  function chant(t) {
    const spb = 60 / bpm, tune = TUNES[(Math.random() * TUNES.length) | 0];
    const notes = tune.filter((n) => n[1] !== null).map(([b, m]) => [b * spb, m - 12]);
    const dur = tune[tune.length - 1][0] * spb;
    voices(t, dur, notes, OH, 0.22);
    chantEnd = t + dur;
  }
  // Patterns over 8 eighth-notes: drum strength, clap strength.
  const PATTERNS = [
    { d: [1, 0, 0.8, 0, 0.9, 0.8, 0.9, 0], c: [1, 0, 1, 0, 1, 1, 1, 0] },       // boom . boom . boom boom boom .
    { d: [1, 0, 0.6, 0, 0.9, 0, 0.6, 0], c: [0, 0, 1, 0, 0, 0, 1, 0] },         // steady, claps on the backbeat
    { d: [1, 0.5, 0.7, 0.5, 1, 0.5, 0.7, 0.5], c: [1, 0, 1, 0, 1, 0, 1, 0] },   // fast, after a goal
  ];
  function sched() {
    if (!ctx || stopped) return;
    const spb = 60 / bpm / 2;
    if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
    drums += (drumsTarget - drums) * 0.12;
    while (nextT < ctx.currentTime + 0.16) {
      const s = step % 8, pat = PATTERNS[pattern];
      if (drums > 0.05) {
        const dv = pat.d[s] * drums, cv = pat.c[s] * drums;
        if (dv > 0) { drum(nextT, 0.5 * dv, s === 0 ? 100 : 118, s === 0 ? 44 : 52, -0.2); drum(nextT + 0.012, 0.28 * dv, 150, 70, 0.3); }
        if (cv > 0) clap(nextT + 0.02, 0.11 * cv);
        if (dv > 0.5) { const when = (nextT - ctx.currentTime) * 1000; setTimeout(() => onBeat.forEach((f) => f(dv)), Math.max(0, when)); }
      }
      if (s === 0 && singing && drums > 0.5 && nextT > chantEnd + 1.5 && step % 16 === 0 && Math.random() < 0.45) chant(nextT);
      nextT += spb; step++;
    }
  }
  function level(bed, chat, tc = 0.6) {
    const t = ctx.currentTime;
    bedGain.gain.setTargetAtTime(bed, t, tc); chatGain.gain.setTargetAtTime(chat, t, tc);
  }
  function whistles(t) { // the home end whistles at the other team's taker
    for (let i = 0; i < 14; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), tt = t + rand(0, 0.9), d = rand(0.3, 1.1), f = rand(2300, 3600);
      o.type = 'sine'; o.frequency.setValueAtTime(f, tt); o.frequency.linearRampToValueAtTime(f * rand(0.92, 1.08), tt + d);
      g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.018, tt + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, tt + d);
      const p = panTo(o.connect(g), rand(-0.9, 0.9)); p.connect(out); p.connect(wet); o.start(tt); o.stop(tt + d + 0.05);
    }
    voices(t + 0.2, 1.8, [[0, 47], [1.6, 45, true]], OO, 0.12, 2.5); // booing
  }
  return {
    onBeat,
    set(m) {
      if (m === mood || !init()) return;
      const prev = mood; mood = m;
      const t = ctx.currentTime;
      singing = false; hushed = false;
      if (m === 'menu') { level(0.1, 0.05, 1); drumsTarget = 0; }
      else if (m === 'between') { level(0.32, 0.12); drumsTarget = 1; singing = true; if (prev !== 'between') { pattern = Math.random() < 0.5 ? 0 : 1; bpm = rand(112, 126); } }
      else if (m === 'tense') { level(0.1, 0.05, 0.4); drumsTarget = 0; hushed = true; } // the crowd holds its breath
      else if (m === 'their') { level(0.34, 0.14, 0.3); drumsTarget = 0.85; pattern = 1; whistles(t); }
      else if (m === 'celebrate') {
        level(0.9, 0.35, 0.05); setTimeout(() => mood === 'celebrate' && level(0.4, 0.15, 1.6), 900);
        voices(t, 2.2, [[0, 52], [0.1, 57, true], [1.8, 50, true]], AH, 0.3, 3); // the yell
        drumsTarget = 1; pattern = 2; bpm = 132; singing = true; chantEnd = t + 1.2;
      } else if (m === 'sad') {
        level(0.22, 0.1, 0.3); drumsTarget = 0;
        voices(t, 1.6, [[0, 55], [1.4, 47, true]], OH, 0.16, 3); // the groan
      }
    },
    pause(p) { stopped = p; if (out) out.gain.setTargetAtTime(p ? 0 : 0.9, ctx.currentTime, 0.05); },
    get mood() { return mood; }, get hushed() { return hushed; },
  };
})();
Fans.onBeat.push((v) => { crowdUni.uBeat.value = Math.max(crowdUni.uBeat.value, v); });
function fanMood() {
  if (S.screen === 'menu') return 'menu';
  if (S.screen !== 'match') return 'between';
  const ph = S.phase;
  if (ph === 'aim') return S.charging ? 'tense' : 'between';
  if (ph === 'runup' || ph === 'flight') return S.turn === 'shoot' ? 'tense' : 'their';
  if (ph === 'result' || ph === 'replay') return S.lastGood ? 'celebrate' : 'sad';
  return 'between';
}

/* ---------------- drawing the moment ---------------- */
const _a = new THREE.Vector3(), _c = new THREE.Vector3(), _l = new THREE.Vector3();
const _d = new THREE.Vector3();
const K0 = new THREE.Vector3(-1.2, 0, 13.7), HP = new THREE.Vector3(-0.08, 0, 11.48);
function poseKicker(t) {
  const kk = S.kick, sh = S.shot;
  const tall = camera.aspect < 0.8, theirs = S.turn === 'save'; // keep the taker in view on tall phone screens and in the keeper's view
  K0.x = tall ? -0.7 : theirs ? -0.95 : -1.2; K0.z = tall ? 13.3 : theirs ? 13.0 : 13.7;
  let pose, pos = _a, yaw;
  if (!kk || t < kk.run0) {
    pos.copy(K0); yaw = Math.atan2(-K0.x, SPOT - K0.z);
    pose = S.turn === 'shoot' || S.screen !== 'match' ? hipsPose(t) : stand(t);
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
      const scored = sh.kind === 'goal', tc = t - sh.t0 - sh.T - 0.15, r = clamp(tc / 0.35, 0, 1);
      if (sh.party === undefined) sh.party = (Math.random() * 4) | 0;
      if (!scored) pose = mix(pose, mix(sadPose(), slumpPose(t), ease(clamp((tc - 0.9) / 0.45, 0, 1))), ease(r));
      else if (sh.party === 0) pose = mix(pose, cheerPose(t), ease(r));
      else if (sh.party === 2) pose = mix(pose, roarPose(t), ease(r));
      else { // turn away and run: arms out like a plane, or into a knee slide
        const side = sh.u >= 0 ? -1 : 1, dir = _d.set(side * 0.62, 0, 1).normalize();
        const turn = ease(clamp((tc - 0.15) / 0.3, 0, 1)), target = side > 0 ? Math.atan2(dir.x, dir.z) : Math.PI * 2 + Math.atan2(dir.x, dir.z);
        yaw = lerp(Math.PI, target, turn);
        const run = Math.max(0, tc - 0.3), slideAt = 0.55;
        if (sh.party === 1 || run < slideAt) {
          pos.addScaledVector(dir, 5.2 * run * Math.min(1, run * 3));
          pose = mix(mix(pose, cheerPose(t), ease(r)), runPose(run * 15, 1, sh.party === 1 ? 1 : 0.3), turn);
        } else {
          const sl = run - slideAt;
          pos.addScaledVector(dir, 5.2 * slideAt * Math.min(1, slideAt * 3) + 2.4 * (1 - Math.exp(-sl * 2.6)));
          pose = mix(runPose(slideAt * 15, 1, 0.3), slidePose(), ease(clamp(sl / 0.18, 0, 1)));
        }
      }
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
  const sh = S.shot, won = sh && sh.kind && sh.kind !== 'goal', tEnd = sh ? sh.t0 + sh.T : 1e9;
  if (t < kp.t0) {
    // waving his arms on the line while you line up, then down into the ready crouch
    const big = S.screen !== 'match' ? 1 : S.turn === 'shoot' && S.phase === 'aim' ? (S.charging ? 1 - clamp((clock - S.chargeT0) / 0.35, 0, 1) : 1) : 0;
    pose = big > 0 ? mix(readyPose(t), bigPose(t), ease(big)) : readyPose(t);
    hx = x0 + 0.06 * Math.sin(t * 1.6) + 0.28 * big * Math.sin(t * 1.15); hy = pose.y;
    if (sh && sh.kind && t > tEnd + 0.3) pose = mix(pose, won ? roarPose(t) : sadPose(), ease(clamp((t - tEnd - 0.3) / 0.4, 0, 1)));
    hy = pose.y;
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
    // after a save (or a miss) he springs back up and roars
    const up = won ? ease(clamp((t - Math.max(kp.t0 + kp.dur + 0.9, tEnd + 0.35)) / 0.5, 0, 1)) : 0;
    if (up > 0) { const rp = roarPose(t); hy = lerp(hy, rp.y, up); roll = lerp(roll, 0, up); pose = mix(pose, rp, up); }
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
  for (const k of ['uCheerA', 'uCheerB']) crowdUni[k].value = Math.max(0, crowdUni[k].value - dt * 0.24);
  for (const k of ['uSadA', 'uSadB']) crowdUni[k].value = Math.max(0, crowdUni[k].value - dt * 0.3);
  { const singing = Fans.mood === 'between' || Fans.mood === 'celebrate' || Fans.mood === 'their'; crowdUni.uDance.value = damp(crowdUni.uDance.value, singing ? 0.45 : 0, 1.2, dt); }
  crowdUni.uBeat.value = Math.max(0, crowdUni.uBeat.value - dt * 4);
  if (Sound.ctx) Fans.set(fanMood());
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
      const wait = S.wantReplay ? 1.5 : 1.8;
      if (clock - S.phaseT > wait) { if (S.wantReplay) startReplay(); else { S.phase = 'between'; nextKick(); } }
    }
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
  poseKicker(pt); poseKeeper(pt); poseBall(pt); poseOfficials(pt); updateMarks(); updateCamera(dt);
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
tifo.paint(S.team, TEAMS.find((t) => t !== S.team));
crowd.colors(S.team, TEAMS.find((t) => t !== S.team));
showMenu();
requestAnimationFrame((t) => {
  frame(t); $('load')?.remove(); Portal.loaded();
  if (onPortal && !stats.played && !stats.goals) { startCup(); startMatchCardless(); } // new players land straight in a match
});

window.__sk = {
  get S() { return S; }, get clock() { return clock; }, get stats() { return stats; }, camera, gfx, kicker, keeper, ball, crowd, daily, crowdUni, Fans,
  get state() { return S.screen + '/' + S.phase; },
  startCup, startMatch() { if (!S.opps.length) startCup(); startMatchCardless(); }, showMenu, nextKick, setTeam(i) { S.team = TEAMS[i]; },
  hold(v) { hold = v; }, autopilot(on) { auto = on; },
  step(dt, cam) { update(dt); poseKicker(pt); poseKeeper(pt); poseBall(pt); poseOfficials(pt); updateMarks(); updateCamera(dt); cam?.(camera); gfx.render(0); },
  sim(sec, step = 1 / 60) { for (let t = 0; t < sec; t += step) { update(step); poseKicker(pt); poseKeeper(pt); poseBall(pt); } },
  shoot(u, v, power = 0.7) { if (S.phase !== 'aim') return false; S.aim.u = u; S.aim.v = v; startCharge(); S.chargeT0 = clock - power * (1.25 - 0.3 * k()) / 2; releaseShot(); return true; },
  dive: diveTo, replay: startReplay, endReplay,
};
