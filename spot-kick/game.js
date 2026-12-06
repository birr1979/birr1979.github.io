// Spot Kick Cup: a penalty shootout tournament. Everything is drawn in code (no image or audio files).
'use strict';
(() => {
  // ---------- Scene geometry (logical 960x640, scaled to fit, background drawn past the edges) ----------
  const W = 960, H = 640;
  const GX = 480, GW = 250, GY = 330, GH = 180;          // goal centre x, half width, goal line y, height
  const BALL = { x: 480, y: 560, r: 22 };
  const gx = (u) => GX + u * GW, gy = (v) => GY - v * GH;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const randn = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;

  const TEAMS = [
    ['Brazil', '#f7d417', '#1d8a3a'], ['Argentina', '#75aadb', '#ffffff'], ['France', '#1f3a93', '#ffffff'], ['England', '#ffffff', '#d0021b'],
    ['Spain', '#c8102e', '#f1bf00'], ['Germany', '#f2f2f2', '#111111'], ['Portugal', '#a50021', '#0a6b3a'], ['Netherlands', '#ff7a00', '#ffffff'],
    ['Italy', '#1f5fbf', '#ffffff'], ['Ethiopia', '#078930', '#fcdd09'], ['Morocco', '#c1272d', '#006233'], ['Japan', '#0b1f5c', '#ffffff'],
    ['USA', '#ffffff', '#0a3161'], ['Mexico', '#006847', '#ffffff'], ['Nigeria', '#008751', '#ffffff'], ['Korea', '#cd2e3a', '#0047a0'],
  ].map(([name, c1, c2]) => ({ name, c1, c2 }));
  const ROUNDS = [{ name: 'Round of 16', k: 0.18 }, { name: 'Quarter-final', k: 0.36 }, { name: 'Semi-final', k: 0.54 }, { name: 'Final', k: 0.72 }];

  // ---------- Saved progress ----------
  const KEY = 'spotkick:v1';
  const store = Object.assign({ cups: 0, goals: 0, saves: 0, team: 'Brazil', muted: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  const save = () => Portal.setItem(KEY, JSON.stringify(store));
  // Silent if the player muted the game, or the portal (CrazyGames settings) muted it.
  const quiet = () => store.muted || Portal.siteMuted;

  // ---------- Canvas ----------
  const cv = document.getElementById('game'), ctx = cv.getContext('2d');
  const view = { s: 1, ox: 0, oy: 0, dpr: 1 };
  function resize() {
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = innerWidth, ch = innerHeight;
    cv.width = Math.round(cw * view.dpr); cv.height = Math.round(ch * view.dpr);
    // Fit the part that matters (goal, keeper, ball) and let the stadium run past the edges.
    const FX = 140, FY = 60, FW = 680, FH = 560;
    view.s = Math.min(cw / FW, ch / FH);
    view.ox = (cw - FW * view.s) / 2 - FX * view.s; view.oy = (ch - FH * view.s) / 2 - FY * view.s;
  }
  addEventListener('resize', resize); resize();
  const toScene = (e) => ({ x: (e.clientX - view.ox) / view.s, y: (e.clientY - view.oy) / view.s });

  // Crowd: fixed dots, they bounce when the crowd cheers.
  const CROWD = [];
  const CROWD_COLORS = ['#f8fafc', '#facc15', '#ef4444', '#3b82f6', '#22c55e', '#f97316', '#a855f7', '#e2e8f0', '#94a3b8'];
  for (let row = -38; row < 18; row++) for (let x = -980; x < 1940; x += 12 + (Math.abs(row) % 3)) {
    CROWD.push({ x: x + rnd(-3, 3), y: (row < 0 ? 22 : 52) + row * 12.4 + rnd(-2, 2), c: CROWD_COLORS[(Math.random() * CROWD_COLORS.length) | 0], ph: rnd(6.28), r: 3.2 + row * 0.06 });
  }

  // ---------- Sound (synthesised with Web Audio) ----------
  const Sound = (() => {
    let ac = null, master = null, noise = null, crowdGain = null;
    function ensure() {
      if (ac) { if (ac.state === 'suspended' && !paused) ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ac = new AC(); master = ac.createGain(); master.gain.value = quiet() ? 0 : 0.8; master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
      crowdGain = ac.createGain(); crowdGain.gain.value = 0.06;
      src.connect(lp).connect(crowdGain).connect(master); src.start();
    }
    function noiseHit(type, freq, peak, attack, decay) {
      if (!ac) return; const t = ac.currentTime;
      const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
      s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + attack + decay + 0.05);
    }
    function tone(f0, f1, dur, peak, type = 'sine', at = 0) {
      if (!ac) return; const t = ac.currentTime + at;
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ac.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
    }
    function whistle(at = 0) {
      if (!ac) return; const t = ac.currentTime + at;
      const o = ac.createOscillator(); o.frequency.value = 2900;
      const lfo = ac.createOscillator(); lfo.frequency.value = 32; const lg = ac.createGain(); lg.gain.value = 140; lfo.connect(lg).connect(o.frequency);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.setValueAtTime(0.16, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + 0.4); lfo.stop(t + 0.4);
    }
    return {
      ensure,
      kick: () => { tone(170, 45, 0.16, 0.9); noiseHit('lowpass', 900, 0.25, 0.005, 0.08); },
      cheer: () => noiseHit('bandpass', 1100, 0.55, 0.18, 1.7),
      groan: () => { noiseHit('lowpass', 420, 0.35, 0.12, 1.1); },
      post: () => { tone(980, 900, 0.6, 0.25, 'triangle'); tone(1460, 1400, 0.45, 0.15, 'triangle'); },
      save: () => { tone(120, 60, 0.12, 0.6); noiseHit('lowpass', 600, 0.3, 0.005, 0.15); },
      whistle: (n = 1) => { for (let i = 0; i < n; i++) whistle(i * 0.45); },
      setMuted(m) { if (master) master.gain.value = m ? 0 : 0.8; },
      suspend() { if (ac && ac.state === 'running') ac.suspend(); },
      resume() { if (ac && ac.state === 'suspended') ac.resume(); },
      crowd(level) { if (crowdGain && ac) crowdGain.gain.setTargetAtTime(level, ac.currentTime, 0.4); },
    };
  })();

  // ---------- Game state ----------
  let clock = 0, paused = false, last = performance.now();
  const S = {
    screen: 'menu', team: TEAMS.find((t) => t.name === store.team) || TEAMS[0], opps: [], round: 0,
    me: [], them: [], turn: 'shoot', phase: 'idle', phaseT: 0,
    aim: { u: 0.35, v: 0.55 }, charging: false, chargeT0: 0, power: 0,
    shot: null, keeper: null, dive: null, shooter: null, hint: 0, early: false,
    shake: 0, cheer: 0, ripple: null, retryUsed: false, matches: 0,
  };
  const goals = (a) => a.filter(Boolean).length;
  const k = () => ROUNDS[S.round].k;

  // Keeper: body centre moves from `from` to `to` in goal units (u across, v up).
  function keeperAt(t) {
    const kp = S.keeper; if (!kp) return { u: 0, v: 0.35, p: 0, dir: 0 };
    const p = ease(clamp((t - kp.t0) / kp.dur, 0, 1));
    return { u: lerp(kp.from.u, kp.to.u, p), v: lerp(kp.from.v, kp.to.v, p), p, dir: kp.to.u - kp.from.u, up: kp.to.v - kp.from.v };
  }
  function resetKeeper() { S.keeper = { from: { u: 0, v: 0.35 }, to: { u: 0, v: 0.35 }, t0: 0, dur: 1 }; }

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const hud = $('hud'), tip = $('tip'), banner = $('banner');
  function setTip(t) { tip.hidden = !t; tip.textContent = t || ''; }
  let bannerTimer = 0;
  function showBanner(text, cls, ms = 1200) {
    banner.hidden = false; banner.className = cls; banner.textContent = text;
    banner.style.animation = 'none'; void banner.offsetWidth; banner.style.animation = '';
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { banner.hidden = true; }, ms);
  }
  function kitStyle(el, t) { el.style.background = `linear-gradient(135deg, ${t.c1} 50%, ${t.c2} 50%)`; }
  function renderHud() {
    const n = Math.max(5, S.me.length, S.them.length);
    for (const [row, arr, team, mine] of [[$('rowMe'), S.me, S.team, true], [$('rowThem'), S.them, S.opp, false]]) {
      kitStyle(row.querySelector('.kit'), team); row.querySelector('.nm').textContent = team.name + (mine ? ' (you)' : '');
      const nowIdx = (mine ? S.turn === 'shoot' : S.turn === 'save') && S.phase !== 'done' ? arr.length : -1;
      row.querySelector('.dots').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < arr.length ? (arr[i] ? 'g' : 'm') : (i === nowIdx ? 'now' : '')}"></i>`).join('');
      row.querySelector('.sc').textContent = goals(arr);
    }
    $('stage').textContent = ROUNDS[S.round].name + (S.me.length > 5 || S.them.length > 5 ? ' · sudden death' : '');
  }
  const muteBtn = $('mute');
  function paintMute() { muteBtn.textContent = store.muted ? '🔇' : '🔊'; }
  paintMute();
  muteBtn.addEventListener('click', () => { store.muted = !store.muted; save(); Sound.ensure(); Sound.setMuted(quiet()); paintMute(); });
  Portal.on('audio', () => Sound.setMuted(quiet()));

  // Team picker
  const teamsEl = $('teams');
  teamsEl.innerHTML = TEAMS.map((t, i) => `<button role="option" data-i="${i}"><i class="kit"></i><span>${t.name}</span></button>`).join('');
  teamsEl.querySelectorAll('button').forEach((b) => {
    kitStyle(b.querySelector('.kit'), TEAMS[b.dataset.i]);
    b.addEventListener('click', () => { S.team = TEAMS[b.dataset.i]; store.team = S.team.name; save(); paintTeams(); });
  });
  function paintTeams() { teamsEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(TEAMS[b.dataset.i] === S.team))); }
  function paintStats() {
    $('stats').textContent = store.cups || store.goals ? `🏆 Cups won: ${store.cups}  ·  ⚽ Goals: ${store.goals}  ·  🧤 Saves: ${store.saves}` : '';
  }
  paintTeams(); paintStats();
  $('play').addEventListener('click', () => { Sound.ensure(); startCup(); });

  // ---------- Cup flow ----------
  function startCup() {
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
  function card(eyebrow, title, text, state, buttons) {
    $('cardEyebrow').textContent = eyebrow; $('cardTitle').textContent = title; $('cardText').textContent = text;
    $('bracket').innerHTML = bracketHtml(state);
    const box = $('cardBtns'); box.innerHTML = '';
    for (const [label, cls, fn] of buttons) {
      const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = label;
      b.addEventListener('click', async () => { box.querySelectorAll('button').forEach((x) => { x.disabled = true; }); await fn(); });
      box.appendChild(b);
    }
    $('card').hidden = false; hud.hidden = true; setTip('');
  }
  function matchCard() {
    S.opp = S.opps[S.round];
    const hard = ['Warm-up', 'Getting tougher', 'Sharp keepers', 'Their best penalty takers'][S.round];
    card(ROUNDS[S.round].name, `${S.team.name} vs ${S.opp.name}`, `${hard}. You shoot first.`, 'now', [['Kick off', 'big', startMatch]]);
  }
  function startMatch() {
    $('card').hidden = true; hud.hidden = false;
    S.me = []; S.them = []; S.matches++; S.ripple = null;
    Portal.playStart(); Sound.whistle(2); Sound.crowd(0.08);
    nextKick();
  }
  function decided() {
    const a = goals(S.me), b = goals(S.them), na = S.me.length, nb = S.them.length;
    if (na <= 5 && nb <= 5) {
      if (a + (5 - na) < b) return 'lost';
      if (b + (5 - nb) < a) return 'won';
    }
    if (na >= 5 && na === nb && a !== b) return a > b ? 'won' : 'lost';
    return null;
  }
  function nextKick() {
    const end = decided();
    if (end) return finishMatch(end);
    S.turn = S.me.length === S.them.length ? 'shoot' : 'save';
    S.shot = null; S.ripple = null; S.dive = null; S.early = false; S.charging = false; S.power = 0;
    resetKeeper();
    renderHud();
    if (S.turn === 'shoot') {
      S.phase = 'aim'; S.phaseT = clock;
      setTip(matchMedia('(pointer: coarse)').matches ? 'Touch where to shoot · hold · let go in the green' : 'Aim with the mouse · hold to power up · release in the green');
    } else {
      S.phase = 'runup'; S.phaseT = clock;
      const honest = Math.random() < 0.82 - 0.4 * k();
      S.plan = oppTarget();
      S.hint = honest ? Math.sign(S.plan.u) || (Math.random() < 0.5 ? -1 : 1) : -(Math.sign(S.plan.u) || 1);
      S.shooter = { t0: clock };
      setTip('Watch the shooter · tap where to dive');
    }
  }
  function finishMatch(res) {
    S.phase = 'done'; renderHud(); Portal.playStop(); setTip('');
    const a = goals(S.me), b = goals(S.them);
    const score = `${S.team.name} ${a}–${b} ${S.opp.name}`;
    setTimeout(() => {
      if (res === 'won' && S.round === ROUNDS.length - 1) {
        store.cups++; save(); paintStats(); confetti(); Sound.cheer(); Portal.celebrate();
        card('Champions!', `🏆 ${S.team.name} win the cup!`, `${score} in the final.`, 'champ', [
          ['Play again', 'big', async () => { await Portal.midgame(); startCup(); }],
          ['Change team', 'ghost', () => { $('card').hidden = true; $('menu').hidden = false; }],
        ]);
      } else if (res === 'won') {
        S.round++;
        card('Through to the ' + ROUNDS[S.round].name, score, `You beat ${S.opp.name}. Next up: ${S.opps[S.round].name}.`, 'now', [['Next match', 'big', async () => {
          await Portal.midgame(); matchCard();   // one ad between matches, never during play
        }]]);
      } else {
        const retryLabel = Portal.hasAds ? '▶ Watch an ad to retry' : 'Retry match';
        card('Knocked out', score, `${S.opp.name} go through in the ${ROUNDS[S.round].name}.`, 'lost', [
          [retryLabel, 'big', async () => { const ok = await Portal.rewarded(); if (ok) startMatch(); else matchCard(); }],
          ['New cup', 'ghost', async () => { await Portal.midgame(); $('card').hidden = true; $('menu').hidden = false; }],
        ]);
      }
    }, 1500);
  }

  // ---------- Shooting ----------
  function powerNow() {
    const period = 1.25 - 0.3 * k();
    const ph = ((clock - S.chargeT0) / period) % 1;
    return ph < 0.5 ? ph * 2 : 2 - ph * 2;
  }
  function setAimFrom(p) {
    S.aim.u = clamp((p.x - GX) / GW, -1.5, 1.5);
    S.aim.v = p.y > GY ? 0.06 : clamp((GY - p.y) / GH, 0.04, 1.6);
  }
  function startCharge() {
    if (S.phase !== 'aim' || S.charging) return;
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
    S.shot = { by: 'me', u, v, T, t0: clock, power: p, curve: rnd(-18, 18) };
    // Their keeper reads the shot sometimes, then dives.
    const side = Math.abs(u) < 0.25 ? 0 : Math.sign(u);
    const read = Math.random() < 0.3 + 0.38 * k();
    let guess = read ? side : [-1, 0, 1].filter((x) => x !== side)[(Math.random() * 2) | 0];
    const to = guess === side ? { u: clamp(u + randn() * 0.18, -1, 1), v: clamp(v + randn() * 0.15, 0.1, 1) } : { u: guess * rnd(0.5, 0.8), v: rnd(0.2, 0.6) };
    S.keeper = { from: { u: 0, v: 0.35 }, to, t0: clock + 0.1 + 0.16 * (1 - k()), dur: 0.36 };
    S.keeperReach = (72 + 42 * k()) * (1.18 - 0.5 * p);
    S.phase = 'flight'; setTip(''); Sound.kick();
  }

  // ---------- Saving ----------
  function oppTarget() {
    const kk = k();
    let u, v;
    if (Math.random() < 0.14) { u = rnd(-0.25, 0.25); v = rnd(0.1, 0.75); }
    else { u = (Math.random() < 0.5 ? -1 : 1) * rnd(0.42, 0.62 + 0.36 * kk); v = Math.pow(Math.random(), 0.85) * (0.65 + 0.33 * kk); }
    if (Math.random() < 0.13 - 0.09 * kk) {          // they miss
      if (Math.random() < 0.6) u = Math.sign(u || 1) * rnd(1.06, 1.3); else v = rnd(1.07, 1.3);
    }
    return { u, v };
  }
  function diveTo(p) {
    if (S.turn !== 'save' || !(S.phase === 'runup' || S.phase === 'flight') || S.dive) return;
    const to = { u: clamp((p.x - GX) / GW, -1.05, 1.05), v: clamp((GY - p.y) / GH, 0.08, 1.02) };
    S.dive = to; S.early = S.phase === 'runup';
    S.keeper = { from: { u: 0, v: 0.35 }, to, t0: clock, dur: 0.3 };
  }
  function oppKick() {
    let { u, v } = S.plan;
    if (S.early && S.dive && Math.random() < 0.5 * k() && Math.abs(u) <= 1) {   // shooter waits and goes the other way
      u = Math.abs(u) < 0.3 ? -Math.sign(S.dive.u || 1) * 0.72 : -u;
    }
    S.shot = { by: 'them', u, v, T: 0.86 - 0.3 * k(), t0: clock, power: 0.6, curve: rnd(-14, 14) };
    S.keeperReach = 96 - 14 * k();
    S.phase = 'flight'; Sound.kick();
  }

  // ---------- Result of a shot ----------
  function resolve() {
    const sh = S.shot, t = sh.t0 + sh.T;
    const au = Math.abs(sh.u);
    let kind;
    if (au > 1.04 || sh.v > 1.06 || sh.v < 0) kind = 'miss';
    else if (au > 0.955 || sh.v > 0.955) kind = 'post';
    else {
      const kp = keeperAt(t);
      const dx = (sh.u - kp.u) * GW, dy = (sh.v - kp.v) * GH * 0.85;
      let reach = S.keeperReach;
      if (au > 0.8 && sh.v > 0.72) reach *= 0.62;          // top corner
      kind = Math.hypot(dx, dy) < reach ? 'save' : 'goal';
    }
    sh.kind = kind; sh.t1 = clock;
    const scored = kind === 'goal';
    if (sh.by === 'me') { S.me.push(scored); if (scored) store.goals++; }
    else { S.them.push(scored); if (!scored && kind === 'save') store.saves++; }
    save();
    const mineGood = sh.by === 'me' ? scored : !scored;
    if (scored) { S.ripple = { u: sh.u, v: sh.v, t0: clock }; S.shake = 7; }
    if (kind === 'save' || kind === 'post') S.shake = 5;
    if (kind === 'post') Sound.post(); else if (kind === 'save') Sound.save();
    if (mineGood) { Sound.cheer(); S.cheer = 1; } else Sound.groan();
    const text = sh.by === 'me'
      ? { goal: 'GOAL!', save: 'Saved!', post: sh.v > 0.955 && au <= 0.955 ? 'Off the bar!' : 'Off the post!', miss: sh.v > 1.06 ? 'Over the bar!' : 'Wide!' }[kind]
      : { goal: 'They score', save: 'SAVED!', post: 'Off the post!', miss: sh.v > 1.06 ? 'Over the bar!' : 'Wide!' }[kind];
    showBanner(text, (mineGood ? 'good' : 'bad') + (text.length > 9 ? ' small' : ''), 1150);
    S.phase = 'result'; S.phaseT = clock;
    renderHud();
  }

  // ---------- Input ----------
  let pointerDown = false;
  cv.addEventListener('pointerdown', (e) => {
    Sound.ensure();
    if (S.screen === 'paused') return;
    const p = toScene(e); pointerDown = true;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (S.turn === 'shoot' && S.phase === 'aim') { setAimFrom(p); startCharge(); }
    else if (S.turn === 'save') diveTo(p);
  });
  cv.addEventListener('pointermove', (e) => {
    if (S.turn === 'shoot' && S.phase === 'aim' && (e.pointerType === 'mouse' || pointerDown)) setAimFrom(toScene(e));
  });
  const up = () => { if (!pointerDown) return; pointerDown = false; releaseShot(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  const KEYS = { KeyQ: [-0.75, 0.8], KeyW: [0, 0.82], KeyE: [0.75, 0.8], KeyA: [-0.75, 0.28], KeyS: [0, 0.15], KeyD: [0.75, 0.28],
    ArrowLeft: [-0.75, 0.3], ArrowRight: [0.75, 0.3], ArrowUp: [0, 0.82], ArrowDown: [0, 0.15] };
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space' && S.turn === 'shoot') { Sound.ensure(); startCharge(); e.preventDefault(); }
    else if (KEYS[e.code] && S.turn === 'save') { const [u, v] = KEYS[e.code]; diveTo({ x: gx(u), y: gy(v) }); e.preventDefault(); }
    else if (KEYS[e.code] && S.turn === 'shoot' && S.phase === 'aim') { const [u, v] = KEYS[e.code]; S.aim.u = u * 0.95; S.aim.v = v; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { if (e.code === 'Space') releaseShot(); });

  // Pause when hidden or when an ad plays.
  function setPaused(p) { paused = p; if (p) Sound.suspend(); else { last = performance.now(); Sound.resume(); } }
  document.addEventListener('visibilitychange', () => setPaused(document.hidden));
  Portal.on('pause', () => setPaused(true));
  Portal.on('resume', () => setPaused(false));

  // ---------- Update ----------
  function update() {
    if (S.charging) S.power = powerNow();
    if (S.phase === 'runup' && clock - S.shooter.t0 > 1.05) oppKick();
    if (S.phase === 'flight' && clock >= S.shot.t0 + S.shot.T) resolve();
    if (S.phase === 'result' && clock - S.phaseT > 1.45) { S.phase = 'between'; nextKick(); }
    S.shake *= 0.86; S.cheer = Math.max(0, S.cheer - 0.012);
  }

  // ---------- Drawing ----------
  function ballPos() {
    const sh = S.shot;
    if (!sh) return { x: BALL.x, y: BALL.y, r: BALL.r, a: 1, rot: 0, gy: BALL.y + 14 };
    const t = clamp((clock - sh.t0) / sh.T, 0, 1);
    const tx = gx(sh.u), ty = gy(sh.v);
    const arc = 30 + 50 * sh.power;
    let x = lerp(BALL.x, tx, t) + sh.curve * Math.sin(Math.PI * t);
    let y = lerp(BALL.y, ty, t) - arc * Math.sin(Math.PI * t);
    let r = lerp(BALL.r, 9.5, t), a = 1;
    const groundY = lerp(BALL.y + 14, GY + 4, t);
    if (sh.kind && clock > sh.t1) {
      const d = clock - sh.t1;
      if (sh.kind === 'goal') { r = Math.max(8, 9.5 - d * 6); y = ty + Math.min(d * 40, 10); }
      else if (sh.kind === 'miss') { const dir = Math.sign(sh.u) || 0; x = tx + dir * d * 300; y = ty - (sh.v > 1 ? d * 160 : -d * 20); r = Math.max(5, 9.5 - d * 6); a = Math.max(0, 1 - d * 1.4); }
      else { const kp = keeperAt(clock); const dx = tx - gx(kp.u) || rnd(-1, 1), dy = ty - gy(kp.v); const n = Math.hypot(dx, dy) || 1;
        x = tx + (dx / n) * d * 240 + (sh.kind === 'post' ? -Math.sign(sh.u) * d * 120 : 0); y = ty + d * 220 + d * d * 260; r = 9.5 + d * 14; a = Math.max(0, 1 - d * 1.2); }
    }
    return { x, y, r, a, rot: t * 14 + (clock - sh.t0) * 3, gy: groundY };
  }

  function drawBackground() {
    let g = ctx.createLinearGradient(0, -700, 0, 330); g.addColorStop(0, '#02040a'); g.addColorStop(1, '#10223a');
    ctx.fillStyle = g; ctx.fillRect(-2200, -1200, 5360, 1530);
    ctx.fillStyle = '#0a1220'; ctx.fillRect(-2200, -460, 5360, 470);
    ctx.fillStyle = '#0b1424'; ctx.fillRect(-2200, 40, 5360, 245);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(-2200, 10, 5360, 26);           // balcony between the tiers
    ctx.fillStyle = '#334155'; ctx.fillRect(-2200, 32, 5360, 4);
    for (const lx of [80, 880]) {
      const rg = ctx.createRadialGradient(lx, -470, 10, lx, -470, 520); rg.addColorStop(0, 'rgba(255,255,230,.3)'); rg.addColorStop(1, 'rgba(255,255,230,0)');
      ctx.fillStyle = rg; ctx.fillRect(lx - 520, -990, 1040, 1040);
      ctx.fillStyle = '#fffbe6'; for (let i = 0; i < 4; i++) ctx.fillRect(lx - 36 + i * 20, -478, 14, 10);
    }
    const bounce = S.cheer;
    ctx.globalAlpha = 0.62;
    // only draw the fans that are on screen
    const x0 = -view.ox / view.s - 10, x1 = (innerWidth - view.ox) / view.s + 10, y0 = -view.oy / view.s - 10;
    for (const c of CROWD) {
      if (c.x < x0 || c.x > x1 || c.y < y0) continue;
      ctx.fillStyle = c.c;
      const by = bounce ? -Math.abs(Math.sin(clock * 13 + c.ph)) * 6 * bounce : Math.sin(clock * 1.5 + c.ph) * 0.6;
      ctx.beginPath(); ctx.arc(c.x, c.y + by, c.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const shade = ctx.createRadialGradient(GX, 240, 60, GX, 240, 420); shade.addColorStop(0, 'rgba(4,8,16,.55)'); shade.addColorStop(1, 'rgba(4,8,16,0)');
    ctx.fillStyle = shade; ctx.fillRect(GX - 440, 40, 880, 245);
    // advertising boards (own brand only)
    ctx.fillStyle = '#0f172a'; ctx.fillRect(-2200, 280, 5360, 34);
    ctx.font = '800 17px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    for (let x = -2160, i = 0; x < 3160; x += 250, i++) { ctx.fillStyle = i % 2 ? '#facc15' : '#e2e8f0'; ctx.fillText(i % 2 ? 'SPOT KICK CUP' : '⚽ PLAY FAIR', x, 298); }
    // pitch with perspective stripes
    ctx.fillStyle = '#1c6f35'; ctx.fillRect(-2200, 314, 5360, 2000);
    let y = 330, h = 16, i = 0;
    while (y < 1700) { ctx.fillStyle = i++ % 2 ? '#1f7a3a' : '#1a6a32'; ctx.fillRect(-2200, y, 5360, h); y += h; h *= 1.22; }
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-2200, GY); ctx.lineTo(3160, GY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(150, GY); ctx.lineTo(92, 392); ctx.lineTo(868, 392); ctx.lineTo(810, GY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-40, GY); ctx.lineTo(-260, 640); ctx.moveTo(1000, GY); ctx.lineTo(1220, 640); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(BALL.x, BALL.y + 16, 9, 4, 0, 0, 6.283); ctx.fill();
  }

  function drawGoal(front) {
    if (!front) {
      // net
      ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(gx(-1), gy(1), GW * 2, GH);
      ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1;
      const rp = S.ripple, rt = rp ? clock - rp.t0 : 9;
      const bulge = (x, y) => {
        if (rt > 1.2) return [x, y];
        const cx = gx(rp.u), cy = gy(rp.v), d = Math.hypot(x - cx, y - cy), amp = 14 * Math.max(0, 1 - rt / 1.2) * Math.exp(-d / 70);
        return [x + (x - cx) / (d || 1) * amp * Math.sin(rt * 14), y + (y - cy) / (d || 1) * amp * Math.sin(rt * 14)];
      };
      for (let x = gx(-1); x <= gx(1) + 0.1; x += 20) { ctx.beginPath(); for (let y = gy(1); y <= GY; y += 10) { const [a, b] = bulge(x, y); y === gy(1) ? ctx.moveTo(a, b) : ctx.lineTo(a, b); } ctx.stroke(); }
      for (let y = gy(1); y <= GY + 0.1; y += 18) { ctx.beginPath(); for (let x = gx(-1); x <= gx(1); x += 10) { const [a, b] = bulge(x, y); x === gx(-1) ? ctx.moveTo(a, b) : ctx.lineTo(a, b); } ctx.stroke(); }
      // side nets going back
      ctx.fillStyle = 'rgba(255,255,255,.06)';
      ctx.beginPath(); ctx.moveTo(gx(-1), gy(1)); ctx.lineTo(gx(-1) + 26, gy(1) - 22); ctx.lineTo(gx(-1) + 26, GY - 18); ctx.lineTo(gx(-1), GY); ctx.fill();
      ctx.beginPath(); ctx.moveTo(gx(1), gy(1)); ctx.lineTo(gx(1) - 26, gy(1) - 22); ctx.lineTo(gx(1) - 26, GY - 18); ctx.lineTo(gx(1), GY); ctx.fill();
      return;
    }
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(gx(-1) - 4, GY - 2, GW * 2 + 8, 6);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(gx(-1) - 7, gy(1) - 7, 12, GH + 9); ctx.fillRect(gx(1) - 5, gy(1) - 7, 12, GH + 9); ctx.fillRect(gx(-1) - 7, gy(1) - 7, GW * 2 + 14, 12);
  }

  function drawPerson(x, y, sc, shirt, shorts, angle, armsUp, back, gloves) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(sc, sc);
    ctx.lineCap = 'round';
    // legs
    ctx.strokeStyle = shorts; ctx.lineWidth = 13;
    const spread = armsUp ? 10 : 8;
    ctx.beginPath(); ctx.moveTo(-8, 22); ctx.lineTo(-spread - 4, 62); ctx.moveTo(8, 22); ctx.lineTo(spread + 4, 62); ctx.stroke();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(-spread - 5, 60); ctx.lineTo(-spread - 6, 66); ctx.moveTo(spread + 5, 60); ctx.lineTo(spread + 6, 66); ctx.stroke();
    // arms
    ctx.strokeStyle = shirt; ctx.lineWidth = 11;
    ctx.beginPath();
    if (armsUp) { ctx.moveTo(-18, -20); ctx.lineTo(-30, -62); ctx.moveTo(18, -20); ctx.lineTo(30, -62); }
    else { ctx.moveTo(-18, -18); ctx.lineTo(-34, 14); ctx.moveTo(18, -18); ctx.lineTo(34, 14); }
    ctx.stroke();
    if (gloves) { ctx.fillStyle = gloves; for (const [gx2, gy2] of armsUp ? [[-31, -66], [31, -66]] : [[-35, 17], [35, 17]]) { ctx.beginPath(); ctx.arc(gx2, gy2, 8, 0, 6.283); ctx.fill(); } }
    // torso + shorts
    ctx.fillStyle = shorts; ctx.beginPath(); ctx.roundRect(-20, 8, 40, 20, 6); ctx.fill();
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect(-22, -28, 44, 42, 10); ctx.fill();
    if (back) { ctx.fillStyle = shorts; ctx.font = '900 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('9', 0, -6); }
    // head
    ctx.fillStyle = '#8d5a3b'; ctx.beginPath(); ctx.arc(0, -44, 14, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#1b1310'; ctx.beginPath(); ctx.arc(0, back ? -45 : -50, back ? 14 : 12, Math.PI, back ? 2 * Math.PI + 0.01 : 0); ctx.fill();
    if (back) { ctx.beginPath(); ctx.arc(0, -44, 14, 0.2, Math.PI - 0.2, true); ctx.fill(); }
    ctx.restore();
  }

  function drawKeeper() {
    const kp = keeperAt(clock);
    const mine = S.turn === 'save';
    const shirt = mine ? '#22c55e' : '#a855f7', shorts = mine ? '#14532d' : '#3b0764';
    const tilt = clamp(kp.dir * 1.25, -1.35, 1.35) * kp.p;
    const armsUp = kp.p > 0.05 || S.phase === 'aim' || S.phase === 'runup';
    const sway = S.phase === 'aim' || S.phase === 'runup' ? Math.sin(clock * 3.2) * 0.06 : 0;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(gx(kp.u + sway), GY + 3, 34, 7, 0, 0, 6.283); ctx.fill();
    drawPerson(gx(kp.u + sway), gy(kp.v) + 3, 0.98, shirt, shorts, tilt, armsUp, false, '#f8fafc');
  }

  function drawShooter() {
    if (S.turn !== 'save' || !S.shooter) return;
    const t = clamp((clock - S.shooter.t0) / 1.05, 0, 1);
    const kicked = S.phase !== 'runup';
    const x = kicked ? 432 : lerp(330, 430, ease(t)), y = kicked ? 600 : lerp(660, 602, ease(t));
    drawPerson(x, y - 60, 1.55, S.opp.c1, S.opp.c2, kicked ? 0.12 : Math.sin(clock * 14) * 0.05, false, true, null);
    // the glance: a hint of where they are looking
    if (S.phase === 'runup' && t > 0.3) {
      ctx.save(); ctx.globalAlpha = Math.min(1, (t - 0.3) * 3) * 0.9;
      ctx.translate(x + S.hint * 34, y - 150); ctx.scale(S.hint, 1);
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.moveTo(-8, -11); ctx.lineTo(10, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawBall(b) {
    ctx.save(); ctx.globalAlpha = b.a;
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(b.x, b.gy, b.r * 1.05, b.r * 0.32, 0, 0, 6.283); ctx.fill();
    ctx.translate(b.x, b.y); ctx.rotate(b.rot);
    const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.1, 0, 0, b.r); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#1e293b';
    const pent = (cx, cy, r) => { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); };
    pent(0, 0, b.r * 0.32);
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566; pent(Math.cos(a) * b.r * 0.78, Math.sin(a) * b.r * 0.78, b.r * 0.22); }
    ctx.restore();
  }

  function drawAimUI() {
    if (S.turn !== 'shoot' || S.phase !== 'aim') return;
    const x = gx(S.aim.u), y = gy(S.aim.v);
    const inFrame = Math.abs(S.aim.u) < 0.96 && S.aim.v < 0.96;
    ctx.strokeStyle = inFrame ? '#facc15' : '#f87171'; ctx.lineWidth = 3;
    const pulse = 15 + Math.sin(clock * 6) * 2;
    ctx.beginPath(); ctx.arc(x, y, pulse, 0, 6.283); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x - 8, y); ctx.moveTo(x + 8, y); ctx.lineTo(x + 24, y); ctx.moveTo(x, y - 24); ctx.lineTo(x, y - 8); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 24); ctx.stroke();
    // dotted path from ball
    ctx.setLineDash([4, 10]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(BALL.x, BALL.y - 20); ctx.quadraticCurveTo((BALL.x + x) / 2, (BALL.y + y) / 2 - 60, x, y); ctx.stroke(); ctx.setLineDash([]);
    // power meter
    const mx = 548, my = 452, mh = 130, mw = 18;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.roundRect(mx - 4, my - 4, mw + 8, mh + 8, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = 'rgba(34,197,94,.55)'; ctx.fillRect(mx, my + mh * (1 - 0.86), mw, mh * (0.86 - 0.55));
    ctx.fillStyle = 'rgba(239,68,68,.55)'; ctx.fillRect(mx, my, mw, mh * 0.12);
    const p = S.charging ? S.power : 0;
    ctx.fillStyle = p > 0.88 ? '#ef4444' : p >= 0.55 ? '#22c55e' : '#facc15';
    ctx.fillRect(mx, my + mh * (1 - p), mw, mh * p);
    ctx.fillStyle = '#fff'; ctx.fillRect(mx - 3, my + mh * (1 - p) - 2, mw + 6, 4);
  }

  function drawDiveHint() {
    if (S.turn !== 'save' || S.dive || !(S.phase === 'runup' || S.phase === 'flight')) return;
    ctx.save(); ctx.globalAlpha = 0.18 + 0.08 * Math.sin(clock * 5);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
    ctx.strokeRect(gx(-1) + 6, gy(1) + 6, GW * 2 - 12, GH - 12);
    ctx.restore();
  }

  function draw() {
    const d = view.dpr, s = view.s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b1a12'; ctx.fillRect(0, 0, cv.width, cv.height);
    const sx = S.shake > 0.3 ? rnd(-S.shake, S.shake) : 0, sy = S.shake > 0.3 ? rnd(-S.shake, S.shake) : 0;
    ctx.setTransform(d * s, 0, 0, d * s, d * (view.ox + sx * s), d * (view.oy + sy * s));
    drawBackground();
    drawGoal(false);
    const b = ballPos();
    const ballBehindKeeper = S.shot && S.shot.kind === 'goal' && clock > S.shot.t1;
    if (ballBehindKeeper) drawBall(b);
    drawKeeper();
    drawGoal(true);
    drawDiveHint();
    drawShooter();
    drawAimUI();
    if (!ballBehindKeeper) drawBall(b);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) { clock += dt; update(); }
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- Confetti ----------
  function confetti() {
    const box = document.getElementById('confetti');
    const colors = ['#facc15', '#22c55e', '#3b82f6', '#ef4444', '#ffffff', S.team.c1, S.team.c2];
    for (let i = 0; i < 140; i++) {
      const el = document.createElement('i');
      el.style.left = rnd(100) + 'vw'; el.style.background = colors[i % colors.length];
      el.style.animationDuration = rnd(2.2, 4.2) + 's'; el.style.animationDelay = rnd(0.8) + 's';
      box.appendChild(el);
    }
    setTimeout(() => { box.innerHTML = ''; }, 5200);
  }

  // ---------- Start ----------
  resetKeeper();
  S.opp = TEAMS[1];
  Portal.init().then(() => {
    // On CrazyGames the saved stats live in their Data Module; pick them up once the SDK is ready.
    try {
      const saved = JSON.parse(Portal.getItem(KEY) || 'null');
      if (saved) {
        Object.assign(store, saved);
        if (S.screen === 'menu') S.team = TEAMS.find((t) => t.name === store.team) || S.team;
        paintTeams(); paintStats(); paintMute(); Sound.setMuted(quiet());
      }
    } catch (e) { /* keep defaults */ }
    Portal.loaded();
  });
  requestAnimationFrame(frame);

  // Test hook (used by the automated test only).
  window.__spot = { S, store, k, decided, resolve, keeperAt, get clock() { return clock; }, oppTarget };
})();
