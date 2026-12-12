// Animated roadside life: cheering people, tube dancers, flags. All motion runs in the vertex shader.
import * as THREE from 'three';
import { rand } from '../shared.js';

const uni = { uTime: { value: 0 }, uNight: { value: 0 }, uT: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, -999, 0)) } };
export function updateCrowd(dt, trucks) {
  uni.uTime.value += dt;
  uni.uT.value.forEach((v, i) => (trucks[i] ? v.copy(trucks[i].pos) : v.set(0, -999, 0)));
}
export const setNight = (n) => { uni.uNight.value = n ? 1 : 0; };

function merge(list) { // [geometry, colour category, limb]
  const pos = [], nor = [], cat = [], limb = [];
  for (const [src, c, l] of list) {
    const g = src.index ? src.toNonIndexed() : src;
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    for (let i = 0; i < g.attributes.position.count; i++) { cat.push(c); limb.push(l); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aCat', new THREE.Float32BufferAttribute(cat, 1)); g.setAttribute('aLimb', new THREE.Float32BufferAttribute(limb, 1));
  return g;
}
const cyl = (a, b, h, n, x, y, z = 0) => new THREE.CylinderGeometry(a, b, h, n, 1, true).translate(x, y, z);
// Person about 1.8 m tall facing -z, arms straight up. Categories: 0 shirt, 1 skin, 2 trousers, 3 hair, 4 glow stick.
const person = merge([
  [cyl(0.1, 0.09, 0.85, 5, -0.13, 0.42), 2, 0], [cyl(0.1, 0.09, 0.85, 5, 0.13, 0.42), 2, 0],
  [cyl(0.27, 0.2, 0.66, 7, 0, 1.14), 0, 0], [new THREE.IcosahedronGeometry(0.2, 1).translate(0, 1.68, 0), 1, 0],
  [new THREE.SphereGeometry(0.22, 7, 4, 0, 7, 0, 1.5).translate(0, 1.71, 0.02), 3, 0],
  [cyl(0.075, 0.085, 0.3, 5, -0.31, 1.52), 0, 1], [cyl(0.06, 0.06, 0.38, 5, -0.31, 1.84), 1, 1],
  [cyl(0.075, 0.085, 0.3, 5, 0.31, 1.52), 0, 2], [cyl(0.06, 0.06, 0.38, 5, 0.31, 1.84), 1, 2], [cyl(0.05, 0.05, 0.6, 5, 0.31, 2.25), 4, 2],
]);
const peopleMat = new THREE.MeshLambertMaterial();
peopleMat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, uni);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    uniform float uTime, uNight; uniform vec3 uT[4];
    attribute float aCat, aLimb; attribute vec4 aWho; attribute vec3 aSkin;`)
    .replace('#include <color_vertex>', `#include <color_vertex>
    if (aCat > 3.5) vColor.rgb = instanceColor.rgb * 3.0 + 0.3;
    else if (aCat > 2.5) vColor.rgb = aSkin * aSkin * 0.35;
    else if (aCat > 1.5) vColor.rgb = mix(vec3(0.06, 0.09, 0.2), vec3(0.3, 0.24, 0.17), aWho.y);
    else if (aCat > 0.5) vColor.rgb = aSkin;`)
    .replace('#include <begin_vertex>', `vec3 transformed = position;
    if (aCat > 3.5 && uNight < 0.5) transformed = vec3(0.31, 1.9, 0.0);
    vec3 home = instanceMatrix[3].xyz, away = vec3(0.0); float near = 0.0, hop = 0.0;
    for (int i = 0; i < 4; i++) { // cheer louder as trucks come close, and leap clear if one leaves the road
      vec3 d = home - uT[i]; float l = length(d.xz);
      near = max(near, 1.0 - smoothstep(14.0, 55.0, length(d)));
      float k = (1.0 - smoothstep(2.5, 8.0, l)) * (1.0 - smoothstep(4.0, 8.0, abs(d.y)));
      away += vec3(d.x, 0.0, d.z) / max(l, 0.3) * k * 5.5; hop = max(hop, k);
    }
    float ph = aWho.x, sp = 5.0 + 3.0 * aWho.z, hype = 0.25 + 0.75 * near;
    float wave = sin(uTime * sp + ph);
    if (aLimb > 0.5) { // swing the arm about the shoulder; some people keep one arm down until a truck passes
      float side = aLimb < 1.5 ? -1.0 : 1.0, rest = aWho.w > 0.5 ? 2.6 : 0.35;
      float ang = -side * ((aLimb < 1.5 ? mix(rest, 0.3, near) : 0.3) + wave * 0.45 * hype);
      vec2 c = vec2(0.29 * side, 1.4), q = transformed.xy - c;
      transformed.xy = c + vec2(q.x * cos(ang) - q.y * sin(ang), q.x * sin(ang) + q.y * cos(ang));
    }
    transformed.x += sin(uTime * sp * 0.5 + ph) * 0.06 * transformed.y;
    transformed.y += abs(wave) * 0.45 * hype * step(0.3, aWho.z + near * 0.6);
    mat3 turn = mat3(instanceMatrix); float sc = dot(turn[0], turn[0]);
    away.y = sin(min(hop, 1.0) * 3.14159) * 1.6;
    transformed += (away * turn) / sc;`);
};
const SKIN = [0xf3c9a5, 0xd9a074, 0xa8714a, 0x7a4a2c, 0x54321f], SHIRT = [0xff4136, 0xffb300, 0x2e9bff, 0x35c759, 0xff5fa8, 0xffffff, 0x9b5cff, 0xff7a1a, 0x18c7c0];
const any = (a) => a[Math.floor(Math.random() * a.length)];
export function addPeople(world, list, shadows) { // list: {x, y, z, a}
  if (!list.length) return;
  const n = list.length, g = person.clone(), im = new THREE.InstancedMesh(g, peopleMat, n);
  const who = new Float32Array(n * 4), skin = new Float32Array(n * 3), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  list.forEach((p, i) => {
    const s = rand(1.02, 1.42); // slightly oversized so they read well at speed
    im.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.a + rand(-0.25, 0.25)), new THREE.Vector3(s, s, s)));
    im.setColorAt(i, c.set(any(SHIRT)));
    who.set([rand(0, 6.28), Math.random(), Math.random(), Math.random()], i * 4);
    c.set(any(SKIN)); skin.set([c.r, c.g, c.b], i * 3);
  });
  g.setAttribute('aWho', new THREE.InstancedBufferAttribute(who, 4)); g.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skin, 3));
  im.castShadow = shadows; im.frustumCulled = false; im.userData.full = n; im.count = thin ? Math.ceil(n / 2) : n; world.add(im); crowds.push(im);
}
// Slow device: draw half of the people.
let thin = false, crowds = [];
export function thinCrowd() { thin = true; crowds.forEach((c) => { c.count = Math.ceil(c.userData.full / 2); }); }
export function fullCrowd() { thin = false; crowds.forEach((c) => { c.count = c.userData.full; }); }
export const clearCrowd = () => { crowds = []; };

/* Inflatable tube dancers and flags */
const tube = merge([
  [new THREE.CylinderGeometry(0.42, 0.5, 6, 9, 14, true).translate(0, 3, 0), 0, 0], [new THREE.SphereGeometry(0.46, 9, 6).translate(0, 6.1, 0), 0, 0],
  [new THREE.CylinderGeometry(0.16, 0.2, 2.2, 6, 5).rotateZ(1.2).translate(-1.25, 4.6, 0), 0, 1], [new THREE.CylinderGeometry(0.16, 0.2, 2.2, 6, 5).rotateZ(-1.2).translate(1.25, 4.6, 0), 0, 2],
  [new THREE.SphereGeometry(0.1, 6, 5).translate(-0.17, 6.2, -0.4), 1, 0], [new THREE.SphereGeometry(0.1, 6, 5).translate(0.17, 6.2, -0.4), 1, 0],
  [new THREE.BoxGeometry(1.5, 0.7, 1.5).translate(0, 0.3, 0), 1, 3],
]);
const tubeMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
const HEAD = '#include <common>\nuniform float uTime; attribute float aCat, aLimb;';
tubeMat.onBeforeCompile = (s) => {
  s.uniforms.uTime = uni.uTime;
  s.vertexShader = s.vertexShader.replace('#include <common>', HEAD)
    .replace('#include <color_vertex>', '#include <color_vertex>\nif (aCat > 0.5) vColor.rgb = vec3(0.03);')
    .replace('#include <begin_vertex>', `vec3 transformed = position;
    if (aLimb < 2.5) {
      float ph = instanceMatrix[3].x + instanceMatrix[3].z, k = position.y / 6.0, t = uTime * 3.4 + ph;
      if (aLimb > 0.5) transformed.y += sin(t * 2.1 + position.x) * abs(position.x) * 0.55;
      transformed.x += (sin(t - k * 3.0) * 1.1 + sin(t * 0.43) * 0.7) * k * k * 1.6;
      transformed.z += cos(t * 0.8 - k * 2.2) * k * k * 1.2;
      transformed.y -= (0.5 + 0.5 * sin(t * 0.9)) * k * k * 1.3;
    }`);
};
const flag = merge([[cyl(0.07, 0.09, 7, 6, 0, 3.5), 1, 0], [new THREE.PlaneGeometry(3, 1.6, 10, 1).translate(1.55, 6.1, 0), 0, 1]]);
const flagMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
flagMat.onBeforeCompile = (s) => {
  s.uniforms.uTime = uni.uTime;
  s.vertexShader = s.vertexShader.replace('#include <common>', HEAD)
    .replace('#include <color_vertex>', '#include <color_vertex>\nif (aCat > 0.5) vColor.rgb = vec3(0.75);')
    .replace('#include <begin_vertex>', `vec3 transformed = position;
    if (aLimb > 0.5) { float w = sin(position.x * 2.6 - uTime * 7.0 + instanceMatrix[3].x); transformed.z += w * 0.16 * position.x; transformed.y += cos(position.x * 2.0 - uTime * 6.0) * 0.05 * position.x; }`);
};
// three caches programs by onBeforeCompile source, which differs per material here.
export function addWavers(world, kind, list, shadows) {
  if (!list.length) return;
  const im = new THREE.InstancedMesh((kind === 'tube' ? tube : flag).clone(), kind === 'tube' ? tubeMat : flagMat, list.length), m = new THREE.Matrix4(), c = new THREE.Color();
  list.forEach((p, i) => { im.setMatrixAt(i, m.makeRotationY(p.a || 0).setPosition(p.x, p.y, p.z)); im.setColorAt(i, c.set(SHIRT[(i * 2) % SHIRT.length])); });
  im.castShadow = shadows; im.frustumCulled = false; world.add(im);
}
