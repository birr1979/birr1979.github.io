// Buna Farm: coffee bushes grow red cherries, you roast them over the fire, then pour buna for the guests.
'use strict';
(() => {
  const { R, disc, hash, person, bust, cloud, sparkle, text, SKIN, HAIR, PANTS } = window.PIX;
  const DRESS = ['#ffffff', '#fdf6e3', '#ffffff', '#f4ecd8'];
  const TIBEB = ['#1f9d55', '#e8b100', '#d7263d', '#2a6fdb', '#7b3fa0'];

  let served = 0, lastSold = 99; const cupT = {};
  const guest = (i) => ({ skin: SKIN[2 + Math.floor(hash(i * 7 + 3) * 5)], hair: HAIR[Math.floor(hash(i * 5 + 1) * 3)], shirt: DRESS[i % DRESS.length],
    pants: PANTS[i % PANTS.length], scarf: hash(i * 9 + 2) < 0.45 ? '#ffffff' : null, band: TIBEB[Math.floor(hash(i * 13) * TIBEB.length)] });

  function bush(g, x, y, t, i, ripe) {
    const sway = Math.round(Math.sin(t * 1.5 + i) * 0.6);
    R(g, x - 1, y - 4, 2, 4, '#6b4a2b');
    disc(g, x + sway, y - 10, 7, '#2f6b3a'); disc(g, x - 3 + sway, y - 12, 4, '#3f8a4a'); disc(g, x + 3 + sway, y - 8, 3, '#3f8a4a');
    for (let k = 0; k < ripe; k++) { const a = hash(i * 31 + k) * 6.28, r = 2 + hash(i * 17 + k) * 4;
      R(g, x + sway + Math.cos(a) * r, y - 10 + Math.sin(a) * r, 2, 2, k % 3 ? '#d7263d' : '#ff5470'); }
  }
  // The goat: legend says goats found coffee first. Tap for a lucky bonus.
  function goat(g, v, t) {
    const happy = v.pet < 2, x = 38, y = 138, hop = happy ? Math.round(Math.abs(Math.sin(t * 9)) * 2) : 0, graze = !happy && Math.sin(t * 0.8) > 0.3 ? 3 : 0;
    R(g, x + 1, y - 3, 1, 3, '#5a4a3a'); R(g, x + 3, y - 3, 1, 3, '#5a4a3a'); R(g, x + 7, y - 3, 1, 3, '#5a4a3a'); R(g, x + 9, y - 3, 1, 3, '#5a4a3a');
    R(g, x, y - 8 - hop, 11, 5, '#f4efe6'); R(g, x + 3, y - 8 - hop, 4, 3, '#8b6a4e');
    R(g, x + 10, y - 12 - hop + graze, 5, 5, '#f4efe6'); R(g, x + 10, y - 14 - hop + graze, 1, 2, '#6b5a4a'); R(g, x + 13, y - 14 - hop + graze, 1, 2, '#6b5a4a');
    R(g, x + 13, y - 10 - hop + graze, 1, 1, '#1b1b1b'); R(g, x + 12, y - 7 - hop + graze, 2, 2, '#d8d0c0');
    R(g, x - 2, y - 9 - hop, 2, 2, '#f4efe6');
    if (v.petReady && !happy && Math.floor(t * 2) % 2) sparkle(g, x + 18, y - 16, 1, '#ffe066');
  }
  function cup(g, x, y) { R(g, x, y, 3, 2, '#ffffff'); R(g, x, y + 2, 3, 1, '#e7dccb'); }

  // The farm grows: a round hut with a straw roof on the far hills for each expansion,
  // and the Grand Buna House once the goal is bought.
  const HOUSES = [[10, 52], [28, 47], [46, 52], [132, 49], [152, 46], [170, 52], [66, 50], [84, 47], [102, 51], [118, 46]];
  const arrived = []; let firstFrame = true;
  function hut(g, x, y, i) {
    R(g, x - 5, y - 6, 11, 7, ['#f1e3c6', '#e8d2a8', '#f6ead2'][i % 3]); R(g, x - 5, y - 3, 11, 1, '#c1272d');
    R(g, x - 7, y - 9, 15, 3, '#b8893a'); R(g, x - 5, y - 11, 11, 2, '#c99a48'); R(g, x - 2, y - 13, 5, 2, '#d8aa55'); R(g, x, y - 15, 1, 2, '#6b4a2b');
    R(g, x - 1, y - 3, 3, 4, '#5a3a1e');
  }
  function grandHouse(g, t) {
    const x = 88, y = 58;
    R(g, x - 22, y - 16, 44, 16, '#f6ead2'); R(g, x - 22, y - 10, 44, 2, '#078930'); R(g, x - 22, y - 8, 44, 2, '#fcdd09'); R(g, x - 22, y - 6, 44, 2, '#da121a');
    R(g, x - 26, y - 22, 52, 6, '#b8893a'); R(g, x - 20, y - 27, 40, 5, '#c99a48'); R(g, x - 12, y - 31, 24, 4, '#d8aa55'); R(g, x - 1, y - 36, 2, 5, '#6b4a2b');
    R(g, x - 3, y - 6, 6, 6, '#5a3a1e'); R(g, x - 15, y - 14, 5, 4, '#ffd27a'); R(g, x + 10, y - 14, 5, 4, '#ffd27a');
    for (let i = 0; i < 3; i++) { const k = (t * 0.5 + i / 3) % 1; R(g, x + 6 + Math.sin(t * 2 + i) * 2, y - 36 - k * 12, 2, 2, `rgba(255,255,255,${0.7 - k * 0.7})`); }
    if (Math.floor(t * 2) % 2) sparkle(g, x - 28, y - 26, 1, '#fff3a0'); else sparkle(g, x + 28, y - 20, 1, '#fff3a0');
  }

  // The day moves on as the farm grows: dawn on the first hillside, starry night when buna reaches the world.
  // sky bands, sun/moon, far hill, near hill, field, terrace line, grass, landmark, night
  const LOC = [
    { sky: ['#ffb88c', '#ffc49c', '#ffd0ad', '#ffdcbf', '#ffe8d2'], sun: [132, 24, '#fff1b8', '#fff8d8'], h1: '#9db58f', h2: '#7aa06c', field: ['#86b46a', '#729f58', '#9cc77e'], grass: ['#3f8f3a', '#5fb85a', '#2f7a2c'] },
    { sky: ['#9fd8ff', '#b0dfff', '#c1e6ff', '#d2edff', '#e3f4ff'], sun: [120, 18, '#fff6c8', '#fffbe6'], h1: '#8fb886', h2: '#6da064', field: ['#86b46a', '#729f58', '#9cc77e'], grass: ['#3f8f3a', '#5fb85a', '#2f7a2c'], mark: 'terraces' },
    { sky: ['#8fd0ff', '#a2d8ff', '#b5e0ff', '#c8e8ff', '#dbf0ff'], sun: [100, 14, '#fffbe0', '#ffffff'], h1: '#8fb886', h2: '#6da064', field: ['#8cbc6e', '#76a55c', '#a2cd84'], grass: ['#43963e', '#64be5e', '#327f2f'], mark: 'stream' },
    { sky: ['#80c8ff', '#94d1ff', '#a8daff', '#bce3ff', '#d0ecff'], sun: [80, 12, '#fffbe0', '#ffffff'], h1: '#93b88a', h2: '#6f9e66', field: ['#8cbc6e', '#76a55c', '#a2cd84'], grass: ['#43963e', '#64be5e', '#327f2f'], mark: 'town' },
    { sky: ['#7cc2f5', '#90ccf7', '#a4d6f9', '#b8e0fb', '#cceafd'], sun: [60, 14, '#fffbe0', '#ffffff'], h1: '#93b88a', h2: '#6f9e66', field: ['#8cbc6e', '#76a55c', '#a2cd84'], grass: ['#43963e', '#64be5e', '#327f2f'], mark: 'city' },
    { sky: ['#f9c784', '#fad093', '#fbd9a3', '#fce2b3', '#fdebc3'], sun: [44, 22, '#fff0b0', '#fff8d8'], h1: '#a7b07a', h2: '#7f9a5c', field: ['#8fb466', '#7a9e52', '#a5c77c'], grass: ['#4a8f36', '#68b050', '#377a28'], mark: 'export' },
    { sky: ['#ff9e6d', '#ffae7a', '#ffbe88', '#ffce98', '#ffdeaa'], sun: [30, 34, '#ffd27a', '#ffe7a8'], h1: '#a58f6c', h2: '#7f8a52', field: ['#86a85e', '#71904c', '#9cbd74'], grass: ['#447f32', '#5f9f48', '#336a25'], mark: 'festival' },
    { sky: ['#ff7f6a', '#ff9070', '#ffa478', '#ffb784', '#ffca92'], sun: [24, 44, '#ffb35c', '#ffd08a'], h1: '#9a7a6a', h2: '#76704c', field: ['#7d9a58', '#698448', '#92b06c'], grass: ['#3f752f', '#578f43', '#2f6123'], mark: 'plane' },
    { sky: ['#5a3d7a', '#7a4a86', '#a35a8a', '#d0708a', '#f29a8a'], sun: [20, 52, '#ff8a5c', '#ffb080'], h1: '#6c5a78', h2: '#55604a', field: ['#6c8650', '#5a7242', '#80a062'], grass: ['#356a2a', '#4c843c', '#285720'], mark: 'balloons' },
    { sky: ['#0e1430', '#141b3e', '#1b234c', '#222c5a', '#2a3668'], moon: true, h1: '#2f3d4c', h2: '#2a4436', field: ['#3f5f3a', '#34512f', '#4d7046'], grass: ['#22482a', '#2f5e36', '#1a3a20'], mark: 'museum', night: true },
    { sky: ['#0a0c24', '#10123a', '#171a4e', '#1e2262', '#262b76'], moon: true, h1: '#283548', h2: '#233c32', field: ['#3a5836', '#2f4b2c', '#486a42'], grass: ['#1f4428', '#2b5934', '#17361e'], mark: 'world', night: true },
  ];
  const starsAt = (g, t, n) => { for (let i = 0; i < n; i++) R(g, hash(i * 7 + 3) * 180, 2 + hash(i * 13 + 5) * 40, 1, 1, Math.sin(t * 2 + i) > 0.5 ? '#ffffff' : 'rgba(255,255,255,.5)'); };
  function backdrop(g, t, L) {
    for (let i = 0; i < 5; i++) R(g, 0, i * 12, 180, 12, L.sky[i]);
    const M = L.mark;
    if (L.night) { starsAt(g, t, M === 'world' ? 90 : 50); disc(g, 140, 16, 7, '#f6f1d8'); disc(g, 143, 14, 6, L.sky[1]); }
    else { const [sx, sy, c1, c2] = L.sun; disc(g, sx, sy, 9, c1); disc(g, sx, sy, 7, c2);
      cloud(g, ((t * 2) % 230) - 30, 12, L.sky[4]); cloud(g, ((t * 1.4 + 120) % 230) - 30, 22, L.sky[3]); }
    if (M === 'city') for (let i = 0, x = 96; x < 176; i++) { const w = 6 + Math.floor(hash(i + 7) * 6), h = 14 + Math.floor(hash(i + 19) * 20); R(g, x, 50 - h, w, h, i % 2 ? '#8ea3b8' : '#7d93aa'); for (let y = 52 - h; y < 46; y += 4) R(g, x + 2, y, w - 4, 1, '#d6e4f2'); x += w + 1; }
    if (M === 'balloons') for (let i = 0; i < 3; i++) { const bx = 40 + i * 45 + Math.sin(t * 0.3 + i) * 6, by = 14 + i * 5 + Math.sin(t * 0.8 + i) * 2;
      disc(g, bx, by, 5, TIBEB[i]); R(g, bx - 5, by, 11, 1, TIBEB[(i + 2) % 5]); R(g, bx - 1, by + 7, 3, 2, '#8a5a2e'); R(g, bx - 2, by + 5, 1, 2, '#6b4a2b'); R(g, bx + 2, by + 5, 1, 2, '#6b4a2b'); }
    if (M === 'plane') { const k = (t * 0.07) % 1, px = -30 + k * 240, py = 30 - k * 20; R(g, px, py, 20, 3, '#ffffff'); R(g, px + 1, py - 3, 3, 3, '#078930'); R(g, px + 7, py + 2, 7, 2, '#dcdcdc'); R(g, px + 17, py, 3, 1, '#2a1a10'); }
    if (M === 'festival') { const k = (t * 0.5) % 1, fx = 70 + (Math.floor(t * 0.5) % 3) * 25; if (k > 0.2) for (let i = 0; i < 10; i++) { const a = i * 0.63, d = (k - 0.2) * 18; R(g, fx + Math.cos(a) * d, 14 + Math.sin(a) * d, 1, 1, ['#fcdd09', '#da121a', '#078930'][i % 3]); } }
    if (M === 'world') { const k = (t * 0.3) % 1; if (k < 0.3) { const sx = 20 + k * 300, sy = 6 + k * 50; R(g, sx, sy, 3, 1, '#fff'); R(g, sx - 5, sy - 1, 5, 1, 'rgba(255,255,255,.5)'); }
      // a golden jebena (coffee pot) among the stars
      const gx = 62, gy = 10, c = Math.sin(t * 2) > 0 ? '#ffe680' : '#ffc145';
      disc(g, gx, gy + 12, 9, 'rgba(255,200,90,.15)'); disc(g, gx, gy + 13, 6, c); disc(g, gx, gy + 13, 4, '#171a4e');
      R(g, gx - 1, gy + 2, 3, 6, c); R(g, gx - 2, gy, 5, 2, c);
      for (let k = 0; k < 6; k++) R(g, gx + 5 + k, gy + 11 - k, 2, 1, c);
      for (let k = 0; k < 6; k++) R(g, gx - 6 - (k < 3 ? k : 5 - k), gy + 5 + k * 1.6, 1, 2, c);
      sparkle(g, gx + 10, gy - 4, 1 + (Math.floor(t * 3) % 2), '#fff3a0'); }
    if (M === 'town') for (let i = 0; i < 9; i++) { const x = 96 + i * 9, y = 26 + Math.round(Math.abs(4 - i) * 2.5); R(g, x, y, 8, 22, ['#f6ead2', '#e9c46a', '#a8dadc', '#f4a261', '#ffffff'][i % 5]); R(g, x - 1, y - 2, 10, 2, '#9aa3ad'); for (let wy = y + 3; wy < y + 14; wy += 5) R(g, x + 2, wy, 2, 2, '#5a3a1e'); }
    if (M === 'town') { R(g, 132, 8, 4, 18, '#d9cfb8'); R(g, 131, 6, 6, 3, '#9aa3ad'); disc(g, 134, 13, 2, '#ffffff'); R(g, 134, 12, 1, 2, '#2a1a10'); R(g, 134, 13, 2, 1, '#2a1a10'); }
    if (M === 'museum') { const x = 92, y = 20; R(g, x - 22, y, 44, 30, '#d9cfb8'); R(g, x - 25, y - 4, 50, 4, '#bfb399'); for (let i = 0; i < 12; i++) R(g, x - 24 + i * 2, y - 5 - Math.min(i, 11 - i), 50 - i * 4 > 0 ? 2 : 0, 1, '#bfb399');
      for (let k = 1; k < 7; k++) R(g, x - 3 * k, y - 4 - (7 - k), 6 * k, 1, '#cfc4a8'); for (let i = 0; i < 7; i++) R(g, x - 19 + i * 6, y + 2, 2, 26, '#efe6d2'); R(g, x - 4, y - 9, 8, 3, '#ffc145'); if (L.night) R(g, x - 22, y + 2, 44, 26, 'rgba(255,210,120,.12)'); }
    for (let x = 0; x < 180; x++) { const h1 = 22 + Math.sin(x * 0.045) * 9 + Math.sin(x * 0.13 + 1) * 4; R(g, x, 64 - h1, 1, h1, L.h1); }
    if (M === 'stream') { for (let y = 36; y < 60; y++) { const x = 40 + Math.sin(y * 0.3) * 4 + (y - 36) * 0.6; R(g, x, y, 2, 1, (Math.floor(t * 8) + y) % 3 ? '#7cc7ff' : '#c8ecff'); }
      for (let i = 0; i < 3; i++) { R(g, 60 + i * 12, 40 + i, 9, 2, '#8a5a2e'); for (let k = 0; k < 4; k++) R(g, 61 + i * 12 + k * 2, 39 + i, 1, 1, '#d7263d'); } }
    if (M === 'terraces') for (let y = 30; y < 58; y += 5) for (let x = 100; x < 176; x += 6) R(g, x + (y % 2) * 3, y, 4, 1, '#7aa572');
    for (let x = 0; x < 180; x++) { const h2 = 12 + Math.sin(x * 0.06 + 2) * 6 + Math.sin(x * 0.2) * 2; R(g, x, 66 - h2, 1, h2, L.h2); }
    if (M === 'export') { R(g, 0, 56, 180, 3, '#b58e5c'); const k = (t * 0.06) % 1, tx = -20 + k * 220; R(g, tx, 50, 14, 6, '#078930'); R(g, tx + 14, 52, 5, 4, '#fcdd09'); R(g, tx + 15, 52, 3, 2, '#cfefff'); for (let i = 0; i < 3; i++) R(g, tx + 1 + i * 4, 47, 3, 3, '#c8a26b'); R(g, tx + 2, 56, 2, 2, '#222'); R(g, tx + 14, 56, 2, 2, '#222'); }
    R(g, 0, 60, 180, 82, L.field[0]);
    for (let y = 66; y < 140; y += 11) { R(g, 0, y, 180, 2, L.field[1]); R(g, 0, y + 2, 180, 1, L.field[2]); }
    if (M === 'festival' || L.night) { R(g, 0, 70, 180, 1, '#5b4a3a'); for (let i = 0; i < 15; i++) { const x = 4 + i * 12, on = Math.sin(t * 3 + i) > -0.3; R(g, x, 71, 3, 3, on ? ['#fcdd09', '#da121a', '#078930'][i % 3] : '#5b4a3a'); if (on && L.night) R(g, x - 1, 70, 5, 5, 'rgba(255,220,120,.25)'); } }
  }
  // The hut gets dressed up as the beans get finer.
  function hutDecor(g, t, menu, night) {
    if (menu >= 3) for (const x of [138, 172]) { R(g, x, 130, 5, 4, '#b5563f'); disc(g, x + 2, 128, 2, ['#ff6f91', '#ffcf3f'][x % 2]); R(g, x + 2, 126, 1, 2, '#3f8a4a'); }
    if (menu >= 6) for (let i = 0; i < 5; i++) { const on = Math.sin(t * 3 + i * 1.3) > -0.4; R(g, 142 + i * 7, 97, 2, 2, on ? '#ffe066' : '#8a6a3a'); if (on && night) R(g, 141 + i * 7, 96, 4, 4, 'rgba(255,220,120,.3)'); }
    if (menu >= 9) { R(g, 155, 51, 6, 3, '#ffc145'); R(g, 157, 48, 2, 3, '#ffe680'); }
    if (menu >= 12) { for (let i = 0; i < 6; i++) R(g, 140 + i * 6, 112, 6, 1, '#ffd700'); if (Math.floor(t * 3) % 2) sparkle(g, 136, 100, 1, '#fff3a0'); else sparkle(g, 178, 108, 1, '#fff3a0'); }
    if (menu >= 15) for (let y = 4; y < 38; y += 6) { const w = Math.round(2 + y * 1.25), k = (t * 40 + y * 3) % 70; R(g, 158 - w + k * (w * 2) / 70, 58 + y, 2, 1, '#fff1a8'); }
  }

  window.THEME = {
    id: 'buna-farm', title: 'Buna Farm', logo: '☕',
    tagline: 'Grow coffee on the hills, roast it over the fire and pour buna for the whole village.',
    cur: ' Br', curAfter: true,
    colors: { bg: '#22160f', panel: '#3a2618', card: '#553722', edge: '#1a0f08', accent: '#ffc145', accent2: '#d7263d', text: '#fff6e8', muted: '#e6cfae', ink: '#2a1a10' },
    edge: ['#ffb88c', '#3e7d3a'],
    names: { rawIcon: '🍒', goodsIcon: '☕', needRaw: 'Pick cherries first', goodsFull: 'Tray is full!', needGoods: 'No coffee ready', rawFull: 'Basket full!', boost: 'Market day! ×3', petBoost: 'Happy goat! ×1.5', endlessGoal: '♾️ Endless farm' },
    tabs: ['Farm', 'Roast', 'Serve', 'Grow'],
    modes: { classic: 'Classic', hands: 'Hands only', tiny: 'Small plot', endless: 'Endless' },
    up: {
      unit: { icon: '🌱', name: 'Plant a coffee bush', short: 'bushes', verb: 'Plant', desc: 'Grows red cherries on its own' },
      speed: { icon: '💧', name: 'Better watering', desc: 'Bushes grow faster' },
      capA: { icon: '🧺', name: 'Bigger basket', desc: 'Holds more cherries' },
      tapB: { icon: '🔥', name: 'Wider roasting pan', desc: 'Roast more per tap' },
      helpB: { icon: '🧑🏾‍🍳', name: 'Roaster', desc: 'Roasts for you' },
      capB: { icon: '🪵', name: 'Bigger rekebot', desc: 'Holds more cups' },
      menu: { icon: '🫘', name: 'Finer beans', desc: 'Guests pay more' },
      tapC: { icon: '🫖', name: 'Bigger jebena', desc: 'Pour more per tap' },
      helpC: { icon: '🧕🏾', name: 'Host', desc: 'Pours for the guests' },
      expand: { icon: '⛰️', name: 'Grow the farm', doneDesc: 'Your coffee is known everywhere' },
      goal: { icon: '🏡', name: 'The Grand Buna House', desc: 'Open the grand coffee house and retire to the hills', doneDesc: 'Open! Everyone is invited' },
    },
    tiers: ['House blend', 'Jimma', 'Limu', 'Lekempti', 'Guji', 'Sidama', 'Yirgacheffe', 'Harar', 'Kaffa forest', 'Bale wild',
      'Sidama reserve', 'Yirgacheffe grand', 'Harar royal', 'Kaffa ancient', 'Golden cup', 'Legend cup', 'Mythic cup'],
    expand: [
      { icon: '⛰️', name: 'Second hillside', desc: 'More slopes for more bushes' },
      { icon: '💦', name: 'Washing station', desc: 'Clean beans, faster work' },
      { icon: '🏘️', name: 'Town café', desc: 'A café in the market town' },
      { icon: '🏙️', name: 'City café', desc: 'Busy streets, busy cups' },
      { icon: '🚢', name: 'Export house', desc: 'Your beans travel the world' },
      { icon: '🎉', name: 'Coffee festival', desc: 'The whole region comes' },
      { icon: '✈️', name: 'Airport café', desc: 'One last cup before flying' },
      { icon: '🌍', name: 'World tour', desc: 'Buna in every capital' },
      { icon: '🏛️', name: 'Coffee museum', desc: 'Where coffee began' },
      { icon: '✨', name: 'Buna for the world', desc: 'Every table, every morning' },
    ],
    guide: { icon: '🫖', lines: {
      buyUnit: "Selam! I'm Little Jebena. Tap <b>Plant a coffee bush</b> below. The first one is free!",
      tapB: 'Cherries are ripening. Tap the <b>fire</b> to roast them!',
      tapC: 'Smells wonderful! Tap the <b>guests</b> to pour buna.',
      upgrade: 'You earned birr! Spend it below. A <b>Roaster</b> and a <b>Host</b> tap for you.',
      goal: 'Your goal: open <b>{goal}</b> for <b>{cost}</b>. The clock is running!',
      hands: 'Hands only: no helpers allowed. Reach <b>{goal}</b> for <b>{cost}</b>!',
      endless: 'Endless: no finish line. Grow the biggest farm you can!',
      tiny: 'Small plot: the basket and rekebot hold very little. Reach <b>{goal}</b> for <b>{cost}</b>!',
      pet: 'Psst! Tap <b>the goat</b>. Goats found coffee first, so they say. A happy goat brings luck.',
      fullA: 'The basket is <b>FULL</b>. Tap the fire or hire a <b>Roaster</b>.',
      fullB: 'The rekebot is <b>FULL</b>. Tap the guests or hire a <b>Host</b>.',
      gold: 'A <b>golden cherry</b>! Tap it quickly for a bonus.',
      away: 'The farm kept working while you were away. It made',
    } },
    endTitle: 'The Grand Buna House is open!',
    music: { root: 196, scale: [0, 4, 5, 7, 11], bpm: 84, lead: 'triangle', bass: 'sine', seed: 23 },
    zones: { a: [2, 58, 88, 82], b: [92, 52, 88, 88], c: [0, 142, 180, 58] },
    labels: { raw: [44, 146], goods: [136, 146] },
    goldArea: [20, 44, 140, 90],
    pet: { zone: [34, 118, 26, 22] },

    draw(g, v) {
      const t = v.t;
      const L = LOC[Math.min(v.expand, LOC.length - 1)];
      backdrop(g, t, L);
      R(g, 0, 140, 180, 60, L.grass[0]);
      for (let i = 0; i < 90; i++) R(g, 1 + hash(i * 3) * 177, 141 + hash(i * 7) * 56, 1, 2, i % 2 ? L.grass[1] : L.grass[2]);
      v.snap(); // background done: its edge columns fill wide screens
      // the farm grows: little houses on the far hills
      if (v.expand < arrived.length) arrived.length = v.expand;
      for (let i = 0; i < v.expand; i++) { if (arrived[i] === undefined) arrived[i] = firstFrame ? -99 : t;
        const [x, y] = HOUSES[i % HOUSES.length], k = Math.min(1, (t - arrived[i]) / 1.2), rise = Math.round((1 - k) * 10);
        if (i >= HOUSES.length) continue;
        hut(g, x, y + rise, i);
        if (k < 1) for (let j = 0; j < 3; j++) sparkle(g, x - 4 + j * 8, y - 12 - (j % 2) * 3, 1, '#fff3a0'); }
      if (v.done) grandHouse(g, t);
      firstFrame = false;
      // coffee bushes (A)
      const n = Math.min(v.units, 10), ripe = 2 + Math.round((v.capA ? v.raw / v.capA : 0) * 8);
      const at = (i) => (i < 5 ? [12 + i * 16, 96] : [20 + (i - 5) * 16, 118]);
      for (let i = 0; i < n; i++) { const [x, y] = at(i); bush(g, x, y, t, i, v.pA < 0.2 ? 1 : ripe); }
      if (v.units === 0) { R(g, 30, 100, 24, 6, '#6b4a2b'); text(g, 'PLANT', 42, 88, '#3e5f2c'); }
      if (v.units > 10) v.badges.push([46, 108, '🌳 ×' + v.units]);
      if (v.pA < 0.4) for (let k = 0; k < 4; k++) { const q = v.pA / 0.4; R(g, 40 + k * 8 - q * 24, 110 + q * 16 - Math.sin(q * 3.14) * 8, 2, 2, '#d7263d'); }
      goat(g, v, t);
      // basket of cherries
      R(g, 6, 124, 26, 12, '#c8913a'); for (let x = 6; x < 32; x += 3) R(g, x, 124, 1, 12, '#a8742a'); R(g, 6, 129, 26, 1, '#a8742a'); R(g, 5, 123, 28, 2, '#8a5a24');
      const fb = v.capA ? Math.min(1, v.raw / v.capA) : 0;
      for (let i = 0; i < Math.round(fb * 16); i++) R(g, 8 + (i % 8) * 3, 121 - Math.floor(i / 8) * 2, 2, 2, i % 3 ? '#d7263d' : '#ff5470');

      // tukul hut
      R(g, 140, 94, 36, 40, '#c9a26b'); R(g, 140, 94, 36, 2, '#a8814d');
      for (let i = 0; i < 6; i++) R(g, 140 + i * 6, 112, 6, 3, TIBEB[i % TIBEB.length]);
      R(g, 152, 116, 12, 18, '#4a3018');
      for (let y = 0; y < 38; y++) { const w = Math.round(2 + y * 1.25); R(g, 158 - w, 58 + y, w * 2, 1, y % 4 ? '#8c6a3c' : '#a07c48'); }
      R(g, 157, 54, 2, 5, '#6b4a2b');
      hutDecor(g, t, v.menu, L.night);
      // roasting fire (B)
      const bp = v.pB < 0.4 || v.helpB > 0;
      R(g, 100, 122, 26, 10, '#3a3a3a'); R(g, 102, 121, 22, 2, '#555');
      for (let i = 0; i < 5; i++) { const fl = Math.sin(t * 18 + i * 2) > 0 ? 1 : 0; R(g, 103 + i * 4, 118 - fl, 3, 3, bp ? '#ff9f1c' : '#a54b1a'); if (bp) R(g, 104 + i * 4, 117 - fl, 1, 2, '#ffe066'); }
      R(g, 98, 114, 30, 3, '#4b4b4b'); R(g, 86, 114, 12, 1, '#6b4a2b');
      const roast = bp ? Math.min(1, (t * 0.7) % 1.4) : 1;
      for (let i = 0; i < 8; i++) R(g, 101 + i * 3 + (Math.sin(t * 12 + i) > 0 && bp ? 1 : 0), 112, 2, 2, roast < 0.5 ? '#7a8b3a' : roast < 0.9 ? '#8b5a2b' : '#4a2a12');
      if (bp) for (let i = 0; i < 4; i++) { const k = (t * 0.6 + i / 4) % 1; R(g, 106 + i * 5 + Math.sin(t * 2 + i) * 3, 108 - k * 30, 3, 2, `rgba(255,255,255,${0.55 - k * 0.55})`); }
      if (v.helpB > 0) person(g, 92, 134, { sit: true, skin: SKIN[4], hair: HAIR[0], shirt: '#ffffff', pants: '#5b4636', scarf: '#ffffff' });
      // rekebot with ready cups
      R(g, 112, 134, 30, 3, '#8a5a2e'); R(g, 114, 137, 2, 4, '#6b4223'); R(g, 138, 137, 2, 4, '#6b4223');
      const cg = v.capB ? Math.min(1, v.goods / v.capB) : 0;
      for (let i = 0; i < Math.round(cg * 7); i++) cup(g, 113 + i * 4, 131);
      R(g, 144, 128, 5, 7, '#2a1a10'); R(g, 145, 125, 3, 3, '#2a1a10'); R(g, 149, 129, 2, 1, '#2a1a10');

      // guests on fresh grass (C)
      // popcorn and incense
      R(g, 6, 158, 12, 5, '#c0392b'); for (let i = 0; i < 6; i++) R(g, 7 + i * 2, 156 - (i % 2), 2, 2, '#fff8e1');
      R(g, 166, 160, 6, 4, '#8a5a2e'); for (let i = 0; i < 5; i++) { const k = (t * 0.5 + i / 5) % 1; R(g, 168 + Math.sin(t * 2 + k * 8) * 3, 158 - k * 16, 1, 2, `rgba(240,240,240,${0.7 - k * 0.7})`); }
      if (v.sold < lastSold && v.sold < 0.05) { served++; }
      lastSold = v.sold;
      const q = Math.min(8, 2 + Math.floor(Math.log2(1 + v.units + v.helpC * 2 + v.expand * 3)));
      if (v.sold < 0.05) cupT[served % q] = t;
      for (let i = 0; i < q; i++) { const c = guest(i), x = 26 + (i % 4) * 34 + (i >= 4 ? 17 : 0), y = i < 4 ? 176 : 196;
        R(g, x - 4, y - 1, 9, 2, '#6b4223');
        const has = t - (cupT[i] || -9) < 2.2;
        person(g, x, y - 1, { sit: true, skin: c.skin, hair: c.hair, shirt: c.shirt, pants: c.pants, scarf: c.scarf, hold: has ? '#ffffff' : null });
        R(g, x - 3, y - 4, 7, 1, c.band);
        if (has) { const k = ((t - cupT[i]) * 0.8) % 1; R(g, x + 4, y - 11 - k * 5, 1, 2, `rgba(255,255,255,${0.7 - k * 0.6})`); } }
      if (v.helpC > 0) { const hx = 20 + ((Math.sin(t * 0.6) + 1) / 2) * 140;
        person(g, hx, 188, { skin: SKIN[5], hair: HAIR[1], shirt: '#ffffff', pants: '#3d405b', scarf: '#ffffff', walk: t * 8, hold: '#2a1a10' }); }
      if (v.boost) for (let i = 0; i < 6; i++) sparkle(g, 10 + i * 30 + Math.sin(t * 4 + i) * 4, 150 + (i % 2) * 20, 1, '#ffe066');
    },

    drawGold(g, x, y, t, ttl) {
      if (ttl < 3 && Math.floor(t * 8) % 2) return;
      const r = 5 + Math.round(Math.sin(t * 6));
      disc(g, x, y, r + 3, 'rgba(255,230,140,.45)'); disc(g, x, y, r, '#ffc145'); disc(g, x - 1, y - 1, r - 3, '#fff1a8');
      R(g, x, y - r - 3, 1, 3, '#6b4a2b'); R(g, x + 1, y - r - 4, 4, 2, '#3f8a4a');
      sparkle(g, x - 8, y - 6, 1 + (Math.floor(t * 6) % 2), '#fff'); sparkle(g, x + 8, y + 5, 1, '#fff');
    },
  };
})();
