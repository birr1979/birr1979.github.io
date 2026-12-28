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
      // sky and city
      const sky = ['#6ec6ff', '#7ccbff', '#8bd1ff', '#9ad7ff', '#aadcff'];
      for (let i = 0; i < 5; i++) R(g, 0, i * 12, 180, 12, sky[i]);
      disc(g, 150, 18, 7, '#fff3b0');
      cloud(g, ((t * 3) % 230) - 30, 14, '#ffffff'); cloud(g, ((t * 2 + 120) % 230) - 30, 28, '#eef8ff');
      for (let i = 0, x = -4; x < 184; i++) { const w = 12 + Math.floor(hash(i + 50) * 12), h = 12 + Math.floor(hash(i + 90) * 26), c = i % 2 ? '#8fb0d2' : '#7c9cc0';
        R(g, x, 60 - h, w, h, c);
        for (let wy = 60 - h + 3; wy < 56; wy += 5) for (let wx = x + 2; wx < x + w - 2; wx += 4) if (hash(wx * 31 + wy) > 0.35) R(g, wx, wy, 2, 2, '#d8e9f7');
        x += w + 1; }
      // far road with the rest of the convoy
      R(g, 0, 56, 180, 7, '#6b7480'); for (let x = 0; x < 180; x += 10) R(g, x + ((t * 6) % 10), 59, 4, 1, '#c9d1da');
      if (v.done) hq(g, t);
      // plaza
      R(g, 0, 63, 180, 79, '#e6d6b8');
      for (let y = 66; y < 140; y += 8) R(g, 0, y, 180, 1, '#d8c6a4');
      for (let y = 66, r = 0; y < 140; y += 8, r++) for (let x = (r % 2) * 8; x < 180; x += 16) R(g, x, y, 1, 8, '#d8c6a4');

      R(g, 0, 136, 180, 6, '#bfb3a0'); R(g, 0, 141, 180, 2, '#8e8473');
      R(g, 0, 143, 180, 57, '#4a4f5a');
      for (let x = 0; x < 180; x += 16) R(g, x + 4, 190, 8, 2, '#e9e3d0');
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
      R(g, 80, 66, 72, 60, '#ffcf3f'); R(g, 150, 80, 24, 46, '#ffcf3f');
      R(g, 80, 112, 94, 6, '#ff6f61'); R(g, 79, 66, 1, 60, '#2b2140'); R(g, 80, 65, 72, 1, '#2b2140'); R(g, 152, 79, 22, 1, '#2b2140'); R(g, 174, 80, 1, 46, '#2b2140');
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
