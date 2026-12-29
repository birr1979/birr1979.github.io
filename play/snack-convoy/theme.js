// Snack Convoy: prep cooks chop ingredients, you grill them in the truck, then serve the line on the street.
'use strict';
(() => {
  const { R, disc, hash, person, bust, cloud, sparkle, text, SKIN, HAIR, SHIRT, PANTS } = window.PIX;

  // Customers: the queue moves up one place each time food is served.
  let served = 0, lastSold = 99, slideT = -9; const leaving = [];
  const who = (id) => ({ skin: SKIN[Math.floor(hash(id * 7 + 1) * SKIN.length)], hair: HAIR[Math.floor(hash(id * 3 + 2) * HAIR.length)],
    shirt: SHIRT[Math.floor(hash(id * 5 + 3) * SHIRT.length)], pants: PANTS[Math.floor(hash(id * 11 + 4) * PANTS.length)], hat: hash(id * 13) < 0.25 ? 'cap' : null,
    capC: SHIRT[Math.floor(hash(id * 17) * SHIRT.length)] });

  const SIGNS = ['FRIES', 'HOT DOGS', 'BURGERS', 'TACOS', 'NOODLES', 'PIZZA', 'NACHOS', 'BBQ', 'SUSHI', 'LOBSTER', 'WAGYU', 'TRUFFLE', 'TASTING', 'FEAST', 'BANQUET', 'LEGEND', 'MYTHIC'];
  // Bun the dog naps under the prep table; tap for a happy bonus.
  function dog(g, v, t) {
    const happy = v.pet < 2, x = 24, y = 136, bob = happy ? Math.round(Math.abs(Math.sin(t * 10))) : 0;
    R(g, x, y - 6 - bob, 11, 5, '#c68642'); R(g, x + 1, y - 2 - bob, 2, 2, '#9c6531'); R(g, x + 8, y - 2 - bob, 2, 2, '#9c6531');
    R(g, x + 9, y - 10 - bob, 6, 5, '#c68642'); R(g, x + 9, y - 11 - bob, 2, 3, '#7a4a22'); R(g, x + 13, y - 8 - bob, 1, 1, '#1b1b1b'); R(g, x + 14, y - 7 - bob, 2, 1, '#3a2a20');
    if (happy) R(g, x + 12, y - 5 - bob, 2, 2, '#ff6f91');
    const wag = Math.sin(t * (happy ? 30 : 4)) > 0; R(g, x - 3, y - (wag ? 9 : 6) - bob, 3, 2, '#c68642');
    if (v.petReady && !happy && Math.floor(t * 2) % 2) sparkle(g, x + 18, y - 14, 1, '#ffe066');
  }
  // Convoy trucks parked on the far road (one per expansion) and the HQ tower once the goal is bought.
  const SLOTS = [2, 29, 56, 142], TRUCK_C = ['#ff6f61', '#5ee08a', '#7cc7ff', '#b388eb', '#ffcf3f'];
  const arrived = []; let firstFrame = true;
  function miniTruck(g, x, y, c, moving, t) {
    const b = moving ? Math.round(Math.abs(Math.sin(t * 14))) : 0, top = y - 15 - b;
    R(g, x, top, 20, 12, c); R(g, x + 20, top + 4, 6, 8, c); R(g, x - 1, top, 1, 12, '#2b2140'); R(g, x, top - 1, 20, 1, '#2b2140');
    R(g, x + 21, top + 5, 4, 3, '#cfefff'); R(g, x + 3, top + 3, 13, 6, '#3b2a22');
    for (let i = 0; i < 4; i++) R(g, x + 2 + i * 4, top + 1, 4, 2, i % 2 ? '#ffffff' : '#ff5a5f');
    if (!moving) for (let i = 0; i < 3; i++) R(g, x + 5 + i * 4, top + 7, 2, 2, '#f4a340');
    R(g, x, top + 12, 26, 1, '#2b2140');
    disc(g, x + 6, y - 2, 2, '#1f1f24'); disc(g, x + 21, y - 2, 2, '#1f1f24');
  }
  function hq(g, t) { // between the money pills and the top-right buttons
    const x = 64;
    R(g, x, 16, 36, 42, '#34435e'); R(g, x, 16, 2, 42, '#283550');
    for (let y = 26; y < 54; y += 6) for (let wx = x + 4; wx < x + 34; wx += 5) R(g, wx, y, 3, 3, hash(wx * 7 + y + Math.floor(t)) > 0.3 ? '#ffe680' : '#5b6d8f');
    R(g, x + 2, 17, 32, 8, '#ff6f61'); text(g, 'SNACK HQ', x + 18, 19, '#ffffff');
    R(g, x + 17, 6, 1, 10, '#dddddd'); R(g, x + 18, 6, 6, 4, Math.sin(t * 5) > 0 ? '#ffcf3f' : '#ffb703');
    if (Math.floor(t * 2) % 2) sparkle(g, x - 4, 20, 1, '#ffe066'); else sparkle(g, x + 40, 28, 1, '#ffe066');
  }
  function food(g, x, y, k) { // a little burger box
    R(g, x, y + 1, 5, 3, '#f4a340'); R(g, x, y + 2, 5, 1, k % 2 ? '#5ee08a' : '#6b3a1f'); R(g, x + 1, y, 3, 1, '#f4a340');
  }

  // Each convoy expansion takes the stand somewhere new (endless mode goes all the way to space).
  // sky bands top to bottom, what stands on the horizon, light (sun/low/moon/earth/none), ground style
  const LOC = [
    { sky: ['#6ec6ff', '#7ccbff', '#8bd1ff', '#9ad7ff', '#aadcff'], back: 'city', light: 'sun' },
    { sky: ['#6ec6ff', '#7ccbff', '#8bd1ff', '#9ad7ff', '#aadcff'], back: 'city', light: 'sun' },
    { sky: ['#74c8ff', '#83cfff', '#93d6ff', '#a3dcff', '#b3e2ff'], back: 'mall', light: 'sun' },
    { sky: ['#5ab9ff', '#6cc2ff', '#80cbff', '#94d4ff', '#a8ddff'], back: 'fair', light: 'sun' },
    { sky: ['#ff8a80', '#ff9e80', '#ffb380', '#ffc890', '#ffdca8'], back: 'tall', light: 'low' },
    { sky: ['#ff6f61', '#ff8a5c', '#ffa45c', '#ffbd6b', '#ffd27f'], back: 'desert', light: 'low', plaza: ['#e8c28e', '#d6aa72'] },
    { sky: ['#4fb0ff', '#62b9ff', '#76c2ff', '#8acbff', '#9ed4ff'], back: 'airport', light: 'sun', plaza: ['#cfd5dc', '#b7bec8'] },
    { sky: ['#0d1838', '#132048', '#1a2a58', '#213468', '#293f78'], back: 'stadium', light: 'moon', plaza: ['#4f9d4a', '#468c42'] },
    { sky: ['#7fd0ff', '#8dd6ff', '#9bdcff', '#a9e2ff', '#b7e8ff'], back: 'sea', light: 'sun', plaza: ['#c99a6b', '#b5875a'], deck: true },
    { sky: ['#04050d', '#070916', '#0a0d1f', '#0d1128', '#111632'], back: 'moon', light: 'earth', plaza: ['#9aa0ab', '#868c98'], road: ['#2a2d36', '#7cf0ff'] },
    { sky: ['#160830', '#240c45', '#36115c', '#4b1670', '#621d82'], back: 'galaxy', light: 'planet', plaza: ['#3a3550', '#2e2a42'], road: ['#1b1830', '#ff6fd8'] },
  ];
  // truck paint by menu: body, stripe, roof trim, rainbow stripe
  const PAINT = [['#ffcf3f', '#ff6f61', '#ffcf3f'], ['#ff7b54', '#ffffff', '#ff9a76'], ['#2ec4b6', '#ffcf3f', '#5fe0d3'],
    ['#9b6bff', '#ff6fd8', '#b796ff'], ['#f0a500', '#7a4a00', '#ffe27a'], ['#e8ecf5', '#7cc7ff', '#ffffff', true]];
  const stars = (g, t, n, top, bot) => { for (let i = 0; i < n; i++) { const x = hash(i * 7 + 3) * 180, y = top + hash(i * 13 + 5) * (bot - top);
    R(g, x, y, 1, 1, Math.sin(t * 2 + i) > 0.6 ? '#ffffff' : 'rgba(255,255,255,.55)'); } };
  function skyline(g, base, hmax, c1, c2, lit, seed) {
    for (let i = 0, x = -4; x < 184; i++) { const w = 12 + Math.floor(hash(i + seed) * 12), h = 12 + Math.floor(hash(i + seed + 40) * hmax), c = i % 2 ? c1 : c2;
      R(g, x, base - h, w, h, c);
      for (let wy = base - h + 3; wy < base - 4; wy += 5) for (let wx = x + 2; wx < x + w - 2; wx += 4) if (hash(wx * 31 + wy) > 0.35) R(g, wx, wy, 2, 2, lit);
      x += w + 1; }
  }
  function bunting(g, t, y) { const C = ['#ff6f61', '#ffcf3f', '#5ee08a', '#7cc7ff', '#b388eb'];
    R(g, 0, y, 180, 1, '#5b4a3a'); for (let i = 0; i < 18; i++) { const x = 2 + i * 10, sw = Math.round(Math.sin(t * 3 + i)); R(g, x + sw, y + 1, 5, 2, C[i % 5]); R(g, x + 1 + sw, y + 3, 3, 1, C[i % 5]); R(g, x + 2 + sw, y + 4, 1, 1, C[i % 5]); } }
  function backdrop(g, t, L) {
    for (let i = 0; i < 5; i++) R(g, 0, i * 12, 180, 12, L.sky[i]);
    if (L.light === 'sun') disc(g, 150, 18, 7, '#fff3b0');
    else if (L.light === 'low') { disc(g, 140, 44, 13, 'rgba(255,240,180,.5)'); disc(g, 140, 44, 10, '#fff0b0'); }
    else if (L.light === 'moon') { stars(g, t, 40, 2, 40); disc(g, 150, 16, 6, '#f4f1de'); disc(g, 152, 14, 5, L.sky[0]); }
    else if (L.light === 'earth') { stars(g, t, 70, 2, 52); disc(g, 146, 20, 11, '#2f7fd6'); R(g, 138, 15, 7, 4, '#5ec46a'); R(g, 147, 22, 8, 5, '#5ec46a'); R(g, 141, 26, 4, 2, '#5ec46a'); disc(g, 150, 12, 3, 'rgba(255,255,255,.5)'); }
    else if (L.light === 'planet') { stars(g, t, 90, 2, 56);
      for (let i = 0; i < 3; i++) disc(g, 40 + i * 50, 20 + i * 6, 16 - i * 3, `rgba(255,111,216,${0.08 + i * 0.03})`);
      disc(g, 146, 22, 10, '#ff9f68'); R(g, 136, 21, 20, 2, '#ffd3a8'); R(g, 130, 22, 32, 1, '#ffe7c7'); R(g, 133, 21, 3, 1, '#ffe7c7'); R(g, 156, 23, 3, 1, '#ffe7c7');
      const k = (t * 0.35) % 1; if (k < 0.3) { const sx = 20 + k * 300, sy = 6 + k * 60; R(g, sx, sy, 3, 1, '#fff'); R(g, sx - 5, sy - 1, 5, 1, 'rgba(255,255,255,.5)'); } }
    if (L.light === 'sun' || L.light === 'low') { cloud(g, ((t * 3) % 230) - 30, 14, '#ffffff'); cloud(g, ((t * 2 + 120) % 230) - 30, 28, L.light === 'low' ? '#ffe0c8' : '#eef8ff'); }
    const B = L.back;
    if (B === 'city') skyline(g, 60, 26, '#8fb0d2', '#7c9cc0', '#d8e9f7', 50);
    else if (B === 'mall') { skyline(g, 60, 14, '#9fbcd9', '#8eaccb', '#e1eefa', 70);
      R(g, 30, 30, 120, 30, '#f2e6d0'); R(g, 30, 30, 120, 4, '#ff6f61'); for (let x = 36; x < 146; x += 12) R(g, x, 40, 8, 14, '#9ed9ff'); R(g, 72, 34, 36, 6, '#2b2140'); text(g, 'FOOD COURT', 90, 35, '#ffcf3f'); bunting(g, t, 30); }
    else if (B === 'fair') { skyline(g, 60, 12, '#9fbcd9', '#8eaccb', '#e1eefa', 90);
      const cx = 112, cy = 27, a0 = t * 0.4; R(g, cx - 1, cy, 2, 28, '#7a5230'); R(g, cx - 10, cy + 26, 20, 2, '#7a5230');
      for (let i = 0; i < 8; i++) { const a = a0 + i * Math.PI / 4, x = cx + Math.cos(a) * 20, y = cy + Math.sin(a) * 20;
        for (let k = 1; k < 10; k++) R(g, cx + Math.cos(a) * k * 2, cy + Math.sin(a) * k * 2, 1, 1, '#ffffff'); R(g, x - 2, y, 5, 4, ['#ff6f61', '#ffcf3f', '#5ee08a', '#7cc7ff'][i % 4]); }
      for (const [x, c] of [[24, '#ff6f61'], [56, '#b388eb'], [158, '#5ee08a']]) { for (let i = 0; i < 6; i++) R(g, x - 12 + i * 4, 42 + Math.abs(3 - i) * 2, 4, 18 - Math.abs(3 - i) * 2, i % 2 ? '#ffffff' : c); R(g, x - 1, 36, 2, 6, '#7a5230'); }
      bunting(g, t, 8); }
    else if (B === 'tall') skyline(g, 60, 44, '#6b5a8a', '#5a4b78', Math.floor(t) % 2 ? '#ffe680' : '#ffd060', 120);
    else if (B === 'desert') { for (const [x, w, h, c] of [[-10, 60, 26, '#c8644a'], [40, 40, 16, '#b5563f'], [100, 70, 32, '#c8644a'], [150, 40, 20, '#b5563f']]) { R(g, x, 60 - h, w, h, c); R(g, x, 60 - h, w, 3, '#e07c5c'); }
      for (const x of [30, 128]) { R(g, x, 44, 3, 16, '#3f8f4a'); R(g, x - 3, 48, 3, 2, '#3f8f4a'); R(g, x - 3, 44, 2, 5, '#3f8f4a'); R(g, x + 3, 50, 3, 2, '#3f8f4a'); R(g, x + 5, 46, 2, 5, '#3f8f4a'); } }
    else if (B === 'airport') { skyline(g, 60, 8, '#a9c3dd', '#98b5d2', '#e8f2fb', 150);
      R(g, 24, 22, 6, 38, '#d9dee5'); R(g, 18, 16, 18, 8, '#2b2140'); R(g, 19, 17, 16, 5, '#7cc7ff'); R(g, 60, 46, 100, 14, '#e8edf3'); for (let x = 64; x < 158; x += 8) R(g, x, 49, 6, 6, '#7cc7ff');
      const k = (t * 0.08) % 1, px = -30 + k * 240, py = 34 - k * 22; R(g, px, py, 22, 4, '#ffffff'); R(g, px + 18, py - 1, 5, 3, '#ffffff'); R(g, px + 1, py - 4, 4, 4, '#ff6f61'); R(g, px + 8, py + 2, 8, 2, '#c9d1da'); R(g, px + 20, py + 1, 2, 1, '#2b2140'); }
    else if (B === 'stadium') { R(g, 10, 32, 160, 28, '#2f3a5c'); R(g, 10, 32, 160, 3, '#ffcf3f'); for (let y = 37; y < 58; y += 4) for (let x = 12; x < 168; x += 3) R(g, x, y, 2, 2, ['#ff6f61', '#7cc7ff', '#ffffff', '#ffcf3f'][Math.floor(hash(x * 5 + y + Math.floor(t * 4)) * 4)]);
      for (const x of [16, 162]) { R(g, x, 10, 2, 22, '#8a93a6'); R(g, x - 5, 6, 12, 5, '#fffbe0'); R(g, x - 8, 11, 18, 10, 'rgba(255,251,224,.12)'); }
      const k = (t * 0.5) % 1, fx = 60 + Math.floor(t * 0.5) % 3 * 30; if (k > 0.2) for (let i = 0; i < 10; i++) { const a = i * 0.63, d = (k - 0.2) * 22; R(g, fx + Math.cos(a) * d, 16 + Math.sin(a) * d, 1, 1, ['#ffcf3f', '#ff6fd8', '#7cf0ff'][i % 3]); } }
    else if (B === 'sea') { R(g, 0, 42, 180, 18, '#2f8fd8'); for (let y = 44; y < 60; y += 4) for (let x = 0; x < 180; x += 12) R(g, x + ((t * 8 + y * 3) % 12), y, 5, 1, '#7fd0ff');
      const sx = 100 + Math.sin(t * 0.2) * 20; R(g, sx, 30, 60, 10, '#ffffff'); R(g, sx + 4, 24, 46, 6, '#f2f4f8'); R(g, sx + 10, 18, 30, 6, '#ffffff'); R(g, sx, 38, 60, 3, '#1d3557'); for (let x = sx + 6; x < sx + 50; x += 6) R(g, x, 26, 3, 2, '#7cc7ff'); R(g, sx + 18, 12, 6, 6, '#ff6f61');
      for (let i = 0; i < 3; i++) { const gx = (t * (6 + i * 2) + i * 60) % 200 - 10, gy = 14 + i * 7 + Math.sin(t * 3 + i) * 2; R(g, gx, gy, 2, 1, '#fff'); R(g, gx + 3, gy, 2, 1, '#fff'); R(g, gx + 2, gy + 1, 1, 1, '#fff'); } }
    else if (B === 'moon') { R(g, 0, 50, 180, 10, '#6f7482'); for (const [x, r] of [[20, 4], [70, 3], [120, 5], [160, 3]]) disc(g, x, 55, r, '#5a5f6c');
      R(g, 30, 34, 40, 16, '#c9ced8'); disc(g, 50, 34, 14, '#c9ced8'); R(g, 36, 30, 28, 2, '#7cf0ff'); R(g, 100, 38, 30, 12, '#b7bdc9'); R(g, 112, 24, 2, 14, '#8a93a6'); disc(g, 113, 22, 3, '#ff6f61'); }
    else if (B === 'galaxy') { for (let i = 0; i < 5; i++) { const x = 10 + i * 38, h = 14 + (i % 2) * 8; R(g, x, 60 - h, 22, h, '#2a2244'); R(g, x, 60 - h, 22, 1, '#ff6fd8'); for (let y = 60 - h + 3; y < 58; y += 4) R(g, x + 3, y, 16, 1, Math.floor(t * 2 + i) % 2 ? '#7cf0ff' : '#5ab0ff'); } }
  }
  function ground(g, t, L) {
    const [p1, p2] = L.plaza || ['#e6d6b8', '#d8c6a4'];
    R(g, 0, 63, 180, 79, p1);
    if (L.deck) for (let y = 66; y < 140; y += 6) R(g, 0, y, 180, 1, p2);
    else { for (let y = 66; y < 140; y += 8) R(g, 0, y, 180, 1, p2); for (let y = 66, r = 0; y < 140; y += 8, r++) for (let x = (r % 2) * 8; x < 180; x += 16) R(g, x, y, 1, 8, p2); }
    const [rd, line] = L.road || ['#4a4f5a', '#e9e3d0'];
    R(g, 0, 136, 180, 6, L.road ? '#3a3f4c' : '#bfb3a0'); R(g, 0, 141, 180, 2, L.road ? line : '#8e8473');
    R(g, 0, 143, 180, 57, rd);
    for (let x = 0; x < 180; x += 16) R(g, x + 4, 190, 8, 2, line);
  }

  window.THEME = {
    id: 'snack-convoy', title: 'Snack Convoy', logo: '🚚',
    tagline: 'Grow one little food truck into a whole convoy. Prep, grill, serve, repeat.',
    cur: '$', curAfter: false,
    colors: { bg: '#1d1430', panel: '#2a1f45', card: '#3a2c5e', edge: '#120b22', accent: '#ffcf3f', accent2: '#ff6f61' },
    edge: ['#6ec6ff', '#4a4f5a'],
    names: { rawIcon: '🥬', goodsIcon: '🍔', needRaw: 'Need ingredients', goodsFull: 'Pass is full!', needGoods: 'No food ready', rawFull: 'Crate full!', boost: 'Lunch rush! ×3', petBoost: 'Happy crew! ×1.5', endlessGoal: '♾️ Endless convoy' },
    tabs: ['Prep', 'Grill', 'Serve', 'Grow'],
    modes: { classic: 'Classic', hands: 'Hands only', tiny: 'Tiny truck', endless: 'Endless' },
    up: {
      unit: { icon: '🧑‍🍳', name: 'Hire a prep cook', short: 'cooks', verb: 'Hire', desc: 'Chops ingredients on their own' },
      speed: { icon: '🔪', name: 'Sharper knives', desc: 'Cooks prep faster' },
      capA: { icon: '📦', name: 'Bigger crate', desc: 'Holds more ingredients' },
      tapB: { icon: '🍳', name: 'Wider grill', desc: 'Cook more per tap' },
      helpB: { icon: '🧑🏽‍🍳', name: 'Grill hand', desc: 'Cooks for you' },
      capB: { icon: '🍽️', name: 'Longer pass shelf', desc: 'Holds more ready food' },
      menu: { icon: '📋', name: 'New menu', desc: 'Customers pay more' },
      tapC: { icon: '🛎️', name: 'Faster window', desc: 'Serve more per tap' },
      helpC: { icon: '🧾', name: 'Cashier', desc: 'Serves the line for you' },
      expand: { icon: '🚚', name: 'Convoy', doneDesc: 'Your convoy is complete' },
      goal: { icon: '🏢', name: 'Snack HQ', desc: 'Buy your own headquarters and retire', doneDesc: 'Bought! Keep cooking for fun' },
    },
    tiers: ['Fries', 'Hot dogs', 'Burgers', 'Tacos', 'Noodles', 'Pizza slices', 'Loaded nachos', 'BBQ ribs', 'Sushi rolls', 'Lobster rolls',
      'Wagyu burgers', 'Truffle fries', "Chef's tasting", 'Golden feast', 'Royal banquet', 'Legend menu', 'Mythic menu'],
    expand: [
      { icon: '🚚', name: 'Second truck', desc: 'A twin truck joins the street' },
      { icon: '🎪', name: 'Food court spot', desc: 'A busy spot at the mall' },
      { icon: '🎡', name: 'Festival stand', desc: 'Summer crowds all day' },
      { icon: '🏙️', name: 'City fleet', desc: 'Trucks all over town' },
      { icon: '🌎', name: 'Coast-to-coast convoy', desc: 'Every highway knows you' },
      { icon: '✈️', name: 'Airport kiosk', desc: 'Hungry travelers' },
      { icon: '🏟️', name: 'Stadium deal', desc: 'Game day every day' },
      { icon: '🛳️', name: 'Cruise galley', desc: 'Snacks at sea' },
      { icon: '🌙', name: 'Moon base diner', desc: 'Low gravity fries' },
      { icon: '🌌', name: 'Galaxy convoy', desc: 'Snacks across the stars' },
    ],
    guide: { icon: '🧑‍🍳', lines: {
      buyUnit: "Hi, I'm Chef Pip! Tap <b>Hire a prep cook</b> below. The first one is free!",
      tapB: 'Your cook is chopping. Tap the <b>truck</b> to grill the food!',
      tapC: 'Food is ready! Tap the <b>street</b> to serve the line.',
      upgrade: 'Money! Spend it below. A <b>Grill hand</b> and a <b>Cashier</b> tap for you.',
      goal: 'Your goal: buy <b>{goal}</b> for <b>{cost}</b>. The clock is running!',
      hands: 'Hands only: no helpers allowed. Reach <b>{goal}</b> for <b>{cost}</b>!',
      endless: 'Endless: no finish line. Build the biggest convoy you can!',
      tiny: 'Tiny truck: every crate and shelf holds very little. Reach <b>{goal}</b> for <b>{cost}</b>!',
      pet: 'Psst! Tap <b>Bun the dog</b> under the table. A happy crew earns more.',
      fullA: 'The crate is <b>FULL</b>. Tap the truck or hire a <b>Grill hand</b>.',
      fullB: 'The pass shelf is <b>FULL</b>. Tap the street or hire a <b>Cashier</b>.',
      gold: 'A <b>golden coin</b>! Tap it quickly for a bonus.',
      away: 'Your crew kept cooking while you were away. They made',
    } },
    endTitle: 'Snack HQ is yours!',
    music: { root: 262, scale: [0, 2, 4, 7, 9], bpm: 112, lead: 'square', bass: 'triangle', seed: 11 },
    zones: { a: [2, 60, 72, 80], b: [78, 52, 100, 88], c: [0, 142, 180, 58] },
    labels: { raw: [38, 146], goods: [126, 146] },
    goldArea: [20, 44, 140, 90],
    pet: { zone: [18, 118, 26, 20] },

    draw(g, v) {
      const t = v.t;
      const ex = v.expand, L = LOC[Math.min(ex, LOC.length - 1)];
      backdrop(g, t, L);
      // far road with the rest of the convoy
      R(g, 0, 56, 180, 7, '#6b7480'); for (let x = 0; x < 180; x += 10) R(g, x + ((t * 6) % 10), 59, 4, 1, '#c9d1da');
      if (v.done) hq(g, t);
      ground(g, t, L);
      v.snap(); // background done: its edge columns fill wide screens
      // the convoy: the first trucks park on the far road (driving in when bought), the rest cruise past
      if (v.expand < arrived.length) arrived.length = v.expand;
      const parked = Math.min(v.expand, SLOTS.length);
      for (let i = 0; i < parked; i++) { if (arrived[i] === undefined) arrived[i] = firstFrame ? -99 : t;
        const k = Math.min(1, (t - arrived[i]) / 2.2), e = 1 - Math.pow(1 - k, 3), from = SLOTS[i] < 90 ? -34 : 184;
        miniTruck(g, Math.round(from + (SLOTS[i] - from) * e), 61, TRUCK_C[i % TRUCK_C.length], k < 1, t);
        if (k < 1) for (let j = 0; j < 3; j++) sparkle(g, SLOTS[i] + 4 + j * 9, 40 - (j % 2) * 3, 1, '#ffe066'); }
      for (let i = parked; i < v.expand; i++) { const dir = i % 2 ? 1 : -1, x = ((((t * (10 + i * 3) * dir + i * 53) % 210) + 210) % 210) - 15;
        const c = TRUCK_C[i % TRUCK_C.length];
        R(g, x, 54, 14, 6, c); R(g, x + (dir > 0 ? 10 : 0), 55, 4, 2, '#cfefff'); R(g, x + 2, 60, 3, 2, '#222'); R(g, x + 10, 60, 3, 2, '#222'); }
      firstFrame = false;
      // prep tent (A)
      const ap = v.pA < 0.25;
      R(g, 6, 66, 2, 70, '#7a5230'); R(g, 70, 66, 2, 70, '#7a5230');
      for (let i = 0; i < 11; i++) R(g, 4 + i * 6, 62, 6, 9, i % 2 ? '#ffffff' : '#ff5a5f');
      for (let i = 0; i < 11; i++) R(g, 5 + i * 6, 71, 4, 2, i % 2 ? '#ffffff' : '#ff5a5f');
      R(g, 24, 59, 30, 11, '#2b2140'); text(g, 'PREP', 39, 62, '#ffcf3f'); // sign board, so the letters don't sit on the stripes
      const cooks = Math.min(v.units, 8);
      const cookAt = (i) => (i < 4 ? [16 + i * 14, 110] : [23 + (i - 4) * 14, 102]);
      for (let i = cooks - 1; i >= 0; i--) { const [x, y] = cookAt(i), sp = ap ? 26 : 9;
        person(g, x, y, { skin: SKIN[(i * 3 + 1) % SKIN.length], hair: HAIR[i % HAIR.length], shirt: '#ffffff', pants: '#3d405b', hat: 'chef', arm: Math.sin(t * sp + i) > 0 ? -2 : 0 }); }
      R(g, 8, 108, 62, 5, '#c98b52'); R(g, 8, 113, 62, 2, '#9a6436'); R(g, 10, 115, 2, 21, '#9a6436'); R(g, 66, 115, 2, 21, '#9a6436');
      for (let i = 0; i < cooks && i < 4; i++) { const [x] = cookAt(i); R(g, x - 3, 106, 7, 2, '#f1e3c6'); R(g, x - 1 + (Math.sin(t * 9 + i) > 0 ? 1 : 0), 105, 2, 1, v.speed > 3 ? '#9ad7ff' : '#7a7a7a'); }
      if (v.units === 0) text(g, 'HIRE', 38, 92, '#9a6436');
      dog(g, v, t);
      if (v.units > 8) v.badges.push([38, 98, '🧑‍🍳 ×' + v.units]);
      // ingredient crate
      R(g, 44, 120, 24, 16, '#b07a45'); R(g, 44, 125, 24, 1, '#8a5a2e'); R(g, 44, 130, 24, 1, '#8a5a2e'); R(g, 44, 120, 24, 1, '#8a5a2e');
      const f = v.capA ? Math.min(1, v.raw / v.capA) : 0, n = Math.round(f * 14);
      for (let i = 0; i < n; i++) disc(g, 46 + (i % 7) * 3 + (i >= 7 ? 1 : 0), 119 - (i >= 7 ? 2 : 0), 1, ['#5ee08a', '#e63946', '#ffb703', '#90be6d'][i % 4]);

      // the truck (B)
      const bp = v.pB < 0.35 || v.helpB > 0;
      const P = PAINT[Math.min(PAINT.length - 1, Math.floor(v.menu / 3))];
      R(g, 80, 66, 72, 60, P[0]); R(g, 150, 80, 24, 46, P[0]); R(g, 80, 66, 72, 3, P[2]); R(g, 150, 80, 24, 3, P[2]);
      if (P[3]) for (let i = 0; i < 16; i++) R(g, 80 + i * 6, 112, 6, 6, `hsl(${(i * 24 + t * 120) % 360},90%,62%)`); else R(g, 80, 112, 94, 6, P[1]);
      if (v.menu >= 12 && Math.floor(t * 3) % 2) { sparkle(g, 84, 70, 1, '#fff'); sparkle(g, 168, 86, 1, '#fff'); } else if (v.menu >= 12) sparkle(g, 146, 120, 1, '#fff'); R(g, 79, 66, 1, 60, '#2b2140'); R(g, 80, 65, 72, 1, '#2b2140'); R(g, 152, 79, 22, 1, '#2b2140'); R(g, 174, 80, 1, 46, '#2b2140');
      R(g, 157, 84, 15, 12, '#9ed9ff'); R(g, 159, 85, 3, 6, '#d6f0ff');
      R(g, 172, 108, 3, 4, '#fff7c2');
      // roof sign
      R(g, 94, 54, 44, 12, '#2b2140'); text(g, v.units > 0 ? SIGNS[Math.min(v.menu, SIGNS.length - 1)] : 'OPEN', 116, 57, '#ffcf3f');
      // window
      R(g, 88, 76, 58, 30, '#3b2a22');
      for (let i = 0; i < 10; i++) R(g, 86 + i * 6, 70, 6, 6, i % 2 ? '#ffffff' : '#ff5a5f');
      R(g, 92, 98, 40, 3, '#666b73');
      for (let i = 0; i < 6; i++) { const fl = Math.sin(t * 20 + i * 2) > 0 ? 1 : 0; if (bp) { R(g, 94 + i * 6, 95 - fl, 3, 3, '#ff9f1c'); R(g, 95 + i * 6, 94 - fl, 1, 2, '#ffe066'); } }
      if (bp) for (let i = 0; i < 3; i++) { const k = (t * 0.8 + i / 3) % 1; R(g, 100 + i * 12 + Math.sin(t * 3 + i) * 2, 92 - k * 14, 3, 2, `rgba(255,255,255,${0.6 - k * 0.6})`); }
      if (v.helpB > 0) bust(g, 104, 98, { skin: SKIN[3], hair: HAIR[0], shirt: '#ffffff', hat: 'chef', arm: Math.sin(t * 10) > 0 ? -2 : 0 });
      if (v.helpC > 0) bust(g, 136, 98, { skin: SKIN[5], hair: HAIR[6], shirt: '#4ea8de', arm: v.sold < 0.3 ? -3 : 0 });
      // pass shelf with ready food
      R(g, 86, 104, 62, 3, '#c0c7d1');
      const fg = v.capB ? Math.min(1, v.goods / v.capB) : 0, ng = Math.round(fg * 10);
      for (let i = 0; i < ng; i++) food(g, 88 + i * 6, 100, i);
      // wheels
      for (const wx of [100, 158]) { disc(g, wx, 127, 6, '#1f1f24'); disc(g, wx, 127, 2, '#9aa3ad'); }

      // street (C)
      // queue
      if (v.sold < lastSold && v.sold < 0.05) { leaving.push({ id: served, t0: t }); served++; slideT = t; }
      lastSold = v.sold;
      const q = Math.min(7, 2 + Math.floor(Math.log2(1 + v.units + v.helpC * 2 + v.expand * 3)));
      const slide = Math.max(0, 1 - (t - slideT) / 0.35) * 16;
      for (let i = q - 1; i >= 0; i--) { const id = served + i, c = who(id), x = 128 - i * 16 + slide, y = 172 + (i % 2) * 3;
        person(g, x, y, Object.assign(c, { walk: slide > 0 ? t * 18 : 0 })); }
      for (let i = leaving.length - 1; i >= 0; i--) { const L = leaving[i], k = (t - L.t0) / 1.6; if (k > 1) { leaving.splice(i, 1); continue; }
        const c = who(L.id); person(g, 136 + k * 60, 180 + k * 8, Object.assign(c, { walk: t * 18, hold: '#c98b52' })); }
      if (v.boost) for (let i = 0; i < 6; i++) sparkle(g, 10 + i * 30 + Math.sin(t * 4 + i) * 4, 150 + (i % 2) * 20, 1, '#ffe066');
    },

    drawGold(g, x, y, t, ttl) {
      const r = 6 + Math.round(Math.sin(t * 6));
      if (ttl < 3 && Math.floor(t * 8) % 2) return;
      disc(g, x, y, r + 2, 'rgba(255,240,150,.45)'); disc(g, x, y, r, '#ffd23f'); disc(g, x, y, r - 2, '#ffe680');
      text(g, '$', x + 1, y - 2, '#b8860b');
      sparkle(g, x - 8, y - 7, 1 + (Math.floor(t * 6) % 2), '#fff'); sparkle(g, x + 8, y + 5, 1, '#fff');
    },
  };
})();
