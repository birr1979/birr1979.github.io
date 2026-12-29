// Idle shop engine: scene, shop panel, tutorial, modes, saving, sound. Everything themed comes from window.THEME (theme.js).
'use strict';
(() => {
  const T = window.THEME, X = window.IdleEcon, E = X.conf(T.econ);
  const $ = (id) => document.getElementById(id);
  const SW = 180, SH = 200;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  for (const [k, v] of Object.entries(T.colors || {})) document.documentElement.style.setProperty('--' + k, v);

  // ---------- formatting ----------
  const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx'];
  function num(n) {
    if (!isFinite(n)) return '∞';
    if (n < 1000) return n < 10 && n % 1 > 0.05 ? n.toFixed(1) : String(Math.floor(n));
    let i = 0; while (n >= 1000 && i < UNITS.length - 1) { n /= 1000; i++; }
    return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + UNITS[i];
  }
  const money = (n) => (T.curAfter ? num(n) + T.cur : T.cur + num(n));
  const clock = (s) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

  // ---------- saved data ----------
  const KEY = (m) => `${T.id}:run:${m}`, MKEY = `${T.id}:meta`;
  const load = (k) => { try { const s = Portal.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  const save = (k, v) => Portal.setItem(k, JSON.stringify(v));
  let meta = Object.assign({ best: {}, wins: {}, last: 'classic', mute: false, music: true }, load(MKEY) || {});
  const saveMeta = () => save(MKEY, meta);
  // A run is read from its main save, or from the backup written every 30 s if the main one is missing or broken.
  const valid = (r) => r && typeof r === 'object' && Number.isFinite(r.money) && Number.isFinite(r.time) && r.lv && typeof r.lv === 'object';
  function loadRun(m) { const a = load(KEY(m)); if (valid(a)) return a; const b = load(KEY(m) + ':bak'); return valid(b) ? b : null; }

  // ---------- state ----------
  let S = null;                 // current run
  let running = false;          // clock ticks only while playing
  let adPause = false, focusPause = false; // focusPause: player left the tab or clicked outside the game frame (Y8 rule)
  let tab = 0, listKey = '';
  const fx = { pA: -9, pB: -9, pC: -9, sold: -9, petT: -9, gold: null, pops: [], bits: [], coins: [], shake: 0 };
  const recent = [];            // money earned each second, last 10 s
  let bakN = 0, combo = 0, comboT = -9;
  const buzz = (ms) => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (e) { /* not supported */ } };
  let secAcc = 0, secEarn = 0, saveAcc = 0, hintCool = 0, fullFor = 0, fullGoodsFor = 0, now = 0;

  // ---------- sound ----------
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, master = null, musicBus = null, unlocked = false;
  function ensureAudio() {
    if (ac || !AC) return ac;
    try {
      ac = new AC(); master = ac.createGain(); master.gain.value = meta.mute || Portal.siteMuted ? 0 : 0.8; master.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.gain.value = meta.music ? 0.32 : 0; musicBus.connect(master);
    } catch (e) { ac = null; }
    return ac;
  }
  function unlock() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
    if (!ensureAudio()) return;
    if (ac.state !== 'running') ac.resume().catch(() => {});
    if (!unlocked) { unlocked = true; try { const b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050); b.connect(ac.destination); b.start(0); } catch (e) { /* ignore */ } }
  }
  for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) addEventListener(ev, (e) => { if (e.isTrusted) unlock(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ac && unlocked && ac.state !== 'running') ac.resume().catch(() => {}); });
  function setVolumes() {
    if (!ac) return;
    master.gain.setTargetAtTime(meta.mute || Portal.siteMuted || adPause || focusPause ? 0 : 0.8, ac.currentTime, 0.03);
    musicBus.gain.setTargetAtTime(meta.music ? 0.32 : 0, ac.currentTime, 0.05);
  }
  Portal.on('audio', setVolumes);
  function tone(f, d, o) {
    if (!ac || ac.state !== 'running') return;
    o = o || {}; const t0 = ac.currentTime + (o.at || 0);
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = o.type || 'triangle'; osc.frequency.setValueAtTime(f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + d);
    const v = o.vol || 0.2; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    osc.connect(g); g.connect(o.bus || master); osc.start(t0); osc.stop(t0 + d + 0.02);
  }
  let pitchStep = 0, pitchT = 0;
  const SFX = {
    tap(kind) { // rising pitch while you keep tapping
      if (now - pitchT > 0.6) pitchStep = 0; pitchT = now; pitchStep = Math.min(pitchStep + 1, 12);
      const base = kind === 'A' ? 330 : kind === 'B' ? 392 : 523;
      tone(base * Math.pow(2, pitchStep / 24), 0.09, { type: 'square', vol: 0.07 });
    },
    coin() { tone(988, 0.07, { type: 'square', vol: 0.06 }); tone(1319, 0.14, { type: 'square', vol: 0.06, at: 0.06 }); },
    buy() { [523, 659, 784].forEach((f, i) => tone(f, 0.12, { vol: 0.14, at: i * 0.05 })); },
    big() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { vol: 0.16, at: i * 0.07 })); },
    no() { tone(180, 0.15, { type: 'sawtooth', vol: 0.05, to: 120 }); },
    pet() { tone(660, 0.12, { type: 'sine', vol: 0.12 }); tone(880, 0.18, { type: 'sine', vol: 0.12, at: 0.08 }); },
    gold() { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.16, { vol: 0.1, at: i * 0.05, type: 'sine' })); },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, { vol: 0.18, at: i * 0.11 })); },
  };
  // Background music: a gentle looping tune built from the theme's scale.
  const M = Object.assign({ root: 220, scale: [0, 2, 4, 7, 9], bpm: 96, lead: 'triangle', bass: 'sine', seed: 7 }, T.music || {});
  let musicNext = 0, musicBeat = 0; const tune = [];
  (function makeTune() { let r = M.seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 32; i++) tune.push(rnd() < 0.18 ? null : Math.floor(rnd() * M.scale.length) + (rnd() < 0.3 ? M.scale.length : 0)); })();
  function musicTick() {
    if (!ac || ac.state !== 'running' || !meta.music || meta.mute || adPause || focusPause || !running) { if (ac) musicNext = ac.currentTime + 0.1; return; }
    const spb = 60 / M.bpm / 2;
    if (musicNext < ac.currentTime) musicNext = ac.currentTime + 0.05;
    while (musicNext < ac.currentTime + 0.3) {
      const i = musicBeat % 32, n = tune[i], at = musicNext - ac.currentTime;
      if (n !== null) { const oct = Math.floor(n / M.scale.length), f = M.root * 2 * Math.pow(2, (M.scale[n % M.scale.length] + 12 * oct) / 12);
        tone(f, spb * 1.6, { type: M.lead, vol: 0.09, at, bus: musicBus }); }
      if (i % 4 === 0) { const chord = [0, 0, 3, 4][Math.floor(i / 8) % 4]; const f = M.root / 2 * Math.pow(2, M.scale[chord % M.scale.length] / 12);
        tone(f, spb * 3.5, { type: M.bass, vol: 0.14, at, bus: musicBus }); }
      musicNext += spb; musicBeat++;
    }
  }

  // ---------- scene drawing ----------
  const cv = $('scene'), ctx = cv.getContext('2d');
  const lo = document.createElement('canvas'); lo.width = SW; lo.height = SH; const g = lo.getContext('2d');
  // The left and right edge columns of the background only (no people or huts), used to fill wide screens.
  const edgeCv = document.createElement('canvas'); edgeCv.width = 2; edgeCv.height = SH; const eg = edgeCv.getContext('2d'); let snapped = false;
  function snap() { eg.clearRect(0, 0, 2, SH); eg.drawImage(lo, 0, 0, 1, SH, 0, 0, 1, SH); eg.drawImage(lo, SW - 1, 0, 1, SH, 1, 0, 1, SH); snapped = true; }
  let view = { sc: 1, ox: 0, oy: 0, dpr: 1 };
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
    const top = 0; // the scene is drawn to fill; the HUD floats over the sky
    const sc = Math.min(cv.width / SW, (cv.height - top) / SH);
    view = { sc, ox: (cv.width - SW * sc) / 2, oy: top + (cv.height - top - SH * sc) / 2, dpr };
  }
  addEventListener('resize', resize);
  const toScreen = (x, y) => [view.ox + x * view.sc, view.oy + y * view.sc];

  function V() {
    const d = X.derive(S, E);
    return { t: now, S, d, units: X.L(S, 'unit'), helpB: X.L(S, 'helpB'), helpC: X.L(S, 'helpC'), expand: X.L(S, 'expand'), menu: X.L(S, 'menu'),
      tier: T.tiers[Math.min(X.L(S, 'menu'), T.tiers.length - 1)], badges: [], raw: S.raw, goods: S.goods, capA: d.capA, capB: d.capB,
      pA: now - fx.pA, pB: now - fx.pB, pC: now - fx.pC, sold: now - fx.sold, done: S.done, boost: S.boostT > 0, speed: X.L(S, 'speed'), pet: now - fx.petT, petReady: S.petCd <= 0, snap };
  }

  function draw() {
    const v = V();
    g.clearRect(0, 0, SW, SH); snapped = false;
    T.draw(g, v);
    if (fx.gold) T.drawGold(g, fx.gold.x, fx.gold.y, now, fx.gold.ttl);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const ed = T.edge || ['#000', '#000'], gr = ctx.createLinearGradient(0, 0, 0, cv.height);
    gr.addColorStop(0, ed[0]); gr.addColorStop(1, ed[1]); ctx.fillStyle = gr; ctx.fillRect(0, 0, cv.width, cv.height);
    let sx = 0, sy = 0;
    if (fx.shake > 0 && !reduceMotion) { sx = (Math.random() - 0.5) * fx.shake * view.sc; sy = (Math.random() - 0.5) * fx.shake * view.sc; }
    ctx.imageSmoothingEnabled = false;
    { // stretch the scene's outer pixels into any space around it, so wide or tall screens show more sky and street
      const w = SW * view.sc, h = SH * view.sc, ox = view.ox, oy = view.oy;
      const src = snapped ? edgeCv : lo, rx = snapped ? 1 : SW - 1;
      if (ox > 1) { ctx.drawImage(src, 0, 0, 1, SH, 0, oy, ox + 1, h); ctx.drawImage(src, rx, 0, 1, SH, ox + w - 1, oy, cv.width - ox - w + 1, h); }
      if (oy > 1) { ctx.drawImage(lo, 0, 0, SW, 1, ox, 0, w, oy + 1); ctx.drawImage(lo, 0, SH - 1, SW, 1, ox, oy + h - 1, w, cv.height - oy - h + 1); }
    }
    ctx.drawImage(lo, view.ox + sx, view.oy + sy, SW * view.sc, SH * view.sc);
    // pile labels
    const fs = Math.max(11, Math.round(5.2 * view.sc));
    ctx.font = `${Math.round(fs * 1.35 / 10) * 10 || 10}px "PixelUI", ui-rounded, "Trebuchet MS", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    label(T.labels.raw, `${T.names.rawIcon} ${num(Math.floor(S.raw))}/${num(v.capA)}`, S.raw >= v.capA - 0.01);
    label(T.labels.goods, `${T.names.goodsIcon} ${num(Math.floor(S.goods))}/${num(v.capB)}`, S.goods >= v.capB - 0.01);
    for (const b of v.badges) label(b[0], b[1], false);
    // tutorial finger
    const z = tutZone();
    if (z) { const [x, y] = toScreen(z[0] + z[2] / 2, z[1] + z[3] / 2 + Math.sin(now * 6) * 3);
      const fz = Math.round(fs * 2.6); ICONS.draw(ctx, 'finger', x - fz * 0.35, y, fz); }
    // pops and bits
    for (const p of fx.pops) {
      const k = p.t / p.life, [x, y] = toScreen(p.x, p.y - 16 * k);
      ctx.globalAlpha = Math.min(1, 2 - 2 * k); const pf = Math.max(20, Math.round(fs * (p.big ? 1.9 : 1.45) / 10) * 10); ctx.font = `${pf}px "PixelUI", ui-rounded, "Trebuchet MS", system-ui, sans-serif`;
      const [pk, pt] = ICONS.lead(p.text), pw = pk ? pf * 1.15 : 0, tw = pt ? ctx.measureText(pt).width : 0, px0 = x - (pw + tw) / 2;
      if (pk) ICONS.draw(ctx, pk, px0 - (pt ? 0 : 0), y - pf * 0.55, pf * 1.1);
      if (pt) { ctx.lineWidth = Math.max(3, fs / 3.5); ctx.strokeStyle = 'rgba(20,10,30,.85)'; ctx.strokeText(pt, px0 + pw + tw / 2, y); ctx.fillStyle = p.color; ctx.fillText(pt, px0 + pw + tw / 2, y); }
    }
    ctx.globalAlpha = 1;
    for (const b of fx.bits) { ctx.fillStyle = b.c; ctx.fillRect(b.x * view.dpr, b.y * view.dpr, b.s * view.dpr, b.s * view.dpr); }
    for (const c of fx.coins) { if (c.t < 0) continue; const k = Math.min(1, c.t / c.life), e = k * k;
      const x = c.x0 + (c.x1 - c.x0) * e, y = c.y0 + (c.y1 - c.y0) * e - Math.sin(k * Math.PI) * 60 * view.dpr, r = 5 * view.dpr;
      ctx.beginPath(); ctx.arc(x, y, r + view.dpr, 0, 7); ctx.fillStyle = '#a86b00'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#ffd23f'; ctx.fill();
      ctx.fillStyle = '#fff3b0'; ctx.fillRect(x - r / 2, y - r / 2, r / 2, r / 2); }
    function label(pos, text, full) {
      if (full) text += ' FULL';
      const [k, t] = ICONS.lead(text), iz = k ? Math.round(fs * 1.25) : 0, gap = k ? fs * 0.35 : 0;
      const [x, y] = toScreen(pos[0], pos[1]); const tw = ctx.measureText(t).width, w = tw + iz + gap + fs * 1.1, h = fs * 1.6;
      ctx.fillStyle = full ? 'rgba(200,30,50,.92)' : 'rgba(18,11,34,.78)'; roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
      const x0 = x - (tw + iz + gap) / 2; if (k) ICONS.draw(ctx, k, x0, y - iz / 2, iz);
      ctx.fillStyle = '#fff'; ctx.fillText(t, x0 + iz + gap + tw / 2, y + 1);
    }
  }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function pop(x, y, text, color, big) { fx.pops.push({ x: x + (Math.random() - 0.5) * 10, y, text, color: color || '#fff', t: 0, life: big ? 1.4 : 0.9, big }); if (fx.pops.length > 40) fx.pops.shift(); }
  function burst(n, x, y, colors) { // x, y in CSS pixels of the canvas
    if (reduceMotion) return;
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 6;
      fx.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 4, s: 3 + Math.random() * 4, c: colors[i % colors.length], life: 1.2 + Math.random() }); }
  }
  const zoneCss = (z) => { const r = cv.getBoundingClientRect(), [x, y] = toScreen(z[0] + z[2] / 2, z[1] + z[3] / 2); return [x / view.dpr, y / view.dpr, r]; };

  // ---------- input on the scene ----------
  function sceneTap(px, py) {
    if (!running) return;
    const x = (px * view.dpr - view.ox) / view.sc, y = (py * view.dpr - view.oy) / view.sc;
    if (fx.gold && Math.hypot(x - fx.gold.x, y - fx.gold.y) < 16) return catchGold();
    const inZ = (z) => x >= z[0] && x <= z[0] + z[2] && y >= z[1] && y <= z[1] + z[3];
    if (T.pet && inZ(T.pet.zone)) return petIt();
    if (inZ(T.zones.c)) return act('C');
    if (inZ(T.zones.b)) return act('B');
    if (inZ(T.zones.a)) return act('A');
  }
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); sceneTap(e.clientX - r.left, e.clientY - r.top); });
  addEventListener('keydown', (e) => {
    if (e.repeat && !['1', '2', '3'].includes(e.key)) return;
    if (!running) return;
    const k = e.key.toLowerCase();
    if (k === '1' || k === 'a') act('A'); else if (k === '2' || k === 's') act('B'); else if (k === '3' || k === 'd' || k === ' ') { e.preventDefault(); act('C'); }
    else if (k === 'g' && fx.gold) catchGold();
  });

  function act(kind) {
    const z = T.zones[kind.toLowerCase()], cx = z[0] + z[2] / 2, cy = z[1] + 6;
    if (kind === 'A') { const n = X.tapA(S, E); if (!n) { pop(cx, cy, T.names.rawFull || 'Full!', '#ff9aa5'); SFX.no(); return; }
      fx.pA = now; SFX.tap('A'); pop(cx, cy, '+' + num(Math.max(1, Math.round(n))) + ' ' + T.names.rawIcon, '#fff'); }
    if (kind === 'B') { const n = X.tapB(S, E);
      if (!n) { pop(cx, cy, S.raw < 1 ? (T.names.needRaw || 'Nothing to work on') : (T.names.goodsFull || 'Shelf full!'), '#ff9aa5'); SFX.no(); return; }
      fx.pB = now; bumpCombo(); SFX.tap('B'); pop(cx, cy, '+' + num(Math.max(1, Math.round(n))) + ' ' + T.names.goodsIcon, '#fff'); if (S.tut === 1) setTut(2); }
    if (kind === 'C') { const m = X.tapC(S, E);
      if (!m) { pop(cx, cy, T.names.needGoods || 'Nothing to sell', '#ff9aa5'); SFX.no(); return; }
      bumpCombo(); const extra = m * Math.min(combo, 50) * 0.01; S.money += extra; S.earned += extra;
      fx.pC = now; fx.sold = now; secEarn += m + extra; SFX.tap('C'); if (Math.random() < 0.5) SFX.coin(); pop(cx, cy, '+' + money(m + extra), '#ffe066');
      flyCoins(z, Math.min(5, 1 + Math.floor(Math.log10(m + extra + 1))));
      if (S.tut === 2) setTut(3); }
  }

  function bumpCombo() { combo = now - comboT < 0.8 ? combo + 1 : 1; comboT = now; }
  // Coins fly from a station to the money counter.
  function flyCoins(z, n) {
    if (reduceMotion) return;
    const r = cv.getBoundingClientRect(), m = document.querySelector('.pill.money').getBoundingClientRect();
    const [sx, sy] = toScreen(z[0] + z[2] / 2, z[1] + z[3] / 3);
    for (let i = 0; i < n && fx.coins.length < 40; i++) fx.coins.push({ x0: sx + (Math.random() - 0.5) * 30 * view.dpr, y0: sy, x1: (m.left + m.width / 2 - r.left) * view.dpr, y1: (m.top + m.height / 2 - r.top) * view.dpr, t: -i * 0.06, life: 0.6 });
  }
  // ---------- the pet ----------
  function petIt() {
    const z = T.pet.zone; fx.petT = now; SFX.pet(); buzz(10);
    pop(z[0] + z[2] / 2, z[1], '❤️', '#ff6f91');
    if (S.petCd <= 0) { S.petCd = 40; if (!(S.boostT > 0 && S.boostM > 1.5)) { S.boostT = 15; S.boostM = 1.5; } pop(z[0] + z[2] / 2 + 20, z[1] - 6, T.names.petBoost, '#ffe066', true); }
    if (!meta.petted) { meta.petted = 1; saveMeta(); }
  }

  // ---------- golden visitor ----------
  function spawnGold() {
    const r = T.goldArea || [20, 40, 140, 120];
    fx.gold = { x: r[0] + Math.random() * r[2], y: r[1] + Math.random() * r[3], ttl: 9 };
    SFX.gold(); if (S.tut >= 5 && !meta.seenGold) say(T.guide.lines.gold, 5);
  }
  function catchGold() {
    const gx = fx.gold.x, gy = fx.gold.y; fx.gold = null; meta.seenGold = 1; saveMeta();
    const inc = Math.max(rate(), X.income(S, E));
    if (inc > 2 && Math.random() < 0.5) { S.boostT = 25; S.boostM = 3; pop(gx, gy, T.names.boost || 'Rush! ×3 money', '#ffe066', true); }
    else { const m = Math.max(25, inc * 45, S.money * 0.04); X.step(S, 0, E); S.money += m; S.earned += m; secEarn += m; pop(gx, gy, '+' + money(m), '#ffe066', true); holdMoney(m); }
    SFX.big(); buzz(25); const [x, y] = zoneCss([gx, gy, 0, 0]); burst(26, x, y, ['#ffe066', '#fff', '#ffb703']); flyCoins([gx, gy, 0, 0], 10);
    S.nextGold = 50 + Math.random() * 50;
  }

  // ---------- tutorial and guide ----------
  let sayUntil = 0, petHinted = false;
  // "Next stop" card under the upgrade list (wide screens): the next expansion, how close it is, and a few run stats.
  function nextStop() {
    const el = $('next'); if (!S) return;
    const u = X.UP.find((x) => x.id === 'expand'), lv = X.L(S, 'expand'), max = u ? X.maxOf(S, u) : 0;
    if (!u || !max) { el.hidden = true; return; }
    el.hidden = false;
    if (lv < max) {
      const ex = T.expand[Math.min(lv, T.expand.length - 1)], c = X.cost(S, 'expand', E);
      setHTML($('nIc'), ex.icon); $('nName').textContent = ex.name; $('nDesc').textContent = ex.desc;
      $('nFill').style.width = Math.min(100, 100 * S.money / c).toFixed(1) + '%';
      $('nCost').textContent = S.money >= c ? 'Ready to build!' : money(S.money) + ' / ' + money(c); $('nEff').textContent = 'Everything ×2';
      el.classList.toggle('ready', S.money >= c);
    } else {
      setHTML($('nIc'), T.up.goal.icon); $('nName').textContent = T.up.goal.name; $('nDesc').textContent = T.up.expand.doneDesc || 'All built';
      const gc = X.cost(S, 'goal', E); $('nFill').style.width = (S.done ? 100 : Math.min(100, 100 * S.money / gc)).toFixed(1) + '%';
      $('nCost').textContent = S.done ? 'Done!' : money(S.money) + ' / ' + money(gc); $('nEff').textContent = ''; el.classList.toggle('ready', !S.done && S.money >= gc);
    }
    const st = `<div><b>${money(S.earned)}</b>earned</div><div><b>${num(S.taps)}</b>taps</div><div><b>${lv}/${max}</b>${T.up.expand.name.toLowerCase()}</div>`;
    if (el.dataset.st !== st) { el.dataset.st = st; $('nStats').innerHTML = st; }
  }
  function setHTML(el, t) { if (el.dataset.t !== t) { el.dataset.t = t; el.innerHTML = ICONS.html(t); } }
  function say(text, secs) { $('guideTx').innerHTML = ICONS.html(text); $('guide').hidden = false; sayUntil = secs ? now + secs : Infinity; }
  function hush() { $('guide').hidden = true; sayUntil = 0; }
  const fill = (s) => s.replace('{goal}', T.up.goal.name).replace('{cost}', money(X.cost(S, 'goal', E)));
  function setTut(n) {
    S.tut = n; const L = T.guide.lines;
    if (n === 0) { say(L.buyUnit); setTab(0); }
    else if (n === 1) say(L.tapB);
    else if (n === 2) say(L.tapC);
    else if (n === 3) { say(L.upgrade, 9); S.tutT = S.time; }
    else if (n === 4) { if (S.mode === 'endless') say(L.endless, 8); else if (S.mode === 'hands') say(fill(L.hands), 8); else if (S.mode === 'tiny') say(fill(L.tiny), 8); else say(fill(L.goal), 9); }
    else hush();
    listKey = '';
  }
  function tutZone() {
    if (!S || !running) return null;
    if (S.tut === 1 && S.raw >= 1) return T.zones.b;
    if (S.tut === 2 && S.goods >= 1) return T.zones.c;
    if (S.tut >= 5 && now - fx.pC > 8 && now - fx.pB > 8 && X.L(S, 'helpC') === 0 && X.L(S, 'unit') > 0 && S.time > 20) return S.goods >= 1 ? T.zones.c : S.raw >= 1 ? T.zones.b : null;
    return null;
  }
  function tutTick(dt) {
    if (S.tut === 0 && X.L(S, 'unit') > 0) setTut(1);
    if (S.tut === 3 && (S.time - (S.tutT || 0) > 10)) setTut(4);
    if (S.tut === 4 && now > sayUntil) setTut(5);
    if (S.tut < 5) return;
    if (sayUntil && now > sayUntil) hush();
    // context hints: a pile stuck at full
    const d = X.derive(S, E);
    fullFor = S.raw >= d.capA - 0.01 ? fullFor + dt : 0;
    fullGoodsFor = S.goods >= d.capB - 0.01 ? fullGoodsFor + dt : 0;
    hintCool -= dt;
    if (hintCool <= 0 && $('guide').hidden) {
      if (fullFor > 8) { say(T.guide.lines.fullA, 6); hintCool = 50; }
      else if (fullGoodsFor > 8) { say(T.guide.lines.fullB, 6); hintCool = 50; }
    }
  }

  // ---------- shop panel ----------
  const TABS = T.tabs;
  $('tabs').innerHTML = TABS.map((n, i) => `<button class="tab" role="tab" data-t="${i}">${n}<span class="dot"></span></button>`).join('');
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) { setTab(+b.dataset.t); SFX.tap('A'); } });
  $('next').addEventListener('click', () => { const u = X.UP.find((x) => x.id === (X.L(S, 'expand') < X.maxOf(S, X.UP.find((y) => y.id === 'expand')) ? 'expand' : 'goal')); if (u) { setTab(u.tab); SFX.tap('A'); const c = document.querySelector(`.card[data-id=${u.id}]`); if (c) { c.classList.add('hl'); setTimeout(() => c.classList.remove('hl'), 1400); } } });
  function setTab(i) { tab = i; listKey = ''; document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', +b.dataset.t === i)); renderList(); }

  function visible(u) {
    if (X.maxOf(S, u) === 0) return false;
    if (u.id === 'unit' || u.id === 'goal' || u.id === 'expand' || X.L(S, u.id) > 0 || S.seen[u.id]) return true;
    if (S.tut < 3 && u.id !== 'unit') return false;
    const c = X.cost(S, u.id, E); if (S.money >= c * 0.5 || S.earned >= c) { S.seen[u.id] = 1; return true; }
    return false;
  }
  function info(u) {
    const t = T.up[u.id], lv = X.L(S, u.id), d = X.derive(S, E), max = X.maxOf(S, u);
    let name = t.name, icon = t.icon, desc = t.desc, eff = '';
    const nx = Object.assign({}, S, { lv: Object.assign({}, S.lv, { [u.id]: lv + 1 }) }), dn = X.derive(nx, E);
    switch (u.id) {
      case 'unit': { const ms = X.milestone(lv); eff = `${lv} → ${lv + 1}` + (ms.next ? ` · ×2 at ${ms.next}` : ''); break; }
      case 'speed': eff = `${num(d.prod)} → ${num(dn.prod)}/s`; break;
      case 'capA': eff = `${num(d.capA)} → ${num(dn.capA)}`; break;
      case 'capB': eff = `${num(d.capB)} → ${num(dn.capB)}`; break;
      case 'tapB': eff = `${num(d.batchB)} → ${num(dn.batchB)} per tap`; break;
      case 'tapC': eff = `${num(d.batchC)} → ${num(dn.batchC)} per tap`; break;
      case 'helpB': case 'helpC': eff = `${num(u.id === 'helpB' ? d.rateB : d.rateC)} → ${num(u.id === 'helpB' ? dn.rateB : dn.rateC)}/s`; break;
      case 'menu': { const nt = T.tiers[Math.min(lv + 1, T.tiers.length - 1)];
        name = lv >= max ? T.tiers[Math.min(lv, T.tiers.length - 1)] : `${t.name}: ${nt}`; eff = `${money(d.price / (S.boostT > 0 ? S.boostM : 1))} → ${money(dn.price / (S.boostT > 0 ? S.boostM : 1))} each`; break; }
      case 'expand': { const ex = T.expand[Math.min(lv, T.expand.length - 1)];
        if (lv < max) { name = ex.name; icon = ex.icon; desc = ex.desc; } else { name = T.up.expand.name; desc = T.up.expand.doneDesc || 'All built'; }
        eff = lv < max ? 'everything ×2' : ''; break; }
      case 'goal': if (S.done) { desc = T.up.goal.doneDesc; } break;
    }
    return { name, icon, desc, eff, lv, max };
  }
  function renderList() {
    const ups = X.UP.filter((u) => u.tab === tab);
    const vis = ups.filter(visible);
    const key = tab + '|' + vis.map((u) => u.id + X.L(S, u.id)).join(',') + '|' + S.tut + '|' + S.done;
    if (key === listKey) return refreshCards();
    listKey = key;
    let html = '';
    for (const u of vis) {
      const f = info(u);
      html += `<button class="card${u.id === 'goal' ? ' goalc' : ''}" data-id="${u.id}">
        <span class="ic">${ICONS.html(f.icon)}</span>
        <span class="tx"><b>${f.name}${u.id !== 'goal' && f.lv ? `<i>Lv ${f.lv}${f.max < 99 && f.lv >= f.max ? ' · MAX' : ''}</i>` : ''}</b><small>${f.desc}${f.eff ? ` · <em>${f.eff}</em>` : ''}</small></span>
        <span class="cost"></span></button>`;
    }
    if (vis.length < ups.filter((u) => X.maxOf(S, u) > 0).length) html += `<div class="more">${ICONS.html('🔒')} More unlocks as you earn</div>`;
    $('list').innerHTML = html;
    refreshCards();
  }
  function refreshCards() {
    for (const el of $('list').querySelectorAll('.card')) {
      const id = el.dataset.id, c = X.cost(S, id, E), maxed = c === Infinity;
      el.classList.toggle('can', !maxed && S.money >= c);
      el.classList.toggle('max', maxed);
      el.classList.toggle('hl', (S.tut === 0 && id === 'unit') || (S.tut === 3 && S.money >= c && id !== 'unit'));
      const txt = maxed ? (id === 'goal' ? '✔' : 'MAX') : c === 0 ? 'FREE' : money(c);
      const ce = el.querySelector('.cost'); if (ce.dataset.t !== txt) { ce.dataset.t = txt; ce.innerHTML = ICONS.html(txt); }
    }
    // tab dots
    document.querySelectorAll('.tab').forEach((b) => {
      const t = +b.dataset.t; const has = X.UP.some((u) => u.tab === t && visible(u) && X.cost(S, u.id, E) <= S.money);
      b.classList.toggle('has', has && t !== tab);
    });
  }
  // Buying: tap a card; hold it to keep buying.
  let holdTimer = 0, holdId = null;
  function tryBuy(id, quiet) {
    if (!running) return false;
    const before = X.L(S, 'expand'), msBefore = X.milestone(X.L(S, 'unit')).reached;
    if (!X.buy(S, id, E)) { if (!quiet) SFX.no(); return false; }
    if (id === 'unit' && X.milestone(X.L(S, 'unit')).reached > msBefore) {
      const z = T.zones.a; pop(z[0] + z[2] / 2, z[1] + 20, `${X.L(S, 'unit')} ${T.up.unit.short}! ×2`, '#7cffb2', true); SFX.big(); buzz(25);
      const [bx, by] = zoneCss(z); burst(24, bx, by, ['#7cffb2', '#ffe066', '#fff']); }
    if (id === 'goal') { win(); return true; }
    if (id === 'expand' && X.L(S, 'expand') > before) { if (S.tut >= 5) hush(); SFX.big(); fx.shake = 4; const r = cv.getBoundingClientRect(); burst(30, r.width / 2, r.height / 2, ['#ffe066', '#ff6f61', '#5ee08a', '#fff']); }
    else SFX.buy();
    if (S.tut === 3 && id !== 'unit') setTut(4);
    renderList(); save(KEY(S.mode), S);
    return true;
  }
  $('list').addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.card'); if (!el) return;
    holdId = el.dataset.id; tryBuy(holdId);
    clearTimeout(holdTimer);
    const again = (delay) => { holdTimer = setTimeout(() => { if (holdId && tryBuy(holdId, true)) again(Math.max(60, delay * 0.8)); }, delay); };
    if (holdId !== 'goal' && holdId !== 'expand') again(420);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('list').addEventListener(ev, () => { holdId = null; clearTimeout(holdTimer); });
  $('list').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { const el = e.target.closest('.card'); if (el) { e.preventDefault(); tryBuy(el.dataset.id); } } });

  // ---------- next-goal chain: always a small goal in reach ----------
  const QUESTS = [['unit', 3], ['helpB', 1], ['helpC', 1], ['earned', 500], ['unit', 10], ['menu', 2], ['speed', 2], ['earned', 5e3], ['expand', 1],
    ['unit', 25], ['helpC', 5], ['menu', 4], ['earned', 1e5], ['expand', 2], ['unit', 50], ['menu', 6], ['earned', 2e6], ['expand', 3],
    ['unit', 75], ['menu', 9], ['expand', 4], ['unit', 100], ['expand', 5]];
  function quest(i) {
    const md = X.MODES[S.mode], list = QUESTS.filter(([k]) => !(md.noHelpers && (k === 'helpB' || k === 'helpC')));
    return i < list.length ? list[i] : ['earned', 1e8 * Math.pow(10, i - list.length)];
  }
  function questText([k, n]) {
    const u = T.up;
    if (k === 'unit') return `${u.unit.verb} ${n} ${u.unit.short}`;
    if (k === 'helpB' || k === 'helpC') return n === 1 ? `Hire a ${u[k].name}` : `${u[k].name} level ${n}`;
    if (k === 'earned') return `Earn ${money(n)} in total`;
    if (k === 'menu') return `Unlock ${T.tiers[n]}`;
    if (k === 'speed') return `${u.speed.name} level ${n}`;
    if (k === 'expand') return `Build ${T.expand[n - 1].name}`;
    return '';
  }
  const questHave = ([k, n]) => (k === 'earned' ? S.earned : X.L(S, k));
  function questTick() {
    if (S.tut < 3) { $('quest').style.visibility = 'hidden'; return; }
    let q = quest(S.q || 0);
    if (questHave(q) >= q[1]) {
      const reward = Math.max(15, Math.round(Math.max(rate(), X.income(S, E)) * 30 + S.money * 0.02));
      S.money += reward; S.earned += reward; S.q = (S.q || 0) + 1; holdMoney(reward);
      const z = T.zones.b; pop(z[0] + z[2] / 2, z[1] + 30, '🎯 +' + money(reward), '#ffe066', true); SFX.big(); buzz(20); flyCoins(z, 6);
      toast('🎯 Done: ' + questText(q)); q = quest(S.q);
    }
    const have = questHave(q), txt = `🎯 ${questText(q)} · ${q[0] === 'earned' ? money(have) + ' / ' + money(q[1]) : Math.floor(have) + '/' + q[1]} · 🎁`;
    const el = $('quest'); el.style.visibility = 'visible'; if (el.dataset.t !== txt) { el.dataset.t = txt; el.innerHTML = ICONS.html(txt); }
  }

  // ---------- HUD ----------
  // A bonus (gold, quest) is added at once, but the counter waits for the flying coins, then counts up and shows +amount.
  let held = null;
  function holdMoney(m) { held = { m: (held ? held.left() : 0) + m, t0: now, shown: false, left() { const k = Math.min(1, Math.max(0, (now - this.t0 - (reduceMotion ? 0 : 0.9)) / 0.6)); return this.m * (1 - k); } }; }
  function heldTick() {
    if (!held) return;
    if (!held.shown && now - held.t0 >= (reduceMotion ? 0 : 0.9)) {
      held.shown = true; const mp = document.querySelector('.pill.money'), b = document.createElement('span');
      b.className = 'plus'; b.textContent = '+' + money(held.m); mp.appendChild(b); setTimeout(() => b.remove(), 1500);
    }
    const left = held.left(); $('money').textContent = money(Math.max(0, S.money - left)); if (left <= 0) held = null;
  }
  function rate() { return recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0; }
  function hud() {
    if (held) heldTick(); else $('money').textContent = money(S.money);
    nextStop();
    $('rate').textContent = '+' + money(Math.max(rate(), X.income(S, E))) + '/s';
    setHTML($('clock'), (S.mode === 'endless' ? '∞ ' : '⏱ ') + clock(S.done ? S.doneTime : S.time));
    $('boost').hidden = !(S.boostT > 0); if (S.boostT > 0) $('boost').textContent = `×${S.boostM} ${Math.ceil(S.boostT)}s`;
    if (S.mode === 'endless') { $('goalName').textContent = T.names.endlessGoal || 'Endless shop'; $('goalCost').textContent = money(S.earned) + ' earned'; $('goalFill').style.width = '100%'; }
    else { const gc = X.cost(S, 'goal', E) === Infinity ? E.goal * X.MODES[S.mode].goalMul : X.cost(S, 'goal', E);
      setHTML($('goalName'), ({ hands: '✋ ', tiny: '📦 ' }[S.mode] || '🏁 ') + T.up.goal.name); const inc = Math.max(rate(), X.income(S, E)), eta = inc > 0 ? (gc - S.money) / inc : Infinity;
      $('goalCost').textContent = S.done ? 'Done!' : money(S.money) + ' / ' + money(gc) + (eta < 36000 && eta > 0 ? ' · ~' + clock(eta) : '');
      $('goalFill').style.width = (S.done ? 100 : Math.min(100, (S.money / gc) * 100)) + '%'; }
  }

  // ---------- modes, menu, end ----------
  const MODE_INFO = () => [
    { id: 'classic', name: T.modes.classic, sub: `Reach ${T.up.goal.name} as fast as you can` },
    { id: 'hands', name: T.modes.hands, sub: 'No helpers. Every tap is yours' },
    { id: 'tiny', name: T.modes.tiny, sub: 'Tiny storage. Plan every upgrade' },
    { id: 'endless', name: T.modes.endless, sub: 'No finish line, bigger expansions' },
  ];
  function openMenu() {
    if (S) { save(KEY(S.mode), S); }
    running = false; Portal.playStop();
    $('mLogo').innerHTML = ICONS.html(T.logo); $('mTitle').textContent = T.title; $('mSub').textContent = T.tagline;
    $('modes').innerHTML = MODE_INFO().map((m) => {
      const run = loadRun(m.id), best = meta.best[m.id];
      const label = run && !run.done && run.time > 5 ? `Continue · ${clock(run.time)}` : run && run.done ? 'New run' : 'Start';
      return `<button class="btn${m.id === (S ? S.mode : 'classic') ? ' main' : ''}" data-m="${m.id}">${m.name}: ${label}<small>${m.sub}${best ? ` · best ${clock(best)}` : ''}</small></button>`
        + (run && run.time > 5 && !run.done ? `<button class="btn ghost" data-new="${m.id}">Start ${m.name} over</button>` : '')
        + (run && run.done ? `<button class="btn ghost" data-keep="${m.id}">Visit your finished ${T.up.goal.name}</button>` : '');
    }).join('') + (S ? '<button class="btn ghost" data-close="1">Back</button>' : '');
    $('menu').hidden = false;
  }
  $('modes').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.close) { $('menu').hidden = true; resume(); return; }
    if (b.dataset.new) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to reset this shop'; return; } startMode(b.dataset.new, true); return; }
    if (b.dataset.keep) { startMode(b.dataset.keep, false, true); return; }
    startMode(b.dataset.m, false);
  });
  async function startMode(m, fresh, keep) {
    $('menu').hidden = true; $('end').hidden = true;
    if (S) save(KEY(S.mode), S);
    const old = fresh ? null : loadRun(m);
    if (fresh || !old || (old.done && !keep)) { if (S && S.time > 60) await Portal.midgame(); S = X.newState(m); save(KEY(m), S); }
    else S = Object.assign(X.newState(m), old);
    meta.last = m; saveMeta(); recent.length = 0; held = null; fx.gold = null; fx.pops = []; listKey = '';
    hush(); setTab(0);
    if (S.tut < 5) setTut(S.tut); else if (!fresh && old) welcomeBack(old);
    resume();
  }
  function resume() { if (!$('menu').hidden || !$('end').hidden || !$('away').hidden) return; running = true; S.ts = Date.now(); Portal.playStart(); }

  function win() {
    hush(); running = false; Portal.playStop(); Portal.celebrate(); SFX.win(); save(KEY(S.mode), S);
    const r = cv.getBoundingClientRect(); for (let i = 0; i < 4; i++) burst(40, r.width * (0.2 + i * 0.2), r.height * 0.4, ['#ffe066', '#ff6f61', '#5ee08a', '#7cc7ff', '#fff']);
    const prev = meta.best[S.mode], t = S.doneTime, isBest = !prev || t < prev;
    if (isBest) meta.best[S.mode] = t; meta.wins[S.mode] = (meta.wins[S.mode] || 0) + 1; saveMeta();
    setTimeout(() => {
      $('eTitle').textContent = T.endTitle;
      $('eSub').innerHTML = `${T.modes[S.mode]} finished in <b>${clock(t)}</b>${isBest ? ' <span class="newbest">New best!</span>' : ` · best ${clock(prev)}`}`;
      $('eStats').innerHTML = `<div><b>${clock(t)}</b>time</div><div><b>${money(S.earned)}</b>earned</div><div><b>${num(S.taps)}</b>taps</div><div><b>${X.L(S, 'unit')}</b>${T.up.unit.short}</div>`;
      $('end').hidden = false;
    }, 1400);
  }
  $('eAgain').onclick = () => startMode(S.mode, true);
  $('eMenu').onclick = () => { $('end').hidden = true; openMenu(); };
  $('eKeep').onclick = () => { $('end').hidden = true; resume(); };
  $('eShare').onclick = async () => {
    const text = `I finished ${T.title} (${T.modes[S.mode]}) in ${clock(S.doneTime)}. Can you beat it?`;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { return; }
    try { await navigator.clipboard.writeText(text); toast('Copied: ' + text); } catch (e) { toast(text); }
  };

  // Away earnings: helpers keep working (half speed, up to 2 hours). The run clock does not move.
  let awayGain = 0;
  function welcomeBack(old) {
    const away = Math.min(7200, (Date.now() - (old.ts || Date.now())) / 1000);
    if (away < 30) return;
    const before = S.earned; for (let i = 0; i < away; i += 1) X.step(S, 1, E);
    const gained = S.earned - before;
    if (gained <= 0) return;
    awayGain = gained / 2; S.money -= awayGain; S.earned -= awayGain;
    $('aIcon').innerHTML = ICONS.html(T.logo);
    $('aSub').innerHTML = `${T.guide.lines.away} <b>${money(awayGain)}</b> in ${clock(away)}.`;
    $('aDouble').hidden = !Portal.hasAds;
    $('away').hidden = false;
  }
  $('aOk').onclick = () => { $('away').hidden = true; SFX.coin(); resume(); };
  $('aDouble').onclick = async () => { const ok = await Portal.rewarded(); if (ok) { S.money += awayGain; S.earned += awayGain; toast('Doubled! +' + money(awayGain)); } $('away').hidden = true; resume(); };

  function toast(t) { const el = $('toast'); el.innerHTML = ICONS.html(t); el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { el.hidden = true; }, 2600); }

  // ---------- buttons ----------
  const icons = () => { $('muteBtn').innerHTML = ICONS.html(meta.mute ? '🔇' : '🔊'); $('musicBtn').classList.toggle('off', !meta.music || meta.mute); };
  $('muteBtn').onclick = () => { meta.mute = !meta.mute; saveMeta(); icons(); unlock(); setVolumes(); };
  $('musicBtn').onclick = () => { meta.music = !meta.music; saveMeta(); icons(); unlock(); setVolumes(); };
  $('menuBtn').onclick = () => openMenu();
  Portal.on('pause', () => { adPause = true; setVolumes(); });
  Portal.on('resume', () => { adPause = false; setVolumes(); });
  const persist = () => { if (S) { S.ts = Date.now(); save(KEY(S.mode), S); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); } else if (S && running) { const old = loadRun(S.mode); if (old && (Date.now() - old.ts) / 1000 > 30) { running = false; welcomeBack(old); if ($('away').hidden) resume(); } } });
  addEventListener('pagehide', persist);
  const setFocusPause = (p) => { if (focusPause === p) return; focusPause = p; if (ac) setVolumes(); if (p) persist(); };
  addEventListener('blur', () => setFocusPause(true));
  addEventListener('focus', () => setFocusPause(false));
  document.addEventListener('visibilitychange', () => setFocusPause(document.hidden));
  addEventListener('pointerdown', () => setFocusPause(false), true);

  // ---------- main loop ----------
  let last = performance.now();
  function frame(ts) {
    const dt = Math.min(0.1, (ts - last) / 1000); last = ts; now += dt;
    if (running && !adPause && !focusPause && S) {
      S.time += dt; if (S.petCd > 0) S.petCd -= dt;
      const got = X.step(S, dt, E); secEarn += got;
      if (got > 0 && now - fx.sold > 0.35) { fx.sold = now; const z = T.zones.c; if (Math.random() < 0.35) pop(z[0] + z[2] * 0.7, z[1] + 4, '+' + money(got * 6), '#ffe066'); }
      secAcc += dt; if (secAcc >= 1) { secAcc -= 1; recent.push(secEarn); secEarn = 0; if (recent.length > 10) recent.shift(); }
      saveAcc += dt; if (saveAcc > 3) { saveAcc = 0; S.ts = Date.now(); save(KEY(S.mode), S); if (++bakN % 10 === 0) save(KEY(S.mode) + ':bak', S); }
      if (S.tut >= 5) { S.nextGold -= dt; if (S.nextGold <= 0 && !fx.gold) spawnGold(); }
      if (fx.gold) { fx.gold.ttl -= dt; if (fx.gold.ttl <= 0) { fx.gold = null; S.nextGold = 40 + Math.random() * 40; } }
      tutTick(dt);
      if (Math.floor(now * 5) !== Math.floor((now - dt) * 5)) { hud(); renderList(); questTick(); }
      if (S.tut >= 5 && T.pet && !meta.petted && !petHinted && S.time > 75 && $('guide').hidden) { petHinted = true; say(T.guide.lines.pet, 6); }
    }
    for (const p of fx.pops) p.t += dt; fx.pops = fx.pops.filter((p) => p.t < p.life);
    for (const b of fx.bits) { b.x += b.vx; b.y += b.vy; b.vy += 0.35; b.life -= dt; } fx.bits = fx.bits.filter((b) => b.life > 0);
    if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * 10);
    if (held && S) heldTick();
    let landed = false; for (const c of fx.coins) { c.t += dt; if (c.t >= c.life) landed = true; } fx.coins = fx.coins.filter((c) => c.t < c.life);
    if (landed) { const mp = document.querySelector('.pill.money'); mp.classList.remove('bump'); void mp.offsetWidth; mp.classList.add('bump'); }
    const showCombo = combo >= 5 && now - comboT < 0.8, ce = $('combo');
    if (ce.hidden === showCombo) ce.hidden = !showCombo; if (showCombo) { const t = '🔥 ×' + combo + ' +' + Math.min(combo, 50) + '%'; setHTML(ce, t); }
    musicTick();
    if (S) draw();
    requestAnimationFrame(frame);
  }

  // ---------- boot: straight into the shop ----------
  (async function boot() {
    resize(); icons(); $('guideAv').innerHTML = ICONS.html(T.guide.icon); for (const el of document.querySelectorAll('#musicBtn, #menuBtn, .logo.big')) if (!el.id || el.id !== 'aIcon') el.innerHTML = ICONS.html(el.textContent);
    await Portal.init();
    meta = Object.assign(meta, load(MKEY) || {}); icons();
    Portal.loaded();
    const m = meta.last || 'classic';
    const old = loadRun(m);
    if (old) { S = Object.assign(X.newState(m), old); setTab(0); if (S.tut < 5) setTut(S.tut); welcomeBack(old); }
    else { S = X.newState('classic'); setTab(0); setTut(0); }
    hud(); renderList(); resume();
    requestAnimationFrame((t) => { last = t; frame(t); });
  })();

  // Test hook
  window.__idle = { get S() { return S; }, get gold() { return fx.gold; }, X, E, act, buy: tryBuy, openMenu, startMode, spawnGold, catchGold, setTab, get running() { return running; }, win, money, clock,
    step(sec) { for (let i = 0; i < sec * 20; i++) X.step(S, 0.05, E); S.time += sec; } };
})();
