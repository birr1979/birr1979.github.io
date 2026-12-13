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

  // ---------- Daily goal, streak and gift: reasons to come back tomorrow ----------
  const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); // local calendar day
  const GOALS = [
    { text: 'Serve 30 customers today', need: 30, of: (t) => t.served },
    { text: 'Reach day 3 in one shift', need: 3, of: (t) => t.day },
    { text: 'Get a ×9 combo', need: 9, of: (t) => t.combo },
    { text: 'Finish a day without losing a customer', need: 1, of: (t) => t.perfect },
    { text: 'Earn 250 coins today', need: 250, of: (t) => t.coins },
    { text: 'Type at 30 WPM for a whole day', need: 30, of: (t) => t.wpm },
  ];
  const daily = {
    get goal() { return GOALS[today() % GOALS.length]; },
    get t() { // today's tallies, fresh each calendar day
      if (!store.today || store.today.d !== today()) store.today = { d: today(), served: 0, day: 0, combo: 0, perfect: 0, coins: 0, wpm: 0 };
      return store.today;
    },
    get done() { return store.goalDay === today(); },
    get streak() { return (store.goalDay || 0) >= today() - 1 ? store.goalStreak || 0 : 0; },
    get reward() { return 100 + 25 * Math.min(6, this.streak); },
    progress() { return Math.min(this.goal.need, this.goal.of(this.t)); },
    // Call after today's tallies change; pays out once when the goal is reached.
    check() {
      if (this.done || this.progress() < this.goal.need) return false;
      const pay = this.reward;
      store.goalStreak = this.streak + 1; store.goalDay = today(); store.coins += pay; if (R) R.coins += pay; save();
      banner(`📅 Daily goal done! +${pay} 🪙`, 'good'); Sound.best(); burst(SW / 2, 140, 40, 'conf', ['#ff6b6b', '#ffd93d', '#6bcbff', '#7ee081', '#ff9ff3']);
      paintHud();
      return pay;
    },
    line() {
      const s = this.streak, fire = s > 0 ? ` · 🔥 ${s} day${s > 1 ? 's' : ''}` : '';
      return this.done ? `✅ Daily goal done${fire} · new goal tomorrow` : `📅 ${this.goal.text} · ${this.progress()}/${this.goal.need} · +${this.reward} 🪙${fire}`;
    },
  };
  // A small gift for coming back on a new day (not on the very first visit).
  let gift = 0;
  function visit() {
    const d = today();
    if (store.lastVisit === d) return;
    if (store.lastVisit) { store.visitStreak = store.lastVisit === d - 1 ? (store.visitStreak || 1) + 1 : 1; gift = 20 + 10 * Math.min(8, store.visitStreak); store.coins += gift; }
    else store.visitStreak = 1;
    store.lastVisit = d; save();
  }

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
    // Background music: a light street-food loop, scheduled a little ahead of time.
    let music = 0, mGain = null, noise = null;
    function note(m, t, dur, type, vol) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(mGain); o.start(t); o.stop(t + dur + 0.05);
    }
    function hat(t, vol) {
      if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * 0.06, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = noise; f.type = 'highpass'; f.frequency.value = 7000;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      src.connect(f); f.connect(g); g.connect(mGain); src.start(t); src.stop(t + 0.06);
    }
    const BASS = [48, 45, 41, 43], CH = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
    const MEL = [[72, 0, 76, 0, 79, 0, 76, 74, 72, 0, 0, 69, 72, 0, 76, 0, 77, 0, 76, 0, 72, 0, 69, 0, 71, 0, 74, 0, 79, 0, 0, 0],
      [79, 0, 79, 76, 74, 0, 72, 0, 76, 0, 72, 0, 69, 0, 72, 0, 72, 0, 74, 0, 77, 0, 76, 0, 74, 0, 71, 0, 67, 0, 0, 0]];
    function startMusic() {
      ensure(); if (!ac || music) return;
      if (!mGain) { mGain = ac.createGain(); mGain.gain.value = 0.6; mGain.connect(master); }
      const spb = 60 / 116 / 2; let step = 0, next = ac.currentTime + 0.1;
      music = setInterval(() => {
        if (ac.state !== 'running') return;
        if (next < ac.currentTime - 0.3) next = ac.currentTime + 0.05;
        while (next < ac.currentTime + 0.15) {
          const bar = Math.floor(step / 8) % 4, loop = Math.floor(step / 32);
          if (step % 4 === 0) note(BASS[bar] - 12, next, spb * 3.5, 'triangle', 0.32);
          if (step % 4 === 2) note(BASS[bar], next, spb * 1.2, 'triangle', 0.16);
          if (step % 8 === 2 || step % 8 === 6) CH[bar].forEach((m) => note(m, next, spb * 1.5, 'square', 0.022));
          hat(next, step % 2 ? 0.045 : 0.018);
          const m = MEL[loop % 2][step % 32]; if (m && loop % 4 !== 3) note(m, next, spb * 1.7, 'triangle', 0.1);
          step++; next += spb;
        }
      }, 30);
    }
    function stopMusic() { clearInterval(music); music = 0; }
    return {
      ensure,
      key() { tone(1700 + Math.random() * 300, 0.03, 'square', 0.05); },
      miss() { tone(150, 0.14, 'sawtooth', 0.16, 110); },
      serve() { tone(880, 0.12, 'triangle', 0.25); tone(1320, 0.2, 'triangle', 0.22, 0, 0.08); },
      coin() { tone(1900, 0.08, 'square', 0.06); tone(2500, 0.12, 'square', 0.05, 0, 0.06); },
      angry() { tone(320, 0.35, 'sawtooth', 0.14, 140); },
      done() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.22, 0, i * 0.11)); },
      brew() { tone(600, 0.5, 'sine', 0.2, 200); },
      pop() { tone(2600, 0.05, 'sine', 0.08, 3400); },
      tick() { tone(1250, 0.04, 'square', 0.035); },
      star(i) { tone(880 * Math.pow(1.26, i), 0.18, 'triangle', 0.2); },
      best() { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.2, 'triangle', 0.18, 0, i * 0.08)); },
      combo() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.12, 'square', 0.05, 0, i * 0.05)); },
      startMusic, stopMusic,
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

  // ---------- Holiday seasons: picked from the player's date (preview with ?season=xmas, ?season=none) ----------
  const SEASONS = {
    xmas: { name: 'Holiday', icon: '🎄', hat: 'santa', fall: 'snow', lights: ['#ef4444', '#22c55e', '#fde047', '#ffffff'],
      treats: [['cocoa', '☕'], ['eggnog', '🥛'], ['cookies', '🍪'], ['pudding', '🍮'], ['gingerbread', '🍪'], ['peppermint', '🍬'], ['chestnuts', '🌰'],
        ['candy cane', '🍬'], ['hot cocoa', '☕'], ['fruit cake', '🍰'], ['yule log', '🍫']] },
    valentine: { name: "Valentine's", icon: '💝', hat: 'hearts', fall: 'hearts', lights: ['#ff6b9d', '#ff3d6e', '#ffffff', '#ffb3c7'],
      treats: [['fudge', '🍫'], ['truffle', '🍫'], ['cherries', '🍒'], ['strawberries', '🍓'], ['red velvet', '🍰'], ['heart cookie', '🍪'], ['pink lemonade', '🍹']] },
    spring: { name: 'Spring', icon: '🌸', hat: 'bunny', fall: 'petals', lights: ['#f9a8d4', '#a7f3d0', '#fde68a', '#c4b5fd'],
      treats: [['muffin', '🧁'], ['jelly', '🍬'], ['crepes', '🥞'], ['carrot cake', '🥕'], ['jelly beans', '🍬'], ['hot cross bun', '🍞'], ['lemon cake', '🍋']] },
    summer: { name: 'Summer', icon: '☀️', hat: 'shades', fall: null, lights: ['#38bdf8', '#facc15', '#fb7185', '#4ade80'],
      treats: [['slushie', '🍧'], ['lemonade', '🍋'], ['popsicle', '🍭'], ['watermelon', '🍉'], ['snow cone', '🍧'], ['iced coffee', '🧋'], ['fruit cup', '🍓']] },
    halloween: { name: 'Halloween', icon: '🎃', hat: 'witch', fall: 'bats', lights: ['#f97316', '#a855f7', '#84cc16', '#f97316'],
      treats: [['toffee', '🍬'], ['goblin', '🧁'], ['candy', '🍬'], ['pumpkin pie', '🥧'], ['candy corn', '🍬'], ['caramel apple', '🍎'], ['spooky soup', '🍲']] },
    harvest: { name: 'Harvest', icon: '🍂', hat: null, fall: 'leaves', lights: ['#f59e0b', '#ea580c', '#facc15', '#b45309'],
      treats: [['cider', '🧃'], ['yams', '🍠'], ['pecan pie', '🥧'], ['corn bread', '🌽'], ['apple cider', '🧃'], ['sweet potato', '🍠'], ['mashed potato', '🥔']] },
  };
  const season = (() => {
    const q = new URLSearchParams(location.search).get('season');
    if (q) return SEASONS[q] || null;
    const d = new Date(), md = (d.getMonth() + 1) * 100 + d.getDate(); // e.g. 1225 = 25 December
    return md >= 1201 || md <= 106 ? SEASONS.xmas : md >= 207 && md <= 215 ? SEASONS.valentine : md >= 320 && md <= 425 ? SEASONS.spring
      : md >= 621 && md <= 831 ? SEASONS.summer : md >= 1010 && md <= 1101 ? SEASONS.halloween : md >= 1102 && md <= 1130 ? SEASONS.harvest : null;
  })();

  // ---------- Upgrades ----------
  const UPS = {
    bench: { icon: '🪑', name: 'Comfy bench', desc: 'Customers wait 12% longer per level.', cost: [40, 90, 180, 320, 500] },
    tips: { icon: '💰', name: 'Tip jar', desc: '+15% coins per level.', cost: [50, 110, 220, 380, 600] },
    heart: { icon: '❤️', name: 'Spare heart', desc: 'Start each shift with one more heart.', cost: [150, 450] },
    brew: { icon: '☕', name: 'Slow brew', desc: 'Slow time for 5 seconds. One use per day per level (Enter key).', cost: [80, 200, 420] },
  };

  // ---------- Scene layout (logical 960 x 640) ----------
  const SW = 960, SH = 640, GROUND = 560;
  const BUBBLE_Y = [262, 180, 262, 180];
  const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0522d'];
  const SHIRT = ['#3b82f6', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#eab308', '#64748b', '#ef4444'];
  const HAIR = ['#2d1b0e', '#5b3a1a', '#111', '#c2a25b', '#8b4513', '#6b7280'];
  const PANTS = ['#2f3e66', '#4a4e69', '#6b4f3a', '#27324a', '#3d5a80', '#7c5c99', '#5b6b3a'];
  const SHOE = ['#2b2140', '#f8fafc', '#b45309', '#e11d48', '#2563eb'];
  const STYLES = ['short', 'short', 'long', 'bun', 'afro', 'spiky', 'bald', 'pony'];
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  function person(extra) {
    return Object.assign({
      skin: rnd(SKIN), shirt: rnd(SHIRT), hair: rnd(HAIR), pants: rnd(PANTS), shoe: rnd(SHOE), style: rnd(STYLES),
      hat: season && season.hat && Math.random() < 0.3 ? season.hat : Math.random() < 0.2 ? rnd(['cap', 'beanie']) : null, glasses: Math.random() < 0.22, phones: Math.random() < 0.12,
      h: 0.92 + Math.random() * 0.18, wd: 0.9 + Math.random() * 0.22, phase: Math.random() * 6, blink: Math.random() * 4,
      shake: 0, fed: null, dust: 0, pop: 0,
    }, extra);
  }


  // ---------- State ----------
  let paused = false, playing = false, clock = 0;
  let R = null; // the run (a shift of several days)
  let D = null; // the current day
  const fx = []; // floating text and flying food
  const parts = []; // particles: sparks, confetti, dust, coins flying to the counter
  const amb = []; // people walking past on the title screen
  let quake = 0, chefT = 0, ambT = 1;

  function dayParams(day) {
    const bench = 1 + 0.12 * store.up.bench;
    const mix = day === 1 ? [1, 0, 0] : day === 2 ? [0.7, 0.3, 0] : day === 3 ? [0.4, 0.45, 0.15] : day < 6 ? [0.25, 0.45, 0.3] : [0.15, 0.45, 0.4];
    return {
      total: day === 1 ? 6 : 6 + day * 2, // a short first day: the first win comes quickly
      gap: Math.max(1.05, 3.1 - day * 0.24),
      patience: Math.max(7, 16 - day * 0.9) * bench * (day === 1 ? 1.25 : 1),
      mix,
    };
  }

  function startRun() {
    R = { day: 0, maxHearts: 3 + store.up.heart, hearts: 3 + store.up.heart, served: 0, coins: 0, revived: false, bestWpm: 0 };
    startDay(1);
  }

  function startDay(n) {
    R.day = n;
    const healed = n > 1 && R.hearts < R.maxHearts;
    if (n > 1) R.hearts = Math.min(R.maxHearts, R.hearts + 1);
    const P = dayParams(n);
    D = { P, spawned: 0, spawnT: n === 1 ? 1.4 : 0.3, list: [], target: null, typed: 0, mistakes: 0, active: 0, combo: 0, bestCombo: 0,
      coins: 0, banked: 0, served: 0, lost: 0, brewLeft: store.up.brew, slow: 0, ending: 0, doubled: false, hintT: n === 1 ? 9 : 0 };
    showOnly(null);
    $('hud').hidden = false; $('pause').hidden = false; $('helpHud').hidden = false;
    $('brew').hidden = store.up.brew === 0;
    showKb(true);
    banner(`Day ${n} · ${SKIES[(n - 1) % SKIES.length].name}`, 'good');
    const TIPS = { 2: '🥞 New: longer orders!', 3: '🍦 New: two-word orders. Press SPACE between the words!', 5: '🌙 Night shift: the busiest crowd yet!' };
    const fresh = !store.served && !R.served;
    if (n === 1 && fresh) tip('⌨️ Type the words to serve customers. Start with the orange letter!');
    else if (n === 1) tip(daily.done && season ? `${season.icon} ${season.name} treats on the menu: +50% coins!` : daily.line());
    else if (n === 2 && !daily.done) tip(daily.line());
    else if (TIPS[n]) tip(TIPS[n]); else if (n > 1) tip('⚡ Busier today: customers are less patient!');
    amb.length = 0; parts.length = 0;
    playing = true; paused = false;
    Portal.playStart(); Sound.startMusic();
    paintHud(); if (healed) kick($('hHearts'), 'bump');
  }

  function pickOrder(slot) {
    const [a, b] = D.P.mix, r = Math.random();
    const pool = r < a ? T1 : r < a + b ? T2 : T3;
    const used = new Set(D.list.filter((c) => c.state === 'walk' || c.state === 'wait').map((c) => c.word[0]));
    const recent = new Set(D.list.slice(-6).map((c) => c.word));
    // The two upper-row bubbles (slots 1 and 3) sit side by side: only one of them may hold a long order.
    const other = (slot === 1 || slot === 3) && D.list.find((c) => (c.state === 'walk' || c.state === 'wait') && c.slot === 4 - slot);
    const fits = (w) => !other || (other.word.length < 10 && w.length < 10) || w.length < 8;
    if (season && Math.random() < 0.3) { // a holiday treat, sized for the day
      const ok = season.treats.filter(([w]) => (D.P.mix[2] > 0 || !w.includes(' ')) && (D.P.mix[1] > 0 || w.length <= 6) && !used.has(w[0]) && !recent.has(w) && fits(w));
      if (ok.length) return [...rnd(ok), true];
    }
    for (let i = 0; i < 40; i++) {
      const o = rnd(pool);
      if (!used.has(o[0][0]) && !recent.has(o[0]) && fits(o[0])) return o;
    }
    // Fall back to any order with a free first letter.
    const all = T1.concat(T2, T3).filter((o) => !used.has(o[0][0]) && fits(o[0]));
    return all.length ? rnd(all) : null;
  }

  function spawn() {
    const taken = new Set(D.list.filter((c) => c.state === 'walk' || c.state === 'wait').map((c) => c.slot));
    const free = [0, 1, 2, 3].filter((i) => !taken.has(i));
    if (!free.length) return false;
    const slot = free[Math.floor(Math.random() * free.length)];
    const o = pickOrder(slot); if (!o) return false;
    D.list.push(person({
      word: o[0], emoji: o[1], treat: !!o[2], slot, x: VR + 60 + Math.random() * 40, state: 'walk', typed: 0,
      patience: D.P.patience * (1 + o[0].length / 22), max: D.P.patience * (1 + o[0].length / 22),
    }));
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
    c.typed++; D.typed++; c.pop = 0.12; Sound.key(); flashKey(ch, true);
    D.hintT = 0;
    if (c.typed === c.word.length) serve(c);
  }

  function miss(ch) {
    D.mistakes++; D.combo = 0; Sound.miss(); flashKey(ch, false);
    if (D.target) { D.target.shake = 0.3; D.target.missed = true; }
    quake = Math.max(quake, 0.12);
    paintHud();
  }

  function serve(c) {
    const frac = Math.max(0, c.patience / c.max);
    D.combo++; D.bestCombo = Math.max(D.bestCombo, D.combo);
    const mult = (1 + 0.15 * store.up.tips) * (1 + Math.min(D.combo - 1, 10) * 0.1);
    const coins = Math.round((4 + c.word.replace(/ /g, '').length) * (0.6 + frac) * mult * (c.treat ? 1.5 : 1));
    D.coins += coins; D.served++; R.served++;
    const t = daily.t; t.served++; t.combo = Math.max(t.combo, D.combo);
    c.state = 'fed'; c.fed = 0;
    fx.push({ kind: 'food', emoji: c.emoji, x0: 250, y0: 372, x1: c.x - 30, y1: GROUND - 150, t: 0 });
    fx.push({ kind: 'text', text: `+${coins}`, x: c.x, y: BUBBLE_Y[c.slot] - 50, t: 0, color: '#ffd23f' });
    fx.push({ kind: 'text', text: '❤️', x: c.x + 26, y: GROUND - 190, t: 0.15, color: '#fff', size: 24 });
    burst(c.x, BUBBLE_Y[c.slot] + 10, 14, 'spark', ['#ffd23f', '#ffffff', '#7ee081', '#6bcbff']);
    for (let i = 0; i < Math.min(8, 2 + Math.round(coins / 6)); i++) parts.push({ kind: 'coin', x0: c.x, y0: BUBBLE_Y[c.slot], t: -i * 0.06, life: 0.6 });
    chefT = 0.35;
    const praise = c.treat ? `${season.icon} Treat bonus!` : !c.missed && c.word.length >= 6 ? 'Perfect!' : frac > 0.7 ? 'Speedy!' : null;
    if (praise) fx.push({ kind: 'text', text: praise, x: c.x, y: BUBBLE_Y[c.slot] - 90, t: 0, color: c.treat ? '#ff9ff3' : praise === 'Perfect!' ? '#7ee081' : '#6bcbff', size: 26 });
    if (D.combo >= 3 && D.combo % 3 === 0) {
      banner(`Combo ×${D.combo}!`, 'good small'); Sound.combo();
      burst(c.x, 160, 36, 'conf', ['#ff6b6b', '#ffd93d', '#6bcbff', '#7ee081', '#ff9ff3']);
    }
    D.target = null;
    Sound.serve(); setTimeout(() => Sound.coin(), 160);
    paintHud(); daily.check();
  }

  function useBrew() {
    if (!playing || paused || !D || D.brewLeft <= 0 || D.slow > 0) return;
    D.brewLeft--; D.slow = 5; Sound.ensure(); Sound.brew(); banner('Slow brew!', 'good small'); paintHud();
  }

  // ---------- Update ----------
  function update(dt) {
    clock += dt;
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t > 1.1) fx.splice(i, 1); }
    if (quake > 0) quake = Math.max(0, quake - dt);
    if (chefT > 0) chefT = Math.max(0, chefT - dt);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t += dt;
      if (p.kind === 'coin') { if (p.t >= p.life) { parts.splice(i, 1); if (!p.done) { p.done = 1; bumpCoins(); } } continue; }
      p.vy += (p.kind === 'dust' ? -40 : p.kind === 'conf' ? 380 : 700) * dt;
      if (p.kind === 'conf') p.vx *= 1 - dt * 1.5;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 8;
      if (p.t > p.life) parts.splice(i, 1);
    }
    // People strolling past when the truck is closed.
    if (!playing && !paused) {
      ambT -= dt;
      if (ambT <= 0 && amb.length < 4) {
        ambT = 2.5 + Math.random() * 3; const dir = Math.random() < 0.5 ? 1 : -1;
        amb.push(person({ state: 'amb', dir, x: dir > 0 ? VL - 60 : VR + 60, v: 70 + Math.random() * 40 }));
      }
      for (const a of amb) { a.x += a.dir * a.v * dt; a.phase += dt * 7; }
      for (let i = amb.length - 1; i >= 0; i--) if (amb[i].x < VL - 120 || amb[i].x > VR + 120) amb.splice(i, 1);
    }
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
      if (c.pop > 0) c.pop = Math.max(0, c.pop - dt);
      if (c.state === 'walk' || c.state === 'leave' || c.state === 'angry') {
        c.dust -= dt;
        if (c.dust <= 0) { c.dust = 0.18; parts.push({ kind: 'dust', x: c.x + (c.state === 'walk' ? 14 : -14), y: GROUND - 4, vx: 0, vy: -10, t: 0, life: 0.5, r: 5 + Math.random() * 4, rot: 0 }); }
      }
      if (c.state === 'walk') {
        c.x -= 300 * dt; if (c.x <= slotX(c.slot)) { c.x = slotX(c.slot); c.state = 'wait'; c.bubT = 0; Sound.pop(); }
      } else if (c.state === 'wait') {
        c.bubT = (c.bubT || 0) + dt;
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

    const urgent = D.list.some((c) => c.state === 'wait' && c.patience / c.max < 0.2);
    D.tickT = (D.tickT || 0) - dt;
    if (urgent && D.tickT <= 0) { D.tickT = 0.5; Sound.tick(); }
    const busy = D.list.some((c) => c.state === 'walk' || c.state === 'wait' || c.state === 'fed');
    if (!D.ending && D.spawned >= D.P.total && !busy) { D.ending = 1; setTimeout(endDay, 700); }
  }

  function walkOff(c) {
    c.state = 'angry'; D.lost++; R.hearts--; D.combo = 0;
    if (D.target === c) D.target = null;
    fx.push({ kind: 'text', text: '💔', x: c.x, y: GROUND - 170, t: 0, color: '#fff' });
    quake = Math.max(quake, 0.3);
    Sound.angry(); paintHud(); kick($('hHearts'), 'hurt');
    if (R.hearts <= 0) { D.ending = 1; setTimeout(gameOver, 600); }
  }

  // ---------- Day end / game over ----------
  const wpm = () => (D.active > 3 ? Math.round((D.typed / 5) / (D.active / 60)) : 0);
  const acc = () => (D.typed + D.mistakes ? Math.round(100 * D.typed / (D.typed + D.mistakes)) : 100);
  function bank() {
    const add = D.coins - D.banked; D.banked = D.coins;
    store.coins += add; R.coins += add; daily.t.coins += add;
    store.bestWpm = Math.max(store.bestWpm, wpm()); R.bestWpm = Math.max(R.bestWpm, wpm());
    save();
  }
  function stopPlay() { $('tip').hidden = true; playing = false; Sound.stopMusic(); Portal.playStop(); showKb(false); $('pause').hidden = true; $('helpHud').hidden = true; $('brew').hidden = true; }

  function endDay() {
    const before = { wpm: store.bestWpm, day: store.bestDay };
    stopPlay(); bank(); Sound.done();
    const t = daily.t; t.day = Math.max(t.day, R.day); if (!D.lost) t.perfect = 1; if (D.served >= 4) t.wpm = Math.max(t.wpm, wpm());
    const goalNow = daily.check();
    const stars = 1 + (D.lost === 0 ? 1 : 0) + (acc() >= 95 ? 1 : 0);
    const best = wpm() > before.wpm && before.wpm > 0 ? `🏆 New best: ${wpm()} WPM!` : R.day > before.day && before.day > 0 ? `🏆 New best: day ${R.day}!` : '';
    store.bestDay = Math.max(store.bestDay, R.day); store.served = (store.served || 0) + D.served; save();
    card({
      eyebrow: `Day ${R.day} complete`, title: D.lost ? 'Nice shift!' : 'Perfect day! ⭐',
      grid: [['Served', `${D.served}/${D.P.total}`], ['WPM', wpm()], ['Accuracy', `${acc()}%`], ['Coins', `+${D.coins}`]],
      text: `Best combo ×${D.bestCombo}. Tomorrow gets busier.`, stars, best, daily: goalNow ? `🎉 Daily goal done! +${goalNow} 🪙 · 🔥 ${daily.streak} day${daily.streak > 1 ? 's' : ''}` : daily.line(), auto: true,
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
      daily: daily.done ? `${daily.line()}. 🎁 Come back tomorrow for a gift!` : `${daily.line()} · 🎁 Gift tomorrow!`,
    });
  }

  function revive() {
    R.revived = true; R.hearts = 1; D.ending = 0;
    // Customers who were about to walk off get a fresh start.
    for (const c of D.list) if (c.state === 'wait') c.patience = Math.max(c.patience, c.max * 0.6);
    showOnly(null); $('hud').hidden = false; $('pause').hidden = false; $('helpHud').hidden = false; $('brew').hidden = store.up.brew === 0; showKb(true);
    playing = true; Portal.playStart(); Sound.startMusic(); banner('Back to work!', 'good small'); paintHud();
  }

  // ---------- Screens ----------
  let lastCard = null;
  function showOnly(id) { ['menu', 'card', 'shop', 'paused', 'help'].forEach((s) => { $(s).hidden = s !== id; }); }
  function card(spec) { lastCard = spec; showCard(); }
  function showCard() {
    const s = lastCard; showOnly('card'); $('hud').hidden = true;
    $('cardEyebrow').textContent = s.eyebrow; $('cardTitle').textContent = s.title; $('cardText').textContent = s.text;
    $('cardGrid').innerHTML = s.grid.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');
    countUp($('cardGrid'));
    const st = $('cardStars'); st.hidden = !s.stars;
    if (s.stars) {
      st.innerHTML = [0, 1, 2].map((i) => `<span class="${i < s.stars ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.25}s">★</span>`).join('');
      if (!s.shown) for (let i = 0; i < s.stars; i++) setTimeout(() => Sound.star(i), 250 + i * 250);
    }
    const bb = $('cardBest'); bb.hidden = !s.best; bb.textContent = s.best || '';
    const dl = $('cardDaily'); dl.hidden = !s.daily; dl.textContent = s.daily || '';
    clearInterval(autoT);
    if (s.best && !s.shown) setTimeout(() => Sound.best(), 1100);
    s.shown = true;
    const box = $('cardBtns'); box.innerHTML = '';
    for (const [label, cls, fn] of s.btns) {
      if (cls === 'ad' && !Portal.hasAds && Portal.kind !== 'none') continue;
      const b = document.createElement('button'); b.className = `btn ${cls}`; b.textContent = label;
      if (label === 'Upgrades') badge(b);
      b.addEventListener('click', () => { clearInterval(autoT); Sound.ensure(); fn(b); }); box.appendChild(b);
    }
    // The next day starts by itself after a short count, so the results card is not a place to stop. Any click stops the count.
    const next = box.lastElementChild;
    if (s.auto && !s.stopped && next) {
      let left = 7; const base = next.textContent;
      const tick = () => { next.textContent = `${base} (${left})`; next.style.setProperty('--fill', `${(7 - left) / 7 * 100}%`); };
      next.classList.add('auto'); tick();
      autoT = setInterval(() => {
        if (document.hidden || $('card').hidden) return;
        if (--left <= 0) { clearInterval(autoT); next.click(); } else tick();
      }, 1000);
      $('card').addEventListener('pointerdown', stopAuto, { once: true });
    }
  }
  let autoT = 0;
  function stopAuto(e) {
    if (e && e.target.closest && e.target.closest('#cardBtns .auto')) return;
    clearInterval(autoT); if (lastCard) lastCard.stopped = true;
    const n = document.querySelector('#cardBtns .auto'); if (n) { n.textContent = n.textContent.replace(/ \(\d+\)$/, ''); n.classList.remove('auto'); }
  }

  let shopBack = null;
  function openShop(back) {
    shopBack = back; showOnly('shop'); paintShop();
  }
  function paintShop() {
    $('shopCoins').textContent = store.coins;
    $('ups').innerHTML = Object.entries(UPS).map(([k, u]) => {
      const lv = store.up[k], max = u.cost.length, cost = u.cost[lv];
      return `<div class="up" data-row="${k}"><span class="ic">${u.icon}</span><div><h3>${u.name} <span class="lv">${'●'.repeat(Math.max(0, lv - 1))}${lv ? '<i>●</i>' : ''}${'○'.repeat(max - lv)}</span></h3><p>${u.desc}</p></div>
        ${lv >= max ? '<b class="lv">MAX</b>' : `<button class="btn" data-k="${k}" ${store.coins < cost ? 'disabled' : ''}>🪙 ${cost}</button>`}</div>`;
    }).join('');
    $('ups').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k, cost = UPS[k].cost[store.up[k]];
      if (store.coins < cost) return;
      store.coins -= cost; store.up[k]++; save(); Sound.ensure(); Sound.coin(); Sound.best(); paintShop(); paintMenu();
      const row = $('ups').querySelector(`[data-row="${k}"]`); if (row) kick(row, 'bought');
    }));
  }
  $('shopBack').addEventListener('click', () => { if (shopBack) shopBack(); else toMenu(); });
  $('shopBtn').addEventListener('click', () => { Sound.ensure(); openShop(toMenu); });

  function toMenu() { showOnly('menu'); paintMenu(); }
  if (season) {
    document.querySelector('#menu .eyebrow').textContent = `${season.icon} ${season.name} edition · a typing game`;
    const li = document.createElement('li');
    li.innerHTML = `<span class="d">Now</span><span class="mini big">${season.icon}🎁</span><div><b>${season.name} treats!</b> Orders with a ${season.icon} badge pay <b>+50% coins</b>.</div>`;
    $('hp2').querySelector('.chal').prepend(li);
  }
  function paintMenu() {
    badge($('shopBtn'));
    $('dailyBox').innerHTML = (gift ? `<b>🎁 Welcome back! Daily gift: +${gift} 🪙</b>` : '') + `<span>${daily.line()}</span>`;
    if (gift) { gift = 0; Sound.ensure(); setTimeout(() => Sound.coin(), 300); }
    $('stats').textContent = store.bestDay ? `Best day: ${store.bestDay}  ·  Best WPM: ${store.bestWpm}  ·  🪙 ${store.coins}` : (store.coins ? `🪙 ${store.coins}` : '');
  }
  // How to play: shown once before the very first shift, and any time from the title or pause screen.
  let helpBack = null;
  function showHelp(back) { helpBack = back; showOnly('help'); $('helpGo').textContent = back === startRun ? "Got it: let's go!" : 'Got it!'; helpPage(1); }
  function helpPage(n) {
    $('hp1').hidden = n !== 1; $('hp2').hidden = n !== 2;
    $('helpNext').hidden = n !== 1; $('helpGo').hidden = n !== 2; $('helpBackBtn').hidden = n !== 2;
    $('hd1').classList.toggle('on', n === 1); $('hd2').classList.toggle('on', n === 2);
    $('help').scrollTop = 0;
    if (n === 1) demo.start(); else demo.stop();
  }
  $('helpNext').addEventListener('click', () => { Sound.ensure(); Sound.pop(); helpPage(2); });
  $('helpBackBtn').addEventListener('click', () => helpPage(1));

  // Animated demo on the help screen: a keyboard like the player's own types two orders, with one wrong key.
  const demo = (() => {
    const kbEl = $('dkb'), finger = $('dfinger'), cap = $('dcap'), bubs = { taco: $('dbT'), pizza: $('dbP') };
    const keys = {};
    let run = 0, built = '';
    function build() {
      const mode = touchUser ? 'phone' : 'desk';
      if (built === mode) return; built = mode;
      kbEl.className = `dkb ${mode}`;
      kbEl.querySelectorAll('.r').forEach((r) => r.remove());
      ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', ' '].forEach((row) => {
        const r = document.createElement('div'); r.className = 'r';
        for (const k of row) { const b = document.createElement('span'); b.className = k === ' ' ? 'k sp' : 'k'; b.textContent = k === ' ' ? (mode === 'phone' ? 'space' : '') : k; keys[k] = b; r.appendChild(b); }
        kbEl.insertBefore(r, finger);
      });
    }
    function paint(word, typed, target) {
      const b = bubs[word];
      b.classList.toggle('tgt', target);
      b.querySelector('.w').innerHTML = [...word].map((ch, i) => `<b class="${i < typed ? 'ok' : i === typed && (target || i === 0) ? 'next' : ''}">${ch}</b>`).join('');
    }
    function reset() {
      for (const w in bubs) { bubs[w].classList.remove('served', 'tgt'); paint(w, 0, false); }
      cap.textContent = touchUser ? 'Watch: tap the letters…' : 'Watch: type the letters…';
    }
    function press(k, bad) {
      const el = keys[k]; if (!el) return;
      el.classList.remove('down', 'bad'); void el.offsetWidth; el.classList.add(bad ? 'bad' : 'down');
      if (touchUser) {
        const r = el.getBoundingClientRect(), p = kbEl.getBoundingClientRect();
        finger.style.transform = `translate(${r.left - p.left + r.width / 2 - 12}px, ${r.top - p.top + r.height / 2 - 4}px)`;
        finger.classList.remove('tap'); void finger.offsetWidth; finger.classList.add('tap');
      }
    }
    // The script: [key, word, letters typed after the key, caption, wrong?]
    const STEPS = [
      ['t', 'taco', 1, 'T picks the 🌮 taco customer'], ['a', 'taco', 2, 'Keep typing the order…'], ['c', 'taco', 3], ['o', 'taco', 4, 'Served! The coins are yours 🪙'],
      ['p', 'pizza', 1, 'P picks the 🍕 pizza customer'], ['i', 'pizza', 2, 'Keep typing…'], ['x', 'pizza', 2, '❌ Wrong key: the combo breaks', true],
      ['z', 'pizza', 3, 'Just carry on with the next letter'], ['z', 'pizza', 4], ['a', 'pizza', 5, 'Served! 🎉'],
    ];
    async function loop(id) {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      while (id === run) {
        reset(); await wait(1100);
        for (const [k, word, n, text, bad] of STEPS) {
          if (id !== run) return;
          press(k, bad); if (!bad) Sound.key(); else Sound.miss();
          paint(word, n, n < word.length);
          if (text) cap.textContent = text;
          if (n === word.length) { bubs[word].classList.add('served'); Sound.serve(); }
          await wait(n === word.length ? 1400 : bad ? 1300 : text ? 800 : 480);
        }
        await wait(600);
      }
    }
    return {
      start() { build(); run++; loop(run); },
      stop() { run++; },
    };
  })();
  function closeHelp() {
    demo.stop();
    store.seenHelp = true; save();
    const back = helpBack; helpBack = null; back();
  }
  function openTruck() { Sound.ensure(); startRun(); }
  // During play the ❓ button pauses the game and opens How to play; closing it carries on.
  $('helpHud').addEventListener('click', () => { if (!playing) return; Sound.ensure(); pauseGame(); showHelp(resumeGame); });
  $('play').addEventListener('click', openTruck);
  $('helpBtn').addEventListener('click', () => { Sound.ensure(); showHelp(toMenu); });
  $('helpBtn2').addEventListener('click', () => showHelp(() => showOnly('paused')));
  $('helpGo').addEventListener('click', closeHelp);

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
    $('hCombo').hidden = D.combo < 2; $('hCombo').textContent = `${D.combo >= 5 ? '🔥 ' : ''}Combo ×${D.combo}`; $('hCombo').classList.toggle('hot', D.combo >= 5);
    $('brewN').textContent = `×${D.brewLeft}`; $('brew').disabled = D.brewLeft <= 0;
  }

  // Little helpers for the screens: replay a CSS animation, a count of affordable upgrades, numbers that count up.
  function kick(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function badge(b) {
    const n = Object.entries(UPS).filter(([k, u]) => store.up[k] < u.cost.length && store.coins >= u.cost[store.up[k]]).length;
    b.dataset.badge = n || ''; b.classList.toggle('badged', n > 0);
  }
  function countUp(box) {
    box.querySelectorAll('b').forEach((el, i) => {
      const m = el.textContent.match(/^(\D*)(\d+)(.*)$/); if (!m) return;
      const end = +m[2], t0 = performance.now() + i * 120;
      const step = (now) => {
        const k = Math.min(1, Math.max(0, (now - t0) / 700)), e = 1 - Math.pow(1 - k, 3);
        el.textContent = m[1] + Math.round(end * e) + m[3];
        if (k < 1) requestAnimationFrame(step);
      };
      el.textContent = m[1] + 0 + m[3]; requestAnimationFrame(step);
    });
  }
  function bumpCoins() {
    const el = $('hCoins'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
  function burst(x, y, n, kind, colors) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (kind === 'conf' ? 160 : 90) + Math.random() * 220;
      parts.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'conf' ? 260 : 120), t: 0,
        life: 0.5 + Math.random() * (kind === 'conf' ? 0.9 : 0.4), c: colors[i % colors.length], r: 3 + Math.random() * 4, rot: Math.random() * 6 });
    }
  }

  let tipT = 0;
  function tip(text) {
    const t = $('tip'); t.textContent = text; t.hidden = false; kick(t, 'show');
    clearTimeout(tipT); tipT = setTimeout(() => { t.hidden = true; }, 4200);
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
    if (!$('help').hidden) {
      if (e.key === 'Enter' && !$('hp1').hidden) { e.preventDefault(); helpPage(2); }
      else if (e.key === 'Enter') { e.preventDefault(); closeHelp(); }
      return;
    }
    // No Escape key: portals use it to leave fullscreen. Pausing is the ⏸ button (and leaving the tab).
    if (!playing) {
      if (e.key === 'Enter' && !$('menu').hidden) { e.preventDefault(); openTruck(); }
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

  // Cartoon style: every shape gets the same dark outline.
  const OUT = '#2b2140';
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function paint(fill, lw = 3) {
    ctx.fillStyle = fill; ctx.fill();
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  function limb(x1, y1, x2, y2, c, w) {
    ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = OUT; ctx.lineWidth = w + 6; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke();
  }
  // Several overlapping circles with one outline around the whole group (clouds of hair, tree tops).
  function blob(list, fill, lw = 3) {
    ctx.strokeStyle = OUT; ctx.lineWidth = lw * 2;
    for (const [x, y, r] of list) { circle(x, y, r); ctx.stroke(); }
    ctx.fillStyle = fill;
    for (const [x, y, r] of list) { circle(x, y, r); ctx.fill(); }
  }
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  function glow(x, y, r, c, a) {
    const v = rgb(c).join(','), g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${v},${a})`); g.addColorStop(1, `rgba(${v},0)`);
    ctx.fillStyle = g; circle(x, y, r); ctx.fill();
  }
  const mixCache = new Map();
  function mix(a, b, t) {
    if (t <= 0) return a;
    const k = a + b + t; let v = mixCache.get(k);
    if (!v) { const A = rgb(a), B = rgb(b); v = '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join(''); mixCache.set(k, v); }
    return v;
  }

  // Each day has its own time of day; the street gets darker and the lights come on.
  const SKIES = [
    { name: 'Morning', top: '#8fd3ff', bot: '#fff0c9', sun: '#fff4b0', sx: 130, sy: 190, far: '#c3d3f0', dim: 0, light: 0 },
    { name: 'Noon', top: '#47a7f5', bot: '#c9efff', sun: '#fff6b8', sx: 560, sy: 40, far: '#a9c8f0', dim: 0, light: 0 },
    { name: 'Afternoon', top: '#5aa0ee', bot: '#ffe0ad', sun: '#ffe9a0', sx: 780, sy: 120, far: '#b7bfe6', dim: 0.06, light: 0 },
    { name: 'Sunset', top: '#4e3f9e', bot: '#ff9e6e', sun: '#ffcf70', sx: 820, sy: 330, far: '#8a6ab0', dim: 0.26, light: 0.65 },
    { name: 'Night', top: '#0e1433', bot: '#3a2d6a', sun: '#f4f1ff', sx: 700, sy: 60, far: '#2f2c63', dim: 0.5, light: 1, moon: true },
  ];
  const sky = () => SKIES[R ? (R.day - 1) % SKIES.length : 3];
  const dim = (c, k = 1) => mix(c, '#241d4a', Math.round(sky().dim * k * 100) / 100);

  // The street is seeded so it looks the same every time.
  const street = (() => {
    let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const BC = ['#f6a99a', '#f7cf86', '#9fd8c6', '#b6aef0', '#f2b8d6', '#9cc9f2', '#f4e1b0'];
    const far = [], near = [], trees = [];
    for (let x = -1800; x < 2800;) { const w = 60 + r() * 80; far.push({ x, w, h: 190 + r() * 150, ant: r() > 0.7 }); x += w + r() * 8; }
    for (let x = -1800; x < 2800;) {
      const w = 120 + r() * 90, h = 130 + r() * 130;
      near.push({ x, w, h, c: BC[Math.floor(r() * BC.length)], roof: Math.floor(r() * 3), aw: BC[Math.floor(r() * BC.length)], lit: Array.from({ length: 60 }, () => r() > 0.45) });
      x += w + 16 + r() * 26;
    }
    for (let x = -1700; x < 2800; x += 280 + r() * 160) if (x < -40 || x > 470) trees.push({ x, k: 0.85 + r() * 0.3 });
    const stars = Array.from({ length: 80 }, () => ({ x: -1800 + r() * 4600, y: -700 + r() * 1000, r: 0.8 + r() * 1.6, p: r() * 6 }));
    return { far, near, trees, stars };
  })();
  const LAMPS = [-640, 420, 1040, 1660];

  function drawSky() {
    const P = sky();
    const g = ctx.createLinearGradient(0, -400, 0, 420); g.addColorStop(0, P.top); g.addColorStop(1, P.bot);
    ctx.fillStyle = g; ctx.fillRect(-2000, -1400, 5000, 1840);
    if (P.moon) {
      ctx.fillStyle = '#fff';
      for (const st of street.stars) { ctx.globalAlpha = 0.45 + 0.45 * Math.sin(clock * 2 + st.p); circle(st.x, st.y, st.r); ctx.fill(); }
      ctx.globalAlpha = 1;
      glow(P.sx, P.sy, 90, '#f4f1ff', 0.25);
      ctx.fillStyle = P.sun; circle(P.sx, P.sy, 34); ctx.fill();
      ctx.fillStyle = P.top; circle(P.sx + 15, P.sy - 9, 29); ctx.fill();
    } else {
      glow(P.sx, P.sy, 160, '#fff5be', 0.7);
      ctx.fillStyle = P.sun; circle(P.sx, P.sy, 46); ctx.fill();
    }
    const cc = P.moon ? 'rgba(150,140,220,.22)' : P.light ? 'rgba(255,200,190,.85)' : 'rgba(255,255,255,.95)';
    ctx.fillStyle = cc;
    for (const [cx, cy, k] of [[160, 60, 1], [560, 30, .75], [-320, 100, 1.1], [1150, 70, .9], [880, 140, .6], [-900, 50, .8]]) {
      const x = ((cx + clock * 7 * k + 1700) % 3400) - 1700;
      ctx.beginPath(); ctx.ellipse(x, cy, 72 * k, 22 * k, 0, 0, 7); ctx.fill();
      circle(x - 22 * k, cy - 14 * k, 26 * k); ctx.fill(); circle(x + 18 * k, cy - 20 * k, 31 * k); ctx.fill();
    }
  }

  function drawCity() {
    const P = sky();
    ctx.fillStyle = P.far;
    for (const b of street.far) { ctx.fillRect(b.x, 420 - b.h, b.w, b.h); if (b.ant) ctx.fillRect(b.x + b.w / 2 - 2, 450 - b.h - 60, 4, 30); }
    for (const b of street.near) {
      if (b.x > VR + 40 || b.x + b.w < VL - 40) continue;
      const top = 420 - b.h, wall = dim(b.c);
      if (b.roof === 1) { // water tank
        for (const lx of [b.x + b.w - 52, b.x + b.w - 22]) { rr(lx, top - 22, 5, 22, 2); paint(dim('#6b5a7a'), 2); }
        rr(b.x + b.w - 58, top - 56, 44, 38, [10, 10, 4, 4]); paint(dim('#c98b5b'));
      } else if (b.roof === 2) { rr(b.x + 16, top - 26, 38, 26, 4); paint(dim(mix(b.c, '#ffffff', 0.3))); }
      rr(b.x, top, b.w, b.h + 4, [8, 8, 0, 0]); paint(wall);
      rr(b.x - 5, top - 6, b.w + 10, 12, 4); paint(dim('#fff7ea'));
      // windows
      const cols = Math.max(1, Math.floor((b.w - 24) / 32)), x0 = b.x + (b.w - cols * 32 + 12) / 2;
      let n = 0;
      for (let y = top + 22; y < 322; y += 40) {
        for (let i = 0; i < cols; i++, n++) {
          const on = P.light && b.lit[n % 60];
          rr(x0 + i * 32, y, 20, 26, 4); paint(on ? mix('#ffd76a', '#ffb347', (n % 3) / 4) : dim('#e9f4ff'), 2);
          if (!on) { ctx.fillStyle = dim('#ffffff'); ctx.fillRect(x0 + i * 32 + 4, y + 4, 4, 12); }
        }
      }
      // shop front: window and striped awning
      rr(b.x + 12, 362, b.w - 24, 58, 4); paint(P.light ? '#ffcf7a' : dim('#cfe8ff'), 2.5);
      const n2 = Math.max(3, Math.round((b.w - 12) / 22)), sw = (b.w - 12) / n2;
      for (let i = 0; i < n2; i++) {
        ctx.beginPath(); ctx.moveTo(b.x + 6 + i * sw, 336); ctx.lineTo(b.x + 6 + (i + 1) * sw, 336); ctx.lineTo(b.x + 6 + (i + 1) * sw, 352);
        ctx.arc(b.x + 6 + (i + 0.5) * sw, 352, sw / 2, 0, Math.PI); ctx.closePath(); paint(i % 2 ? dim('#ffffff') : dim(b.aw), 2);
      }
    }
  }

  function drawStreet() {
    ctx.fillStyle = dim('#efe6da'); ctx.fillRect(-2000, 420, 5000, 180);
    ctx.fillStyle = dim('#d9cbb8'); ctx.fillRect(-2000, 420, 5000, 8);
    ctx.strokeStyle = dim('#ddd0bf'); ctx.lineWidth = 2; ctx.beginPath();
    for (let x = -2000; x < 3000; x += 64) { ctx.moveTo(x, 428); ctx.lineTo(x - 30, 596); }
    for (const y of [480, 538]) { ctx.moveTo(-2000, y); ctx.lineTo(3000, y); }
    ctx.stroke();
    ctx.fillStyle = OUT; ctx.fillRect(-2000, 594, 5000, 3);
    ctx.fillStyle = dim('#c9bdb0'); ctx.fillRect(-2000, 597, 5000, 11);
    ctx.fillStyle = dim('#4b4660'); ctx.fillRect(-2000, 608, 5000, 600);
    ctx.fillStyle = dim('#ffd65a'); for (let x = -2000; x < 3000; x += 110) { rr(x, 652, 60, 8, 4); ctx.fill(); }
  }

  function drawTree(t) {
    const x = t.x, k = t.k;
    rr(x - 8, 330, 16, 104, 5); paint(dim('#8a5a3c'));
    blob([[x - 30 * k, 322, 34 * k], [x + 28 * k, 318, 36 * k], [x, 286, 44 * k], [x - 4 * k, 336, 30 * k]], dim('#58b874'));
    ctx.fillStyle = dim('#7fd394'); circle(x - 12 * k, 276, 14 * k); ctx.fill();
    rr(x - 24, 424, 48, 24, 6); paint(dim('#c0735a'));
  }

  function drawLamp(x) {
    const P = sky();
    rr(x - 5, 140, 10, 300, 4); paint(dim('#3d3a5c'), 2.5);
    rr(x - 13, 428, 26, 14, 4); paint(dim('#3d3a5c'), 2.5);
    rr(x - 15, 114, 30, 30, 8); paint(P.light ? '#ffe28a' : dim('#e8eef7'), 2.5);
    rr(x - 19, 106, 38, 10, 5); paint(dim('#3d3a5c'), 2.5);
    if (P.light) glow(x, 130, 130, '#ffd678', 0.35 * P.light);
  }

  function drawLights() {
    const P = sky(), cols = season ? season.lights : ['#ff6b6b', '#ffd93d', '#6bcbff', '#7ee081', '#ff9ff3'];
    for (const [a, b] of [[420, 1040], [1040, 1660], [-640, -60]]) {
      if (b < VL || a > VR) continue;
      ctx.strokeStyle = dim('#3d3a5c'); ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 24; i++) { const t = i / 24, x = a + (b - a) * t, y = 116 + Math.sin(t * Math.PI) * 34; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
      for (let i = 1; i < 24; i++) {
        const t = i / 24, x = a + (b - a) * t, y = 122 + Math.sin(t * Math.PI) * 34, c = cols[i % cols.length];
        if (P.light) glow(x, y, 18, c, 0.45 * P.light);
        circle(x, y, 5); paint(P.light ? c : dim(mix(c, '#ffffff', 0.45)), 2);
      }
    }
  }

  function drawBench() {
    const x = 560, y = 456, lv = store.up.bench;
    for (const lx of [x + 14, x + 126]) { rr(lx - 4, y, 8, 26, 3); paint(dim('#3d3a5c'), 2); }
    rr(x, y - 36, 140, 12, 5); paint(dim('#c98b5b'), 2.5);
    rr(x, y - 20, 140, 12, 5); paint(dim('#c98b5b'), 2.5);
    rr(x - 6, y - 4, 152, 12, 5); paint(dim('#b5774a'), 2.5);
    if (lv >= 3) { rr(x + 10, y - 12, 120, 10, 5); paint(dim('#ff8fa3'), 2); }
  }

  function drawChef() {
    const y = 344 + Math.sin(clock * 3) * 3, x = 248, P = sky();
    // arms: one flips the spatula, the other hands food out when an order is served
    const serveArm = chefT > 0;
    limb(x + 26, y + 34, serveArm ? x + 78 : x + 34, serveArm ? y + 22 : y + 62, '#ffffff', 13);
    const a = Math.sin(clock * 6) * 0.5;
    limb(x - 26, y + 34, x - 46, y + 54 - a * 20, '#ffffff', 13);
    ctx.save(); ctx.translate(x - 46, y + 54 - a * 20); ctx.rotate(-0.6 + a);
    rr(-3, -28, 6, 24, 3); paint('#6b4f3a', 2); rr(-10, -44, 20, 18, 4); paint('#cfd8e3', 2); ctx.restore();
    if (serveArm) { ctx.font = '30px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🍽️', x + 86, y + 16); }
    rr(x - 32, y + 18, 64, 80, 22); paint('#ffffff');
    rr(x - 18, y + 36, 36, 62, 8); paint('#ff8fa3', 2.5);
    circle(x, y, 26); paint('#f0b98a');
    blob([[x - 15, y - 34, 14], [x, y - 42, 17], [x + 15, y - 34, 14]], '#ffffff', 2.5);
    rr(x - 19, y - 32, 38, 13, 4); paint('#ffffff', 2.5);
    ctx.fillStyle = OUT; circle(x - 9, y - 2, 3.3); ctx.fill(); circle(x + 9, y - 2, 3.3); ctx.fill();
    ctx.fillStyle = '#5b3a1a'; ctx.beginPath(); ctx.ellipse(x - 7, y + 9, 9, 4.5, 0.25, 0, 7); ctx.ellipse(x + 7, y + 9, 9, 4.5, -0.25, 0, 7); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y + 12, 7, 0.3, Math.PI - 0.3); ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,120,.35)'; circle(x - 16, y + 6, 5); ctx.fill(); circle(x + 16, y + 6, 5); ctx.fill();
    if (P.light) glow(x, y - 70, 120, '#ffd678', 0.18);
  }

  function drawTruck() {
    const P = sky(), body = ctx.createLinearGradient(0, 190, 0, 532);
    body.addColorStop(0, dim('#ff6b6b', 0.4)); body.addColorStop(1, dim('#e0435a', 0.4));
    ctx.fillStyle = 'rgba(30,20,60,.22)'; ctx.beginPath(); ctx.ellipse(206, 568, 205, 14, 0, 0, 7); ctx.fill();
    // cab
    ctx.beginPath(); ctx.moveTo(112, 296); ctx.lineTo(66, 296); ctx.quadraticCurveTo(26, 300, 22, 350); ctx.lineTo(20, 516);
    ctx.quadraticCurveTo(20, 534, 40, 534); ctx.lineTo(112, 534); ctx.closePath(); paint(body);
    ctx.beginPath(); ctx.moveTo(104, 312); ctx.lineTo(70, 312); ctx.quadraticCurveTo(42, 314, 38, 350); ctx.lineTo(36, 384); ctx.lineTo(104, 384); ctx.closePath();
    paint(P.light ? '#5d6fb0' : '#bfe6ff');
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(60, 372); ctx.lineTo(86, 324); ctx.stroke();
    // box
    rr(100, 190, 292, 344, [28, 28, 10, 10]); paint(body);
    rr(100, 190, 292, 54, [28, 28, 0, 0]); paint(dim('#fff1d6', 0.4));
    rr(20, 470, 372, 16, 0); paint(dim('#2ec4b6', 0.4));
    rr(20, 486, 372, 48, [0, 0, 12, 12]); paint(dim('#3b3f63', 0.4));
    // serving hatch
    const inside = ctx.createLinearGradient(0, 262, 0, 410); inside.addColorStop(0, P.light ? '#8a5a3a' : '#6b4632'); inside.addColorStop(1, '#3a2418');
    rr(128, 262, 238, 148, 12); paint(inside);
    ctx.save(); rr(128, 262, 238, 148, 12); ctx.clip();
    if (P.light) glow(248, 290, 140, '#ffd678', 0.35);
    ctx.fillStyle = '#2a1a12'; ctx.fillRect(136, 300, 222, 6);
    for (const [jx, c] of [[148, '#ff6b6b'], [166, '#7ee081'], [184, '#ffd93d']]) { rr(jx - 7, 282, 14, 18, 3); paint(c, 2); }
    if (store.up.brew) { rr(316, 272, 34, 40, 6); paint('#c0c7d1', 2.5); rr(326, 296, 14, 10, 2); paint('#6b4f3a', 2); }
    ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(248, 262); ctx.lineTo(248, 276); ctx.stroke();
    drawChef();
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(128, 262, 238, 12);
    ctx.restore();
    rr(128, 262, 238, 148, 12); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke();
    // awning
    for (let i = 0; i < 8; i++) {
      const ax = 124 + i * 31.5;
      ctx.beginPath(); ctx.moveTo(ax, 236); ctx.lineTo(ax + 31.5, 236); ctx.lineTo(ax + 31.5, 258);
      ctx.arc(ax + 15.75, 258, 15.75, 0, Math.PI); ctx.closePath(); paint(i % 2 ? dim('#ffffff', 0.4) : dim('#ffd23f', 0.4), 2.5);
    }
    // counter and what is on it
    rr(116, 402, 262, 18, 6); paint(dim('#d7dee8', 0.4));
    rr(136, 376, 12, 26, [5, 5, 2, 2]); paint('#ef4444', 2); rr(152, 380, 12, 22, [5, 5, 2, 2]); paint('#facc15', 2);
    if (store.up.tips) {
      rr(332, 366, 30, 36, 6); paint('rgba(200,235,255,.55)', 2.5);
      ctx.fillStyle = '#ffd23f';
      for (let i = 0; i < Math.min(8, store.up.tips * 2); i++) { circle(340 + (i % 3) * 7, 396 - Math.floor(i / 3) * 6, 4); ctx.fill(); }
    }
    // painted logo on the side
    circle(246, 452, 16); paint(dim('#ffd23f', 0.4), 2.5);
    ctx.font = '18px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🌮', 246, 453);
    // vent with steam
    rr(342, 176, 30, 16, 4); paint(dim('#c9d1dc', 0.4), 2.5);
    for (let i = 0; i < 4; i++) {
      const t = (clock * 0.45 + i / 4) % 1;
      ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - t)})`; circle(357 + Math.sin(t * 6 + i) * 8, 170 - t * 90, 7 + t * 16); ctx.fill();
    }
    // roof sign with chasing bulbs
    rr(170, 172, 8, 20, 2); paint(dim('#3d3a5c'), 2); rr(316, 172, 8, 20, 2); paint(dim('#3d3a5c'), 2);
    rr(118, 110, 258, 64, 18); paint('#2b2140');
    const on = Math.floor(clock * 4) % 2;
    for (let i = 0; i < 10; i++) for (const by of [110, 174]) {
      const bx = 136 + i * 24.5, lit = (i + (by > 140 ? 1 : 0)) % 2 === on;
      if (lit && P.light) glow(bx, by, 14, '#fff3b0', 0.6);
      circle(bx, by, 4.5); ctx.fillStyle = lit ? '#fff3b0' : '#d9a441'; ctx.fill();
    }
    ctx.font = '900 33px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 7; ctx.strokeStyle = '#e0435a'; ctx.strokeText('TYPE TRUCK', 247, 144);
    ctx.fillStyle = '#ffd23f'; ctx.fillText('TYPE TRUCK', 247, 144);
    // wheels, lights, bumper
    for (const wx of [76, 318]) {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(wx, 534, 44, Math.PI, 0); ctx.fill();
      circle(wx, 540, 34); paint('#2f2f42');
      circle(wx, 540, 15); paint('#d7dee8', 2.5);
      ctx.fillStyle = OUT; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5; circle(wx + Math.cos(a) * 8, 540 + Math.sin(a) * 8, 2); ctx.fill(); }
    }
    rr(16, 440, 14, 20, 5); paint('#fff6c2', 2.5);
    if (P.light) glow(10, 450, 70, '#fff6c2', 0.5);
    rr(10, 516, 34, 12, 5); paint(dim('#d7dee8', 0.4), 2.5);
  }

  function drawCustomer(c) {
    const walking = c.state !== 'wait' && c.state !== 'fed';
    const frac = c.state === 'wait' ? Math.max(0, c.patience / c.max) : 1;
    const mood = c.state === 'angry' ? 0 : (c.state === 'fed' || c.state === 'leave') ? 3 : c.state === 'amb' ? 2 : frac > 0.5 ? 2 : frac > 0.25 ? 1 : 0;
    const hop = c.state === 'fed' ? Math.sin(Math.min(1, c.fed / 0.4) * Math.PI) * 26 : 0;
    const bob = walking ? Math.abs(Math.sin(c.phase)) * 5 : Math.sin(c.phase * 0.25) * 1.5;
    const jit = c.state === 'wait' && frac < 0.2 ? Math.sin(clock * 40) * 2 : 0;
    const x = c.x + jit, feet = GROUND - hop, k = c.h, wd = c.wd, D5 = 0.5;
    const flip = c.state === 'leave' || c.state === 'angry' || (c.state === 'amb' && c.dir > 0);
    ctx.fillStyle = 'rgba(30,20,60,.2)'; ctx.beginPath(); ctx.ellipse(c.x, GROUND + 4, 30 - hop * 0.3, 7, 0, 0, 7); ctx.fill();
    ctx.save();
    if (flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
    const sw = walking ? Math.sin(c.phase) : 0, hip = feet - 44 * k - bob, top = hip - 60 * k, sh = top + 14;
    const shirt = dim(c.shirt, D5), skin = dim(c.skin, D5), hair = dim(c.hair, D5);
    // legs and shoes
    limb(x - 10, hip, x - 10 + sw * 12, feet - 8, dim(c.pants, D5), 13);
    limb(x + 10, hip, x + 10 - sw * 12, feet - 8, dim(c.pants, D5), 13);
    rr(x - 24 + sw * 12, feet - 11, 22, 11, [6, 6, 3, 3]); paint(dim(c.shoe, D5), 2.5);
    rr(x - 2 - sw * 12, feet - 11, 22, 11, [6, 6, 3, 3]); paint(dim(c.shoe, D5), 2.5);
    // back arm, body, front arm
    const angry = mood === 0, fed = c.state === 'fed' || c.state === 'leave';
    const shake = angry ? Math.sin(clock * 30) * 3 : 0;
    const back = walking && !fed ? [x + 22 * wd - sw * 14, sh + 40] : angry ? [x + 30 * wd, sh - 4 + shake] : [x + 26 * wd, sh + 42];
    limb(x + 20 * wd, sh, back[0], back[1], shirt, 12);
    circle(back[0], back[1], 7); paint(skin, 2.5);
    rr(x - 28 * wd, top, 56 * wd, 60 * k + 10, 22); paint(shirt);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(x - 20 * wd, top + 6, 12, 40 * k, 6); ctx.fill();
    const hand = fed ? [x - 34 * wd, sh - 18] : walking ? [x - 22 * wd + sw * 14, sh + 40] : angry ? [x - 34 * wd, sh - 4 - shake] : mood === 1 ? [x - 18 * wd, sh + 30] : [x - 26 * wd, sh + 42];
    limb(x - 20 * wd, sh, hand[0], hand[1], shirt, 12);
    circle(hand[0], hand[1], 7); paint(skin, 2.5);
    // head and hair
    const hy = top - 22, hx = x - 2;
    if (c.style === 'long' && c.hat !== 'cap') { rr(hx - 25, hy - 16, 52, 58, 18); paint(hair); }
    if (c.style === 'afro') blob([[hx, hy - 8, 34], [hx - 22, hy + 6, 18], [hx + 22, hy + 6, 18]], hair);
    if (c.style === 'pony') { ctx.beginPath(); ctx.ellipse(hx + 30, hy - 2, 10, 20, -0.4, 0, 7); paint(hair); }
    circle(hx, hy, 26); paint(skin);
    if (c.phones) { ctx.beginPath(); ctx.arc(hx, hy - 2, 30, Math.PI * 1.08, -0.08); ctx.lineWidth = 9; ctx.strokeStyle = OUT; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = '#ef4444'; ctx.stroke(); }
    if (c.hat === 'cap') {
      ctx.beginPath(); ctx.arc(hx, hy - 6, 27, Math.PI, 0); ctx.closePath(); paint(dim(c.shirt === '#ef4444' ? '#3b82f6' : '#ef4444', D5));
      rr(hx - 42, hy - 10, 28, 8, 4); paint(dim(c.shirt === '#ef4444' ? '#3b82f6' : '#ef4444', D5), 2.5);
    } else if (c.hat === 'beanie') {
      ctx.beginPath(); ctx.arc(hx, hy - 6, 27, Math.PI, 0); ctx.closePath(); paint(dim('#e11d48', D5));
      rr(hx - 28, hy - 12, 56, 10, 5); paint(dim('#fda4af', D5), 2.5); circle(hx, hy - 36, 8); paint(dim('#fda4af', D5), 2.5);
    } else if (c.style !== 'bald' && c.style !== 'afro') {
      ctx.beginPath(); ctx.arc(hx, hy - 4, 27, Math.PI * 1.02, -0.02); ctx.quadraticCurveTo(hx + 6, hy - 18, hx - 8, hy - 12); ctx.closePath(); paint(hair);
      if (c.style === 'bun') { circle(hx + 6, hy - 34, 11); paint(hair); }
      if (c.style === 'spiky') { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = Math.PI * (1.1 + i * 0.2); ctx.moveTo(hx + Math.cos(a) * 22, hy - 4 + Math.sin(a) * 22); ctx.lineTo(hx + Math.cos(a + 0.1) * 36, hy - 4 + Math.sin(a + 0.1) * 36); ctx.lineTo(hx + Math.cos(a + 0.2) * 22, hy - 4 + Math.sin(a + 0.2) * 22); } paint(hair, 2.5); }
    }
    if (c.hat === 'santa') {
      ctx.beginPath(); ctx.moveTo(hx - 27, hy - 8); ctx.quadraticCurveTo(hx - 4, hy - 52, hx + 30, hy - 40); ctx.lineTo(hx + 27, hy - 8); ctx.closePath(); paint(dim('#e11d48', D5));
      rr(hx - 30, hy - 14, 60, 12, 6); paint('#ffffff', 2.5); circle(hx + 31, hy - 40, 8); paint('#ffffff', 2.5);
    } else if (c.hat === 'witch') {
      ctx.beginPath(); ctx.moveTo(hx - 22, hy - 14); ctx.lineTo(hx + 14, hy - 68); ctx.lineTo(hx + 22, hy - 14); ctx.closePath(); paint(dim('#3b2a5c', D5));
      ctx.beginPath(); ctx.ellipse(hx, hy - 12, 42, 8, 0, 0, 7); paint(dim('#3b2a5c', D5)); rr(hx - 19, hy - 24, 38, 7, 2); paint('#a855f7', 2);
    } else if (c.hat === 'bunny') {
      for (const [dx, r] of [[-11, -0.2], [11, 0.25]]) { ctx.beginPath(); ctx.ellipse(hx + dx, hy - 46, 8, 22, r, 0, 7); paint('#ffffff', 2.5); ctx.beginPath(); ctx.ellipse(hx + dx, hy - 45, 3.5, 14, r, 0, 7); ctx.fillStyle = '#f9a8d4'; ctx.fill(); }
      ctx.beginPath(); ctx.arc(hx, hy - 4, 28, Math.PI * 1.15, -0.15); ctx.lineWidth = 7; ctx.strokeStyle = OUT; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = '#f9a8d4'; ctx.stroke();
    } else if (c.hat === 'hearts') {
      ctx.beginPath(); ctx.arc(hx, hy - 4, 28, Math.PI * 1.15, -0.15); ctx.lineWidth = 7; ctx.strokeStyle = OUT; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = '#ff3d6e'; ctx.stroke();
      ctx.font = '18px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const dx of [-14, 14]) { ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx + dx * 0.8, hy - 26); ctx.lineTo(hx + dx, hy - 40 + Math.sin(clock * 6 + dx) * 2); ctx.stroke(); ctx.fillText('❤️', hx + dx, hy - 46 + Math.sin(clock * 6 + dx) * 2); }
    }
    if (c.style === 'bald' && !c.hat) { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(hx + 6, hy - 14, 8, 4, -0.4, 0, 7); ctx.fill(); }
    // face: looking towards the truck
    const ex = hx - 7, blink = ((clock + c.blink) % 4) < 0.12;
    for (const dx of [-8, 8]) {
      if (blink) { ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ex + dx - 5, hy + 1); ctx.lineTo(ex + dx + 5, hy + 1); ctx.stroke(); }
      else { ctx.beginPath(); ctx.ellipse(ex + dx, hy, 5.5, 6.5, 0, 0, 7); paint('#ffffff', 2); ctx.fillStyle = OUT; circle(ex + dx - 1.8, hy + 1, 3); ctx.fill(); }
    }
    if (c.hat === 'shades') { rr(ex - 17, hy - 6, 17, 12, 4); paint('#1f2937', 2); rr(ex + 1, hy - 6, 17, 12, 4); paint('#1f2937', 2); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(ex - 13, hy - 3, 4, 3); ctx.fillRect(ex + 5, hy - 3, 4, 3); }
    else if (c.glasses) { ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; rr(ex - 16, hy - 8, 15, 15, 5); ctx.stroke(); rr(ex + 1, hy - 8, 15, 15, 5); ctx.stroke(); ctx.beginPath(); ctx.moveTo(ex - 1, hy - 2); ctx.lineTo(ex + 1, hy - 2); ctx.stroke(); }
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath();
    if (angry) { ctx.moveTo(ex - 14, hy - 12); ctx.lineTo(ex - 4, hy - 8); ctx.moveTo(ex + 14, hy - 12); ctx.lineTo(ex + 4, hy - 8); }
    ctx.stroke();
    if (mood === 3) { ctx.beginPath(); ctx.arc(ex, hy + 10, 8, 0, Math.PI); ctx.closePath(); paint('#9b2c3a', 2.5); }
    else {
      ctx.beginPath();
      if (mood === 2) ctx.arc(ex, hy + 10, 7, 0.25, Math.PI - 0.25);
      else if (mood === 1) { ctx.moveTo(ex - 6, hy + 15); ctx.lineTo(ex + 6, hy + 13); }
      else ctx.arc(ex, hy + 21, 7, Math.PI + 0.35, -0.35);
      ctx.stroke();
    }
    ctx.fillStyle = angry ? 'rgba(239,68,68,.5)' : 'rgba(255,120,140,.35)'; circle(ex - 15, hy + 9, 5); ctx.fill(); circle(ex + 14, hy + 9, 5); ctx.fill();
    ctx.restore();
    // things that are not mirrored: food in hand and mood icons
    if (fed) { const fx0 = flip ? 2 * x - hand[0] : hand[0]; ctx.font = '32px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(c.emoji, fx0, hand[1] - 16); }
    if (c.state === 'wait' && mood < 2) { ctx.font = `${22 + Math.sin(clock * 8) * 2}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(mood === 0 ? '💢' : '💧', x + 24, hy - 32); }
  }

  const MONO = '800 25px ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace';
  function drawBubble(c, hint) {
    if (c.state !== 'wait') return;
    const isT = D.target === c, frac = Math.max(0, c.patience / c.max), low = frac < 0.25;
    ctx.font = MONO;
    const cw = ctx.measureText('m').width, tw = cw * c.word.length, w = Math.max(112, tw + 36), h = 88;
    const sx = c.shake > 0 ? Math.sin(c.shake * 60) * 6 : 0, by = BUBBLE_Y[c.slot];
    // The upper row keeps clear of the pause/sound buttons in the top-right corner.
    const half = (w / 2) * bs + 8, right = VR - (by < 200 ? 160 / s : 0) - half;
    const cx = Math.max(VL + half, Math.min(right, c.x));
    const k = Math.min(1, (c.bubT || 0) / 0.28), pin = k < 1 ? 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2) : 1;
    ctx.save(); ctx.translate(cx, by + 44); ctx.scale(bs * pin, bs * pin); ctx.translate(-cx, -(by + 44));
    const x = cx - w / 2 + sx, y = by - h / 2, tx = Math.max(x + 22, Math.min(x + w - 22, c.x));
    const shape = () => { ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.moveTo(tx - 12, y + h - 4); ctx.lineTo(tx - 2, y + h + 20); ctx.lineTo(tx + 12, y + h - 4); ctx.closePath(); };
    ctx.shadowColor = 'rgba(20,10,50,.28)'; ctx.shadowOffsetY = 6; ctx.lineJoin = 'round';
    shape(); ctx.lineWidth = 7; ctx.strokeStyle = isT ? '#ff9f1c' : low && Math.sin(clock * 14) > 0 ? '#ef4444' : OUT; ctx.stroke();
    ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
    shape(); ctx.fillStyle = '#fffdf7'; ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '28px system-ui'; ctx.fillText(c.emoji, cx + sx, y + 23);
    // letters: typed ones green, the next one orange (for a new order: its first letter)
    ctx.font = MONO;
    const left = cx - tw / 2 + sx, wy = y + 55, done = isT ? c.typed : 0;
    for (let i = 0; i < c.word.length; i++) {
      const lx = left + cw * (i + 0.5), pop = isT && i === done - 1 && c.pop > 0 ? 1 + c.pop * 3 : 1;
      ctx.fillStyle = i < done ? '#16a34a' : i === done ? '#ff7a00' : OUT;
      if (pop !== 1) { ctx.save(); ctx.translate(lx, wy); ctx.scale(pop, pop); ctx.fillText(c.word[i], 0, 0); ctx.restore(); } else ctx.fillText(c.word[i], lx, wy);
    }
    if (done < c.word.length) { ctx.fillStyle = '#ff7a00'; rr(left + cw * done + 1, wy + 14, cw - 2, 3.5, 2); ctx.fill(); }
    rr(x + 14, y + h - 14, w - 28, 8, 4); paint('#ece6f5', 2);
    if (frac > 0.01) { rr(x + 14, y + h - 14, (w - 28) * frac, 8, 4); paint(frac > 0.5 ? '#22c55e' : frac > 0.25 ? '#f59e0b' : '#ef4444', 2); }
    if (c.treat) { // holiday treat: a badge and a gentle sparkle
      circle(x + w - 4, y + 4, 15); paint('#ffd23f', 2.5);
      ctx.font = '17px system-ui'; ctx.fillText(season.icon, x + w - 4, y + 5);
      ctx.fillStyle = `rgba(255,210,63,${0.5 + 0.5 * Math.sin(clock * 6)})`; circle(x + 10, y + 8, 3); ctx.fill();
    }
    if (hint) { // first-day tutorial: a bouncing key shows which letter to press
      const b = Math.abs(Math.sin(clock * 5)) * 10, ky = y - 64 - b;
      rr(cx - 24, ky + 6, 48, 46, 10); ctx.fillStyle = OUT; ctx.fill();
      rr(cx - 24, ky, 48, 46, 10); paint('#ffffff');
      ctx.fillStyle = '#ff7a00'; ctx.font = '900 28px system-ui, sans-serif'; ctx.fillText(c.word[0].toUpperCase(), cx, ky + 24);
    }
    ctx.restore();
  }

  // ---------- Holiday decorations and weather ----------
  function drawDeco() {
    const P = sky(), k = season;
    if (k === SEASONS.xmas) {
      rr(112, 102, 270, 14, 7); paint('#ffffff', 2.5); rr(94, 182, 302, 12, 6); paint('#ffffff', 2.5);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; circle(246 + Math.cos(a) * 21, 452 + Math.sin(a) * 21, 8); paint(i % 3 ? '#16a34a' : '#22c55e', 2); }
      ctx.font = '18px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🎀', 246, 430);
      for (const [gx, gw, gh, c] of [[362, 30, 26, '#ef4444'], [388, 24, 20, '#22c55e'], [372, 20, 16, '#facc15']]) {
        rr(gx, 560 - gh - (gx === 372 ? 26 : 0), gw, gh, 3); paint(c, 2.5); ctx.fillStyle = '#ffffff'; ctx.fillRect(gx + gw / 2 - 2, 560 - gh - (gx === 372 ? 26 : 0), 4, gh);
      }
    } else if (k === SEASONS.halloween || k === SEASONS.harvest) {
      for (const [px, r] of [[372, 17], [402, 13]]) {
        ctx.beginPath(); ctx.ellipse(px, 560 - r, r * 1.2, r, 0, 0, 7); paint('#f97316', 2.5);
        rr(px - 2, 560 - r * 2 - 7, 5, 9, 2); paint('#4d7c0f', 2);
        if (k === SEASONS.halloween) {
          ctx.fillStyle = P.light ? '#fde047' : OUT;
          ctx.beginPath(); ctx.moveTo(px - 8, 556 - r); ctx.lineTo(px - 3, 549 - r); ctx.lineTo(px - 1, 556 - r); ctx.moveTo(px + 8, 556 - r); ctx.lineTo(px + 3, 549 - r); ctx.lineTo(px + 1, 556 - r); ctx.fill();
          ctx.fillRect(px - 7, 562 - r, 14, 3);
          if (P.light) glow(px, 560 - r, 40, '#fb923c', 0.4);
        }
      }
      if (k === SEASONS.halloween) { ctx.font = '22px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🕸️', 120, 214); }
    } else if (k === SEASONS.valentine) {
      for (const [bx, by, c] of [[40, 230, '#ff3d6e'], [70, 210, '#ff6b9d']]) {
        const sway = Math.sin(clock * 1.5 + bx) * 4;
        ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(56, 300); ctx.lineTo(bx + sway, by + 22); ctx.stroke();
        ctx.font = '38px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = c; ctx.fillText('🎈', bx + sway, by);
      }
      ctx.font = '22px system-ui'; ctx.fillText('💖', 376, 112);
    } else if (k === SEASONS.spring) {
      for (const px of [372, 400]) { rr(px - 12, 538, 24, 22, [3, 3, 8, 8]); paint('#c0735a', 2.5); ctx.font = '22px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(px === 372 ? '🌷' : '🌼', px, 528); }
    } else if (k === SEASONS.summer) {
      ctx.save(); ctx.translate(384, 542);
      circle(0, 0, 16); paint('#ffffff', 2.5);
      for (const [a, c] of [[0, '#ef4444'], [2.1, '#3b82f6'], [4.2, '#facc15']]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 16, a, a + 1.05); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); }
      circle(0, 0, 16); ctx.lineWidth = 2.5; ctx.strokeStyle = OUT; ctx.stroke(); ctx.restore();
    }
  }
  const weather = [];
  function drawWeather() {
    const kind = season.fall; if (!kind) return;
    const n = kind === 'bats' ? 5 : 46;
    while (weather.length < n) weather.push({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.8, p: Math.random() * 6, r: 2 + Math.random() * 3 });
    const w = VR - VL, top = -oy / s - 40, h = 640 - top + 40;
    for (const f of weather) {
      if (kind === 'bats') {
        f.x += 0.0009 * f.v; if (f.x > 1.1) { f.x = -0.1; f.y = Math.random(); }
        const x = VL + f.x * w, y = top + 40 + f.y * 140 + Math.sin(clock * 3 + f.p) * 12, flap = Math.sin(clock * 18 + f.p) * 6;
        ctx.fillStyle = '#1e1533'; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 10, y - 8 - flap, x - 18, y + 2 - flap); ctx.quadraticCurveTo(x - 9, y, x, y + 4);
        ctx.quadraticCurveTo(x + 9, y, x + 18, y + 2 - flap); ctx.quadraticCurveTo(x + 10, y - 8 - flap, x, y); ctx.fill();
        continue;
      }
      f.y += (kind === 'snow' ? 0.0011 : 0.0015) * f.v; if (f.y > 1) { f.y = 0; f.x = Math.random(); }
      const x = VL + ((f.x * w + Math.sin(clock * 1.3 + f.p) * 24) % w + w) % w, y = top + f.y * h;
      if (kind === 'snow') { ctx.fillStyle = 'rgba(255,255,255,.9)'; circle(x, y, f.r); ctx.fill(); }
      else {
        ctx.save(); ctx.translate(x, y); ctx.rotate(clock * 2 * f.v + f.p);
        ctx.fillStyle = kind === 'petals' ? '#f9a8d4' : kind === 'hearts' ? '#ff6b9d' : ['#f59e0b', '#ea580c', '#b45309'][Math.floor(f.p) % 3];
        if (kind === 'hearts') { ctx.font = `${8 + f.r * 3}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♥', 0, 0); }
        else { ctx.beginPath(); ctx.ellipse(0, 0, f.r * 2, f.r, 0, 0, 7); ctx.fill(); }
        ctx.restore();
      }
    }
  }

  function drawParts() {
    const hud = $('hCoins').getBoundingClientRect();
    const tx = (hud.left + 16 - ox) / s, ty = (hud.top + hud.height / 2 - oy) / s;
    for (const p of parts) {
      if (p.kind === 'coin') {
        if (p.t < 0) continue;
        const e = Math.min(1, p.t / p.life), q = e * e;
        const x = p.x0 + (tx - p.x0) * q, y = p.y0 + (ty - p.y0) * q - Math.sin(e * Math.PI) * 90;
        circle(x, y, 9); paint('#ffd23f', 2.5); ctx.fillStyle = '#e0a400'; circle(x, y, 4); ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - p.t / p.life)})`; circle(p.x, p.y, p.r * (1 + p.t * 2)); ctx.fill();
      } else {
        ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.fillStyle = p.c;
        if (p.kind === 'conf') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); }
        else { circle(p.x, p.y, p.r); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
    }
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
        ctx.font = `900 ${f.size || 32}px system-ui, sans-serif`; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.strokeStyle = OUT;
        ctx.strokeText(f.text, f.x, f.y - f.t * 60); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 60);
        ctx.globalAlpha = 1;
      }
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = dim('#4b4660'); ctx.fillRect(0, 0, W, H);
    const q = quake * 40, qx = q ? (Math.random() - 0.5) * q : 0, qy = q ? (Math.random() - 0.5) * q : 0;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (ox + qx), dpr * (oy + qy));
    drawSky(); drawCity(); drawStreet();
    for (const t of street.trees) if (t.x > VL - 120 && t.x < VR + 120) drawTree(t);
    if (store.up.bench) drawBench();
    for (const lx of LAMPS) if (lx > VL - 60 && lx < VR + 60) drawLamp(lx);
    drawLights();
    drawTruck();
    if (season) drawDeco();
    const people = (D ? D.list : []).concat(playing ? [] : amb).sort((a, b) => a.x - b.x);
    for (const c of people) drawCustomer(c);
    if (D) {
      const tut = playing && D.hintT > 0 ? D.list.filter((c) => c.state === 'wait').sort((a, b) => a.patience - b.patience)[0] : null;
      for (const c of D.list) if (c !== D.target) drawBubble(c, c === tut);
      if (D.target) drawBubble(D.target, false);
      if (tut) {
        ctx.font = '800 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const t = 'Type the order to serve it!', w = ctx.measureText(t).width + 40;
        const hx = Math.max(VL + w / 2 + 8, Math.min(VR - w / 2 - 8, 640)), hy = Math.min((AH - oy) / s - 34, 600);
        rr(hx - w / 2, hy - 23, w, 46, 23); paint('rgba(43,33,64,.88)', 0);
        ctx.fillStyle = '#fff'; ctx.fillText(t, hx, hy);
      }
    }
    if (season) drawWeather();
    drawParts();
    drawFx();
    if (D && playing && D.combo >= 8) { // on fire: warm glow around the edges
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const a = Math.min(0.4, 0.15 + (D.combo - 8) * 0.02) + Math.sin(clock * 6) * 0.05;
      const g = ctx.createRadialGradient(W / 2, AH / 2, Math.min(W, AH) * 0.35, W / 2, AH / 2, Math.max(W, AH) * 0.75);
      g.addColorStop(0, 'rgba(255,140,0,0)'); g.addColorStop(1, `rgba(255,120,0,${a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, AH);
    }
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
    visit();
    // Portals want new players in gameplay straight away: day 1 starts by itself and teaches as you play.
    // Returning players open on the title screen, where today's gift, goal and streak wait for them.
    if (store.served > 0) toMenu(); else startRun();
  });
  requestAnimationFrame(frame);

  // Test hook (used by the automated test only).
  window.__tt = { get R() { return R; }, get D() { return D; }, store, handleKey, useBrew, dayParams, startDay, T1, T2, T3, daily, today, visit, toMenu, stopAuto };
})();
