// Type Truck: a typing game. Customers queue at a food truck; type their order to serve it.
'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const cv = $('game'), ctx = cv.getContext('2d');

  // ---------- Saved data ----------
  const KEY = 'typetruck:v1';
  const DEF = () => ({ coins: 0, bestDay: 0, served: 0, bestWpm: 0, muted: false, up: { bench: 0, tips: 0, heart: 0, brew: 0 } });
  const parse = (s) => { try { return JSON.parse(s) || {}; } catch (e) { return {}; } };
  const store = DEF();
  function absorb(saved) { const up = Object.assign(DEF().up, store.up, saved.up || {}); Object.assign(store, saved); store.up = up; }
  absorb(parse((() => { try { return localStorage.getItem(KEY); } catch (e) { return null; } })()));
  const save = () => Portal.setItem(KEY, JSON.stringify(store));
  const quiet = () => store.muted || Portal.siteMuted;

  // ---------- Sound (synthesised, no files) ----------
  const Sound = (() => {
    let ac = null, master = null;
    const AC = window.AudioContext || window.webkitAudioContext;
    function ensure() {
      if (!AC) return;
      if (ac) { if (ac.state === 'suspended' && !paused) ac.resume(); return; }
      ac = new AC(); master = ac.createGain(); master.gain.value = quiet() ? 0 : 0.7; master.connect(ac.destination);
    }
    function tone(freq, dur, type = 'sine', vol = 0.3, slideTo = 0, delay = 0) {
      if (!ac) return;
      const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
    }
    return {
      ensure,
      key() { tone(1700 + Math.random() * 300, 0.03, 'square', 0.05); },
      miss() { tone(150, 0.14, 'sawtooth', 0.16, 110); },
      serve() { tone(880, 0.12, 'triangle', 0.25); tone(1320, 0.2, 'triangle', 0.22, 0, 0.08); },
      coin() { tone(1900, 0.08, 'square', 0.06); tone(2500, 0.12, 'square', 0.05, 0, 0.06); },
      angry() { tone(320, 0.35, 'sawtooth', 0.14, 140); },
      done() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.22, 0, i * 0.11)); },
      brew() { tone(600, 0.5, 'sine', 0.2, 200); },
      setMuted(m) { if (master) master.gain.value = m ? 0 : 0.7; },
      suspend() { if (ac && ac.state === 'running') ac.suspend(); },
      resume() { if (ac && ac.state === 'suspended') ac.resume(); },
    };
  })();

  // ---------- Orders ----------
  const T1 = [['taco', '🌮'], ['pizza', '🍕'], ['fries', '🍟'], ['soda', '🥤'], ['donut', '🍩'], ['cake', '🍰'], ['corn', '🌽'], ['rice', '🍚'],
    ['tea', '🍵'], ['egg', '🥚'], ['apple', '🍎'], ['pie', '🥧'], ['bread', '🍞'], ['salad', '🥗'], ['soup', '🍲'], ['milk', '🥛'], ['honey', '🍯'],
    ['grapes', '🍇'], ['lemon', '🍋'], ['cookie', '🍪'], ['bagel', '🥯'], ['curry', '🍛'], ['sushi', '🍣'], ['ramen', '🍜'], ['waffle', '🧇'],
    ['kiwi', '🥝'], ['nuts', '🥜'], ['juice', '🧃'], ['wrap', '🌯'], ['yogurt', '🥛'], ['melon', '🍉']];
  const T2 = [['burger', '🍔'], ['pancake', '🥞'], ['pretzel', '🥨'], ['popcorn', '🍿'], ['burrito', '🌯'], ['noodles', '🍜'], ['coffee', '☕'],
    ['cheese', '🧀'], ['sandwich', '🥪'], ['cupcake', '🧁'], ['falafel', '🧆'], ['dumpling', '🥟'], ['lollipop', '🍭'], ['smoothie', '🥤'],
    ['avocado', '🥑'], ['mango', '🥭'], ['cherries', '🍒'], ['pineapple', '🍍'], ['broccoli', '🥦'], ['chocolate', '🍫'], ['omelette', '🍳'],
    ['quesadilla', '🌮'], ['milkshake', '🥤'], ['tangerine', '🍊'], ['vanilla', '🍦'], ['zucchini', '🥒'], ['nachos', '🧀'], ['kebab', '🥙'],
    ['lasagna', '🍝'], ['espresso', '☕']];
  const T3 = [['hot dog', '🌭'], ['ice cream', '🍦'], ['iced tea', '🧋'], ['fried egg', '🍳'], ['bubble tea', '🧋'], ['fish tacos', '🌮'],
    ['cheese pizza', '🍕'], ['veggie wrap', '🌯'], ['apple pie', '🥧'], ['hot cocoa', '☕'], ['french fries', '🍟'], ['corn dog', '🌭'],
    ['spicy ramen', '🍜'], ['fruit salad', '🥗'], ['garlic bread', '🍞'], ['chicken curry', '🍛'], ['double burger', '🍔'],
    ['berry smoothie', '🥤'], ['chocolate cake', '🍰'], ['mango juice', '🧃'], ['nacho cheese', '🧀'], ['lemon tart', '🍋'],
    ['waffle stack', '🧇'], ['pasta bowl', '🍝'], ['quick snack', '🥨'], ['jelly donut', '🍩'], ['onion rings', '🧅'], ['tuna roll', '🍣'],
    ['egg sandwich', '🥪'], ['veggie burger', '🍔']];

  // ---------- Upgrades ----------
  const UPS = {
    bench: { name: 'Comfy bench', desc: 'Customers wait 12% longer per level.', cost: [40, 90, 180, 320, 500] },
    tips: { name: 'Tip jar', desc: '+15% coins per level.', cost: [50, 110, 220, 380, 600] },
    heart: { name: 'Spare heart', desc: 'Start each shift with one more heart.', cost: [150, 450] },
    brew: { name: 'Slow brew', desc: 'Slow time for 5 seconds. One use per day per level (Enter key).', cost: [80, 200, 420] },
  };

  // ---------- Scene layout (logical 960 x 640) ----------
  const SW = 960, SH = 640, GROUND = 560;
  const BUBBLE_Y = [262, 180, 262, 180];
  const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0522d'];
  const SHIRT = ['#3b82f6', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#eab308', '#64748b', '#ef4444'];
  const HAIR = ['#2d1b0e', '#5b3a1a', '#111', '#c2a25b', '#8b4513', '#6b7280'];
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];

  // A seeded city skyline so it is the same every load.
  const city = (() => {
    let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const out = [];
    for (let x = -1600; x < 2600;) {
      const w = 70 + r() * 90, h = 120 + r() * 170;
      out.push({ x, w, h, c: ['#a5b4fc', '#93c5fd', '#c4b5fd', '#99f6e4', '#fbcfe8', '#bae6fd'][Math.floor(r() * 6)], win: r() > 0.3 });
      x += w + 6 + r() * 20;
    }
    return out;
  })();

  // ---------- State ----------
  let paused = false, playing = false, clock = 0;
  let R = null; // the run (a shift of several days)
  let D = null; // the current day
  const fx = []; // floating text and flying food

  function dayParams(day) {
    const bench = 1 + 0.12 * store.up.bench;
    const mix = day === 1 ? [1, 0, 0] : day === 2 ? [0.7, 0.3, 0] : day === 3 ? [0.4, 0.45, 0.15] : day < 6 ? [0.25, 0.45, 0.3] : [0.15, 0.45, 0.4];
    return {
      total: 6 + day * 2,
      gap: Math.max(1.05, 3.1 - day * 0.24),
      patience: Math.max(7, 16 - day * 0.9) * bench,
      mix,
    };
  }

  function startRun() {
    R = { day: 0, maxHearts: 3 + store.up.heart, hearts: 3 + store.up.heart, served: 0, coins: 0, revived: false, bestWpm: 0 };
    startDay(1);
  }

  function startDay(n) {
    R.day = n;
    if (n > 1) R.hearts = Math.min(R.maxHearts, R.hearts + 1);
    const P = dayParams(n);
    D = { P, spawned: 0, spawnT: 0.3, list: [], target: null, typed: 0, mistakes: 0, active: 0, combo: 0, bestCombo: 0,
      coins: 0, banked: 0, served: 0, lost: 0, brewLeft: store.up.brew, slow: 0, ending: 0, doubled: false, hintT: n === 1 ? 9 : 0 };
    showOnly(null);
    $('hud').hidden = false; $('pause').hidden = false;
    $('brew').hidden = store.up.brew === 0;
    showKb(true);
    banner(`Day ${n}`, 'good');
    playing = true; paused = false;
    Portal.playStart();
    paintHud();
  }

  function pickOrder() {
    const [a, b] = D.P.mix, r = Math.random();
    const pool = r < a ? T1 : r < a + b ? T2 : T3;
    const used = new Set(D.list.filter((c) => c.state === 'walk' || c.state === 'wait').map((c) => c.word[0]));
    const recent = new Set(D.list.slice(-6).map((c) => c.word));
    for (let i = 0; i < 40; i++) {
      const o = rnd(pool);
      if (!used.has(o[0][0]) && !recent.has(o[0])) return o;
    }
    // Fall back to any order with a free first letter.
    const all = T1.concat(T2, T3).filter((o) => !used.has(o[0][0]));
    return all.length ? rnd(all) : null;
  }

  function spawn() {
    const taken = new Set(D.list.filter((c) => c.state === 'walk' || c.state === 'wait').map((c) => c.slot));
    const free = [0, 1, 2, 3].filter((i) => !taken.has(i));
    if (!free.length) return false;
    const o = pickOrder(); if (!o) return false;
    const slot = free[Math.floor(Math.random() * free.length)];
    D.list.push({
      word: o[0], emoji: o[1], slot, x: VR + 60 + Math.random() * 40, state: 'walk', typed: 0,
      patience: D.P.patience * (1 + o[0].length / 22), max: D.P.patience * (1 + o[0].length / 22),
      skin: rnd(SKIN), shirt: rnd(SHIRT), hair: rnd(HAIR), hat: Math.random() < 0.35 ? rnd(['cap', 'beanie', 'bow']) : null,
      phase: Math.random() * 6, shake: 0, fed: null,
    });
    D.spawned++;
    return true;
  }

  // ---------- Typing ----------
  function handleKey(ch) {
    if (!playing || paused || !D || D.ending) return;
    Sound.ensure();
    ch = ch.toLowerCase();
    let c = D.target;
    if (c && c.state !== 'wait') { c = D.target = null; }
    if (!c) {
      const cands = D.list.filter((x) => x.state === 'wait' && x.word[0] === ch).sort((p, q) => p.patience - q.patience);
      if (!cands.length) return miss(ch);
      c = D.target = cands[0]; c.typed = 0;
    }
    if (c.word[c.typed] !== ch) return miss(ch);
    c.typed++; D.typed++; Sound.key(); flashKey(ch, true);
    D.hintT = 0;
    if (c.typed === c.word.length) serve(c);
  }

  function miss(ch) {
    D.mistakes++; D.combo = 0; Sound.miss(); flashKey(ch, false);
    if (D.target) D.target.shake = 0.3;
    paintHud();
  }

  function serve(c) {
    const frac = Math.max(0, c.patience / c.max);
    D.combo++; D.bestCombo = Math.max(D.bestCombo, D.combo);
    const mult = (1 + 0.15 * store.up.tips) * (1 + Math.min(D.combo - 1, 10) * 0.1);
    const coins = Math.round((4 + c.word.replace(/ /g, '').length) * (0.6 + frac) * mult);
    D.coins += coins; D.served++; R.served++;
    c.state = 'fed'; c.fed = 0;
    fx.push({ kind: 'food', emoji: c.emoji, x0: 240, y0: 360, x1: c.x, y1: GROUND - 120, t: 0 });
    fx.push({ kind: 'text', text: `+${coins}`, x: c.x, y: BUBBLE_Y[c.slot] - 50, t: 0, color: '#fbbf24' });
    if (D.combo >= 3 && D.combo % 3 === 0) banner(`Combo ×${D.combo}!`, 'good small');
    D.target = null;
    Sound.serve(); setTimeout(() => Sound.coin(), 160);
    paintHud();
  }

  function useBrew() {
    if (!playing || paused || !D || D.brewLeft <= 0 || D.slow > 0) return;
    D.brewLeft--; D.slow = 5; Sound.ensure(); Sound.brew(); banner('Slow brew!', 'good small'); paintHud();
  }

  // ---------- Update ----------
  function update(dt) {
    clock += dt;
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t > 1.1) fx.splice(i, 1); }
    if (!playing || paused || !D) return;
    const ts = D.slow > 0 ? 0.4 : 1;
    if (D.slow > 0) D.slow = Math.max(0, D.slow - dt);
    if (D.hintT > 0) D.hintT -= dt;
    D.active += dt;

    if (D.spawned < D.P.total) {
      D.spawnT -= dt * ts;
      const waiting = D.list.filter((c) => c.state === 'walk' || c.state === 'wait').length;
      if (D.spawnT <= 0 || waiting === 0) { if (spawn()) D.spawnT = D.P.gap * (0.75 + Math.random() * 0.5); else D.spawnT = 0.3; }
    }

    for (const c of D.list) {
      c.phase += dt * 8;
      if (c.shake > 0) c.shake = Math.max(0, c.shake - dt);
      if (c.state === 'walk') {
        c.x -= 300 * dt; if (c.x <= slotX(c.slot)) { c.x = slotX(c.slot); c.state = 'wait'; }
      } else if (c.state === 'wait') {
        c.x += (slotX(c.slot) - c.x) * Math.min(1, dt * 6);
        c.patience -= dt * ts;
        if (c.patience <= 0) walkOff(c);
      } else if (c.state === 'fed') {
        c.fed += dt; if (c.fed > 0.55) c.state = 'leave';
      } else if (c.state === 'leave' || c.state === 'angry') {
        c.x += 240 * dt; if (c.x > VR + 120) c.state = 'gone';
      }
    }
    D.list = D.list.filter((c) => c.state !== 'gone');

    const busy = D.list.some((c) => c.state === 'walk' || c.state === 'wait' || c.state === 'fed');
    if (!D.ending && D.spawned >= D.P.total && !busy) { D.ending = 1; setTimeout(endDay, 700); }
  }

  function walkOff(c) {
    c.state = 'angry'; D.lost++; R.hearts--; D.combo = 0;
    if (D.target === c) D.target = null;
    fx.push({ kind: 'text', text: '💔', x: c.x, y: GROUND - 170, t: 0, color: '#fff' });
    Sound.angry(); paintHud();
    if (R.hearts <= 0) { D.ending = 1; setTimeout(gameOver, 600); }
  }

  // ---------- Day end / game over ----------
  const wpm = () => (D.active > 3 ? Math.round((D.typed / 5) / (D.active / 60)) : 0);
  const acc = () => (D.typed + D.mistakes ? Math.round(100 * D.typed / (D.typed + D.mistakes)) : 100);
  function bank() {
    const add = D.coins - D.banked; D.banked = D.coins;
    store.coins += add; R.coins += add;
    store.bestWpm = Math.max(store.bestWpm, wpm()); R.bestWpm = Math.max(R.bestWpm, wpm());
    save();
  }
  function stopPlay() { playing = false; Portal.playStop(); showKb(false); $('pause').hidden = true; $('brew').hidden = true; }

  function endDay() {
    stopPlay(); bank(); Sound.done();
    store.bestDay = Math.max(store.bestDay, R.day); store.served = (store.served || 0) + D.served; save();
    card({
      eyebrow: `Day ${R.day} complete`, title: D.lost ? 'Nice shift!' : 'Perfect day! ⭐',
      grid: [['Served', `${D.served}/${D.P.total}`], ['WPM', wpm()], ['Accuracy', `${acc()}%`], ['Coins', `+${D.coins}`]],
      text: `Best combo ×${D.bestCombo}. Tomorrow gets busier.`,
      btns: [
        ['▶ Double coins (watch ad)', 'ad', async (b) => {
          b.disabled = true;
          if (await Portal.rewarded()) { store.coins += D.coins; R.coins += D.coins; save(); b.textContent = `+${D.coins} coins added`; } else b.disabled = false;
        }],
        ['Upgrades', 'ghost', () => openShop(() => showCard())],
        ['Next day →', '', async () => { await Portal.midgame(); startDay(R.day + 1); }],
      ],
    });
  }

  function gameOver() {
    stopPlay(); bank();
    store.bestDay = Math.max(store.bestDay, R.day - (D.served < D.P.total ? 1 : 0)); store.served = (store.served || 0) + D.served; save();
    const btns = [];
    if (!R.revived) btns.push(['▶ Keep going: +1 heart (watch ad)', 'ad', async (b) => {
      b.disabled = true;
      if (await Portal.rewarded()) { revive(); } else b.disabled = false;
    }]);
    btns.push(['Upgrades', 'ghost', () => openShop(() => showCard())]);
    btns.push(['New shift', '', async () => { await Portal.midgame(); startRun(); }]);
    card({
      eyebrow: 'Out of hearts', title: `Shift over on day ${R.day}`,
      grid: [['Customers', R.served], ['Best WPM', R.bestWpm], ['Coins', `+${R.coins}`], ['Best day', store.bestDay]],
      text: 'Spend coins on upgrades to last longer next time.', btns,
    });
  }

  function revive() {
    R.revived = true; R.hearts = 1; D.ending = 0;
    // Customers who were about to walk off get a fresh start.
    for (const c of D.list) if (c.state === 'wait') c.patience = Math.max(c.patience, c.max * 0.6);
    showOnly(null); $('hud').hidden = false; $('pause').hidden = false; $('brew').hidden = store.up.brew === 0; showKb(true);
    playing = true; Portal.playStart(); banner('Back to work!', 'good small'); paintHud();
  }

  // ---------- Screens ----------
  let lastCard = null;
  function showOnly(id) { ['menu', 'card', 'shop', 'paused'].forEach((s) => { $(s).hidden = s !== id; }); }
  function card(spec) { lastCard = spec; showCard(); }
  function showCard() {
    const s = lastCard; showOnly('card'); $('hud').hidden = true;
    $('cardEyebrow').textContent = s.eyebrow; $('cardTitle').textContent = s.title; $('cardText').textContent = s.text;
    $('cardGrid').innerHTML = s.grid.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');
    const box = $('cardBtns'); box.innerHTML = '';
    for (const [label, cls, fn] of s.btns) {
      if (cls === 'ad' && !Portal.hasAds && Portal.kind !== 'none') continue;
      const b = document.createElement('button'); b.className = `btn ${cls}`; b.textContent = label;
      b.addEventListener('click', () => { Sound.ensure(); fn(b); }); box.appendChild(b);
    }
  }

  let shopBack = null;
  function openShop(back) {
    shopBack = back; showOnly('shop'); paintShop();
  }
  function paintShop() {
    $('shopCoins').textContent = store.coins;
    $('ups').innerHTML = Object.entries(UPS).map(([k, u]) => {
      const lv = store.up[k], max = u.cost.length, cost = u.cost[lv];
      return `<div class="up"><div><h3>${u.name} <span class="lv">${'●'.repeat(lv)}${'○'.repeat(max - lv)}</span></h3><p>${u.desc}</p></div>
        ${lv >= max ? '<b class="lv">MAX</b>' : `<button class="btn" data-k="${k}" ${store.coins < cost ? 'disabled' : ''}>🪙 ${cost}</button>`}</div>`;
    }).join('');
    $('ups').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k, cost = UPS[k].cost[store.up[k]];
      if (store.coins < cost) return;
      store.coins -= cost; store.up[k]++; save(); Sound.ensure(); Sound.coin(); paintShop(); paintMenu();
    }));
  }
  $('shopBack').addEventListener('click', () => { if (shopBack) shopBack(); else toMenu(); });
  $('shopBtn').addEventListener('click', () => { Sound.ensure(); openShop(toMenu); });

  function toMenu() { showOnly('menu'); paintMenu(); }
  function paintMenu() {
    $('stats').textContent = store.bestDay ? `Best day: ${store.bestDay}  ·  Best WPM: ${store.bestWpm}  ·  🪙 ${store.coins}` : (store.coins ? `🪙 ${store.coins}` : '');
  }
  $('play').addEventListener('click', () => { Sound.ensure(); startRun(); });

  function setPaused(p) {
    paused = p;
    if (p) Sound.suspend(); else Sound.resume();
  }
  function pauseGame() { if (!playing || paused) return; setPaused(true); Portal.playStop(); showOnly('paused'); }
  function resumeGame() { if (!paused || !playing) return; showOnly(null); setPaused(false); Portal.playStart(); }
  $('pause').addEventListener('click', pauseGame);
  $('resume').addEventListener('click', resumeGame);
  $('quit').addEventListener('click', () => { setPaused(false); D.ending = 1; R.hearts = 0; gameOver(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
  Portal.on('pause', () => setPaused(true));
  Portal.on('resume', () => { if ($('paused').hidden) setPaused(false); });
  Portal.on('audio', () => Sound.setMuted(quiet()));

  const muteBtn = $('mute');
  function paintMute() { muteBtn.textContent = store.muted ? '🔇' : '🔊'; }
  muteBtn.addEventListener('click', () => { store.muted = !store.muted; save(); Sound.ensure(); Sound.setMuted(quiet()); paintMute(); });
  $('brew').addEventListener('click', useBrew);

  function paintHud() {
    if (!R || !D) return;
    $('hDay').textContent = `Day ${R.day} · ${Math.min(D.served + D.lost, D.P.total)}/${D.P.total}`;
    $('hHearts').textContent = '❤️'.repeat(Math.max(0, R.hearts)) + '🤍'.repeat(Math.max(0, R.maxHearts - R.hearts));
    $('hCoins').textContent = store.coins + D.coins - D.banked;
    $('hCombo').hidden = D.combo < 2; $('hCombo').textContent = `Combo ×${D.combo}`;
    $('brewN').textContent = `×${D.brewLeft}`; $('brew').disabled = D.brewLeft <= 0;
  }

  let bannerT = 0;
  function banner(text, cls) {
    const b = $('banner'); b.textContent = text; b.className = cls || ''; b.hidden = false;
    b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    clearTimeout(bannerT); bannerT = setTimeout(() => { b.hidden = true; }, 1100);
  }

  // ---------- Keyboard input ----------
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { if (paused) resumeGame(); else pauseGame(); return; }
    if (!playing) {
      if (e.key === 'Enter' && !$('menu').hidden) { e.preventDefault(); Sound.ensure(); startRun(); }
      return;
    }
    if (e.key === 'Enter') { e.preventDefault(); useBrew(); return; }
    if (e.key.length === 1 && /[a-z ]/i.test(e.key)) { e.preventDefault(); handleKey(e.key); }
  });

  // ---------- On-screen keyboard ----------
  const kb = $('kb');
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  kb.innerHTML = ROWS.map((r) => `<div class="r">${[...r].map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>`).join('')
    + '<div class="r"><button class="space" data-k=" ">space</button></div>';
  const keyEls = {}; kb.querySelectorAll('button').forEach((b) => { keyEls[b.dataset.k] = b; });
  kb.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    e.preventDefault(); handleKey(b.dataset.k);
  });
  let touchUser = matchMedia('(pointer: coarse)').matches;
  addEventListener('touchstart', () => { if (!touchUser) { touchUser = true; if (playing) showKb(true); } }, { passive: true });
  function showKb(on) { kb.hidden = !(on && touchUser); resize(); }
  function flashKey(ch, ok) {
    const b = keyEls[ch]; if (!b) return;
    b.classList.remove('hit', 'miss'); void b.offsetWidth; b.classList.add(ok ? 'hit' : 'miss');
    setTimeout(() => b.classList.remove('hit', 'miss'), 140);
  }

  // ---------- Drawing ----------
  let W = 0, H = 0, AH = 0, dpr = 1, s = 1, ox = 0, oy = 0, VR = 960, VL = 0, gap = 140, bs = 1;
  const slotX = (i) => 440 + i * gap;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight; AH = H - (kb.hidden ? 0 : kb.offsetHeight);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    // Fit the customers' area (x 300..960) at least; show the whole scene when there is room.
    // Keep the band from above the speech bubbles (y 60) to the kerb (y 620) in view, and the whole street
    // width when it fits; narrow screens zoom in on the customers' area (x 300..960).
    s = Math.min(AH / 560, W / 960);
    if (s < 0.6 || AH > W * 1.15) s = Math.min(AH / 560, W / 680);
    ox = W / s >= SW ? (W - SW * s) / 2 : W - SW * s;
    oy = SH * s <= AH ? AH - SH * s : Math.max(AH - SH * s, (AH - 560 * s) / 2 - 60 * s);
    if (window.__ttView) ({ s, ox, oy } = window.__ttView(W, AH)); // promo-image framing only
    VR = (W - ox) / s; VL = -ox / s;
    // Wide screens: spread the queue out. Small screens: bigger speech bubbles.
    gap = Math.max(140, Math.min(300, (VR - 120 / s - 100 - 440) / 3));
    bs = Math.max(1, Math.min(1.45, 0.62 / s));
  }
  addEventListener('resize', resize);

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, -200, 0, 420);
    g.addColorStop(0, '#5aa9e6'); g.addColorStop(1, '#bfe3ff');
    ctx.fillStyle = g; ctx.fillRect(-2000, -1000, 5000, 1420);
    ctx.fillStyle = 'rgba(255,236,150,.35)'; ctx.beginPath(); ctx.arc(820, 80, 70, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe680'; ctx.beginPath(); ctx.arc(820, 80, 42, 0, 7); ctx.fill();
    // clouds
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (const [cx, cy, k] of [[160, 90, 1], [520, 60, .8], [-300, 120, 1.1], [1250, 100, .9]]) {
      const x = cx + ((clock * 8 * k) % 1400) - (cx + clock * 8 * k > 1700 ? 1400 : 0);
      ctx.beginPath(); ctx.arc(x, cy, 26 * k, 0, 7); ctx.arc(x + 30 * k, cy - 12 * k, 30 * k, 0, 7); ctx.arc(x + 62 * k, cy, 24 * k, 0, 7); ctx.fill();
    }
    for (const b of city) {
      ctx.fillStyle = b.c; ctx.fillRect(b.x, 420 - b.h, b.w, b.h);
      if (b.win) {
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        for (let y = 420 - b.h + 14; y < 400; y += 26) for (let x = b.x + 10; x < b.x + b.w - 14; x += 22) ctx.fillRect(x, y, 10, 14);
      }
    }
    // sidewalk + road edge
    ctx.fillStyle = '#e7e5e4'; ctx.fillRect(-2000, 420, 5000, 260);
    ctx.strokeStyle = 'rgba(0,0,0,.07)'; ctx.lineWidth = 2;
    for (let x = -2000; x < 3000; x += 80) { ctx.beginPath(); ctx.moveTo(x, 420); ctx.lineTo(x - 40, 680); ctx.stroke(); }
    ctx.fillStyle = '#a8a29e'; ctx.fillRect(-2000, 596, 5000, 10);
    ctx.fillStyle = '#57534e'; ctx.fillRect(-2000, 606, 5000, 400);
    ctx.fillStyle = '#fde047'; for (let x = -2000; x < 3000; x += 90) ctx.fillRect(x, 640, 46, 6);
  }

  function drawTruck() {
    // body
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(200, 566, 190, 14, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f43f5e'; rr(30, 210, 340, 330, 26); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(30, 470, 340, 16);
    ctx.fillStyle = '#be123c'; rr(30, 486, 340, 54, [0, 0, 26, 26]); ctx.fill();
    // sign
    ctx.fillStyle = '#1e293b'; rr(70, 160, 260, 56, 14); ctx.fill();
    ctx.fillStyle = '#fbbf24'; ctx.font = '900 32px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TYPE TRUCK', 200, 189);
    // window + chef
    ctx.fillStyle = '#3f2a1d'; rr(70, 262, 260, 140, 10); ctx.fill();
    const chefY = 340 + Math.sin(clock * 3) * 3;
    ctx.fillStyle = '#fff'; rr(170, chefY + 18, 60, 60, 16); ctx.fill();
    ctx.fillStyle = '#e0ac69'; ctx.beginPath(); ctx.arc(200, chefY, 24, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(188, chefY - 32, 13, 0, 7); ctx.arc(200, chefY - 38, 15, 0, 7); ctx.arc(213, chefY - 32, 13, 0, 7); ctx.fill();
    ctx.fillRect(182, chefY - 30, 36, 10);
    ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.arc(192, chefY - 2, 3, 0, 7); ctx.arc(208, chefY - 2, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(200, chefY + 6, 7, 0.2, Math.PI - 0.2); ctx.stroke();
    // awning
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? '#fff' : '#fbbf24';
      ctx.beginPath(); ctx.moveTo(60 + i * 31, 240); ctx.lineTo(91 + i * 31, 240); ctx.lineTo(91 + i * 31, 262);
      ctx.arc(75.5 + i * 31, 262, 15.5, 0, Math.PI); ctx.closePath(); ctx.fill();
    }
    // counter
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(56, 398, 288, 16);
    ctx.font = '28px system-ui'; ctx.fillText('🍔', 100, 384); ctx.fillText('🥤', 300, 384);
    // wheels
    for (const x of [100, 300]) {
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(x, 540, 34, 0, 7); ctx.fill();
      ctx.fillStyle = '#9ca3af'; ctx.beginPath(); ctx.arc(x, 540, 13, 0, 7); ctx.fill();
    }
  }

  function drawCustomer(c) {
    const walking = c.state === 'walk' || c.state === 'leave' || c.state === 'angry';
    const bob = walking ? Math.abs(Math.sin(c.phase)) * 6 : Math.sin(c.phase * 0.25) * 1.5;
    const x = c.x, feet = GROUND, frac = c.state === 'wait' ? c.patience / c.max : 1;
    const mood = c.state === 'angry' ? 0 : c.state === 'fed' || c.state === 'leave' ? 2 : frac > 0.5 ? 2 : frac > 0.25 ? 1 : 0;
    const shake = c.state === 'wait' && frac < 0.2 ? Math.sin(clock * 40) * 2 : 0;
    ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.beginPath(); ctx.ellipse(x, feet + 4, 30, 7, 0, 0, 7); ctx.fill();
    // legs
    const step = walking ? Math.sin(c.phase) * 8 : 0;
    ctx.fillStyle = '#334155'; rr(x - 17 + step, feet - 46, 14, 46, 6); ctx.fill(); rr(x + 3 - step, feet - 46, 14, 46, 6); ctx.fill();
    // body
    const by = feet - 116 - bob;
    ctx.fillStyle = c.shirt; rr(x - 30 + shake, by, 60, 76, 20); ctx.fill();
    // arms holding food when fed
    if (c.state === 'fed' || c.state === 'leave') { ctx.font = '34px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(c.emoji, x + 30, by + 38); }
    // head
    const hy = by - 26;
    ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(x + shake, hy, 27, 0, 7); ctx.fill();
    ctx.fillStyle = c.hair;
    if (c.hat === 'cap') { ctx.fillStyle = c.shirt; ctx.beginPath(); ctx.arc(x + shake, hy - 6, 27, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 36 + shake, hy - 8, 30, 7); }
    else if (c.hat === 'beanie') { ctx.fillStyle = '#e11d48'; ctx.beginPath(); ctx.arc(x + shake, hy - 8, 26, Math.PI, 0); ctx.fill(); ctx.beginPath(); ctx.arc(x + shake, hy - 36, 7, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(x + shake, hy - 8, 26, Math.PI * 1.05, -0.05); ctx.fill(); if (c.hat === 'bow') { ctx.fillStyle = '#f472b6'; ctx.beginPath(); ctx.arc(x + 18 + shake, hy - 26, 8, 0, 7); ctx.arc(x + 30 + shake, hy - 30, 8, 0, 7); ctx.fill(); } }
    // face (looking left at the truck)
    const fx0 = x - 6 + shake;
    ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.arc(fx0 - 8, hy + 2, 3.2, 0, 7); ctx.arc(fx0 + 8, hy + 2, 3.2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 2.5; ctx.beginPath();
    if (mood === 2) ctx.arc(fx0, hy + 10, 7, 0.2, Math.PI - 0.2);
    else if (mood === 1) { ctx.moveTo(fx0 - 6, hy + 14); ctx.lineTo(fx0 + 6, hy + 14); }
    else { ctx.arc(fx0, hy + 20, 7, Math.PI + 0.3, -0.3); }
    ctx.stroke();
    if (mood === 0) {
      ctx.fillStyle = 'rgba(239,68,68,.45)'; ctx.beginPath(); ctx.arc(fx0 - 15, hy + 9, 5, 0, 7); ctx.arc(fx0 + 15, hy + 9, 5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fx0 - 13, hy - 8); ctx.lineTo(fx0 - 4, hy - 4); ctx.moveTo(fx0 + 13, hy - 8); ctx.lineTo(fx0 + 4, hy - 4); ctx.stroke();
    }
  }

  const MONO = '800 25px ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace';
  function drawBubble(c) {
    if (c.state !== 'wait') return;
    const isT = D.target === c, frac = Math.max(0, c.patience / c.max);
    ctx.font = MONO;
    const tw = ctx.measureText(c.word).width, w = Math.max(104, tw + 30), h = 82;
    const sx = c.shake > 0 ? Math.sin(c.shake * 60) * 6 : 0;
    const headY = GROUND - 170;
    // The upper row keeps clear of the pause/sound buttons in the top-right corner.
    const half = (w / 2) * bs + 8, right = VR - (BUBBLE_Y[c.slot] < 200 ? 110 / s : 0) - half;
    const cx = Math.max(VL + half, Math.min(right, c.x));
    ctx.save(); ctx.translate(cx, BUBBLE_Y[c.slot] + 41); ctx.scale(bs, bs); ctx.translate(-cx, -(BUBBLE_Y[c.slot] + 41));
    const x = cx - w / 2 + sx, y = BUBBLE_Y[c.slot] - h / 2;
    // tail
    const tx = Math.max(x + 18, Math.min(x + w - 18, c.x));
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(tx - 10, y + h - 2); ctx.lineTo(tx + 10, y + h - 2); ctx.lineTo(tx - 4, y + h + 22); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
    rr(x, y, w, h, 16); ctx.fill(); ctx.shadowColor = 'transparent';
    if (isT) { ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4; rr(x, y, w, h, 16); ctx.stroke(); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '26px system-ui'; ctx.fillText(c.emoji, cx + sx, y + 22);
    // word: typed part green, the rest dark, a caret under the next letter
    ctx.font = MONO; ctx.textAlign = 'left';
    const left = cx - tw / 2 + sx, wy = y + 52;
    const done = isT ? c.typed : 0;
    ctx.fillStyle = '#16a34a'; ctx.fillText(c.word.slice(0, done), left, wy);
    const dw = ctx.measureText(c.word.slice(0, done)).width;
    ctx.fillStyle = '#1f2937'; ctx.fillText(c.word.slice(done), left + dw, wy);
    if (isT && done < c.word.length) {
      const cw = ctx.measureText(c.word[done]).width;
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(left + dw, wy + 15, Math.max(cw, 12), 3);
    }
    // patience bar
    ctx.fillStyle = '#e5e7eb'; rr(x + 12, y + h - 9, w - 24, 5, 3); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#22c55e' : frac > 0.25 ? '#f59e0b' : '#ef4444';
    rr(x + 12, y + h - 9, (w - 24) * frac, 5, 3); ctx.fill();
    ctx.restore();
  }

  function drawFx() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const f of fx) {
      if (f.kind === 'food') {
        const k = Math.min(1, f.t / 0.4); if (k >= 1) continue;
        const x = f.x0 + (f.x1 - f.x0) * k, y = f.y0 + (f.y1 - f.y0) * k - Math.sin(k * Math.PI) * 120;
        ctx.font = '40px system-ui'; ctx.fillText(f.emoji, x, y);
      } else {
        ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
        ctx.font = '900 30px system-ui, sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.35)';
        ctx.strokeText(f.text, f.x, f.y - f.t * 60); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 60);
        ctx.globalAlpha = 1;
      }
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#57534e'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
    drawBackground();
    drawTruck();
    if (D) {
      const list = [...D.list].sort((a, b) => a.x - b.x);
      for (const c of list) drawCustomer(c);
      for (const c of list) if (c !== D.target) drawBubble(c);
      if (D.target) drawBubble(D.target);
      if (playing && D.hintT > 0 && D.list.some((c) => c.state === 'wait')) {
        ctx.font = '800 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const t = 'Type an order to serve it — start with its first letter';
        const w = ctx.measureText(t).width + 36;
        const hx = Math.max(VL + w / 2 + 8, Math.min(VR - w / 2 - 8, 620));
        ctx.fillStyle = 'rgba(20,24,40,.8)'; rr(hx - w / 2, 110 - 22, w, 44, 22); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(t, hx, 110);
      }
    }
    drawFx();
    if (D && D.slow > 0 && playing) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = `rgba(124,58,237,${0.12 + Math.sin(clock * 4) * 0.04})`; ctx.fillRect(0, 0, W, AH);
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- Start ----------
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { const q = Array.isArray(r) ? r[0] : r; this.moveTo(x + q, y); this.arcTo(x + w, y, x + w, y + h, q); this.arcTo(x + w, y + h, x, y + h, q); this.arcTo(x, y + h, x, y, q); this.arcTo(x, y, x + w, y, q); this.closePath(); };
  }
  resize(); paintMute(); paintMenu();
  Portal.init().then(() => {
    const saved = parse(Portal.getItem(KEY));
    if (Object.keys(saved).length) { absorb(saved); paintMute(); paintMenu(); Sound.setMuted(quiet()); }
    Portal.loaded();
  });
  requestAnimationFrame(frame);

  // Test hook (used by the automated test only).
  window.__tt = { get R() { return R; }, get D() { return D; }, store, handleKey, useBrew, dayParams, T1, T2, T3 };
})();
