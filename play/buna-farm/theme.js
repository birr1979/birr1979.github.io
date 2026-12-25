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
      // dawn sky, sun and the highlands
      const sky = ['#ffb88c', '#ffc49c', '#ffd0ad', '#ffdcbf', '#ffe8d2'];
      for (let i = 0; i < 5; i++) R(g, 0, i * 12, 180, 12, sky[i]);
      disc(g, 132, 24, 9, '#fff1b8'); disc(g, 132, 24, 7, '#fff8d8');
      cloud(g, ((t * 2) % 230) - 30, 12, '#fff4ea'); cloud(g, ((t * 1.4 + 120) % 230) - 30, 22, '#ffeede');
      for (let x = 0; x < 180; x++) { const h1 = 22 + Math.sin(x * 0.045) * 9 + Math.sin(x * 0.13 + 1) * 4; R(g, x, 64 - h1, 1, h1, '#9db58f'); }
      for (let x = 0; x < 180; x++) { const h2 = 12 + Math.sin(x * 0.06 + 2) * 6 + Math.sin(x * 0.2) * 2; R(g, x, 66 - h2, 1, h2, '#7aa06c'); }
      // terraced field
      R(g, 0, 60, 180, 82, '#86b46a');
      for (let y = 66; y < 140; y += 11) { R(g, 0, y, 180, 2, '#729f58'); R(g, 0, y + 2, 180, 1, '#9cc77e'); }

      R(g, 0, 140, 180, 60, '#3f8f3a');
      for (let i = 0; i < 90; i++) R(g, 1 + hash(i * 3) * 177, 141 + hash(i * 7) * 58, 1, 2, i % 2 ? '#5fb85a' : '#2f7a2c');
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
