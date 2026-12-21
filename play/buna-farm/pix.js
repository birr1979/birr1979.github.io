// Small pixel-art helpers shared by the themes. Everything is drawn at 180x200 and scaled up crisp.
'use strict';
window.PIX = (() => {
  const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  function disc(g, cx, cy, r, c) { g.fillStyle = c; for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); } }
  const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  const SKIN = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#6b4226', '#4a2f1b'];
  const HAIR = ['#2b1a12', '#1a1110', '#5a3a1e', '#a0522d', '#e8c36a', '#3b2b25', '#111'];
  const SHIRT = ['#ff6f61', '#4ea8de', '#5ee08a', '#ffb703', '#b388eb', '#f78fb3', '#2ec4b6', '#e76f51', '#90be6d'];
  const PANTS = ['#2b3a55', '#3d405b', '#5b4636', '#264653', '#4a4e69'];

  // A standing or walking person. x = centre, y = feet. o: { skin, hair, shirt, pants, hat, walk, hold, sit, arm }
  function person(g, x, y, o) {
    x = Math.round(x); y = Math.round(y);
    const sk = o.skin, step = o.walk ? Math.round(Math.sin(o.walk) * 1.5) : 0;
    if (o.sit) {
      R(g, x - 3, y - 3, 7, 3, o.pants); // folded legs
      R(g, x - 3, y - 10, 7, 7, o.shirt);
      R(g, x - 2, y - 15, 5, 5, sk);
      R(g, x - 2, y - 16, 5, 2, o.hair); if (o.scarf) { R(g, x - 3, y - 17, 7, 3, o.scarf); R(g, x - 3, y - 15, 1, 3, o.scarf); R(g, x + 3, y - 15, 1, 3, o.scarf); }
      R(g, x - 1, y - 13, 1, 1, '#1b1b1b'); R(g, x + 1, y - 13, 1, 1, '#1b1b1b');
      if (o.hold) { R(g, x + 3, y - 7, 2, 2, o.hold); }
      return;
    }
    R(g, x - 3 + Math.max(0, step), y - 5, 2, 5, o.pants); R(g, x + 1 - Math.max(0, -step), y - 5, 2, 5, o.pants);
    R(g, x - 3, y - 11, 7, 7, o.shirt);
    R(g, x - 4, y - 10, 1, 4, o.shirt); R(g, x + 4, y - 10 + (o.arm || 0), 1, 4, o.shirt);
    R(g, x - 2, y - 16, 5, 5, sk);
    R(g, x - 2, y - 17, 5, 2, o.hair);
    R(g, x - 1, y - 14, 1, 1, '#1b1b1b'); R(g, x + 1, y - 14, 1, 1, '#1b1b1b');
    if (o.hat === 'chef') { R(g, x - 3, y - 19, 7, 2, '#fff'); R(g, x - 2, y - 22, 5, 3, '#fff'); }
    else if (o.hat === 'cap') { R(g, x - 3, y - 18, 6, 2, o.capC || '#e63946'); R(g, x + 2, y - 17, 3, 1, o.capC || '#e63946'); }
    else if (o.scarf) { R(g, x - 3, y - 18, 7, 3, o.scarf); R(g, x - 3, y - 16, 1, 4, o.scarf); R(g, x + 3, y - 16, 1, 4, o.scarf); }
    if (o.hold) { R(g, x + 4, y - 8, 3, 3, o.hold); R(g, x + 4, y - 9, 3, 1, '#fff'); }
  }
  // Upper body only, for people inside a window.
  function bust(g, x, y, o) {
    R(g, x - 4, y - 6, 9, 6, o.shirt); R(g, x - 2, y - 11, 5, 5, o.skin); R(g, x - 2, y - 12, 5, 2, o.hair);
    R(g, x - 1, y - 9, 1, 1, '#1b1b1b'); R(g, x + 1, y - 9, 1, 1, '#1b1b1b');
    if (o.hat === 'chef') { R(g, x - 3, y - 14, 7, 2, '#fff'); R(g, x - 2, y - 17, 5, 3, '#fff'); }
    if (o.scarf) { R(g, x - 3, y - 13, 7, 3, o.scarf); }
    if (o.arm !== undefined) R(g, x + 4, y - 5 + o.arm, 3, 2, o.skin);
  }
  function cloud(g, x, y, c) { R(g, x, y + 3, 22, 5, c); R(g, x + 4, y, 9, 4, c); R(g, x + 12, y + 1, 7, 3, c); }
  function sparkle(g, x, y, s, c) { R(g, x - s, y, s * 2 + 1, 1, c); R(g, x, y - s, 1, s * 2 + 1, c); }
  // A tiny 3x5 pixel font for signs.
  const FONT = { A: '0205070505', B: '0605060506', C: '0304040403', D: '0605050506', E: '0704060407', F: '0704060404', G: '0304050503', H: '0505070505', I: '0702020207', K: '0505060505', L: '0404040407', M: '0507070505', N: '0607050505', O: '0205050502', P: '0605060404', R: '0605060505', S: '0304020106', T: '0702020202', U: '0505050507', V: '0505050502', W: '0505070705', Y: '0505020202', J: '0101010502', Q: '0205050603', X: '0505020505', Z: '0701020407', "'": '0202000000', ' ': '0000000000', '$': '0306020306' };
  function text(g, s, x, y, c) {
    s = s.toUpperCase(); let cx = Math.round(x - (s.length * 4 - 1) / 2);
    for (const ch of s) { const f = FONT[ch] || FONT[' '];
      for (let r = 0; r < 5; r++) { const bits = parseInt(f.substr(r * 2, 2), 16); for (let b = 0; b < 3; b++) if (bits & (4 >> b)) R(g, cx + b, y + r, 1, 1, c); }
      cx += 4; }
  }
  return { R, disc, hash, person, bust, cloud, sparkle, text, SKIN, HAIR, SHIRT, PANTS };
})();
