// Idle economy shared by every idle game: three stations in a chain.
//   A: producers fill a pile (raw)  ->  B: tap or a helper turns raw into goods  ->  C: tap or a helper sells goods for money.
// Pure functions, so tools/sim.js can run it in Node to tune the pace.
'use strict';
(function (root) {
  const DEF = {
    unitRate: 0.5,   // raw per second per producer
    price0: 1,       // money per good at menu level 0
    goal: 3e8,     // classic goal cost
    expandCosts: [1000, 1.5e4, 2e5, 3e6, 4e7],
  };
  const UP = [
    { id: 'unit', tab: 0, max: 100, cost: (L) => (L === 0 ? 0 : 8 * Math.pow(1.16, L - 1)) },
    { id: 'speed', tab: 0, max: 10, cost: (L) => 60 * Math.pow(2.4, L) },
    { id: 'capA', tab: 0, max: 20, cost: (L) => 20 * Math.pow(2, L) },
    { id: 'tapB', tab: 1, max: 10, cost: (L) => 15 * Math.pow(2.3, L) },
    { id: 'helpB', tab: 1, max: 40, cost: (L) => 50 * Math.pow(1.85, L), helper: true },
    { id: 'capB', tab: 1, max: 20, cost: (L) => 25 * Math.pow(2, L) },
    { id: 'menu', tab: 2, max: 16, cost: (L) => 40 * Math.pow(3.1, L) },
    { id: 'tapC', tab: 2, max: 10, cost: (L) => 15 * Math.pow(2.3, L) },
    { id: 'helpC', tab: 2, max: 40, cost: (L) => 60 * Math.pow(1.85, L), helper: true },
    { id: 'expand', tab: 3, max: 5, cost: null },
    { id: 'goal', tab: 3, max: 1, cost: null },
  ];
  const BY = Object.fromEntries(UP.map((u) => [u.id, u]));
  const MODES = {
    classic: { goalMul: 1, tapMul: 1 },
    hands: { goalMul: 0.0005, tapMul: 2, noHelpers: true },
    tiny: { goalMul: 0.0012, tapMul: 1, capMul: 0.3 },
    endless: { goalMul: 0, tapMul: 1, endless: true },
  };

  const conf = (E) => Object.assign({}, DEF, E || {});
  const L = (S, id) => S.lv[id] || 0;
  const mode = (S) => MODES[S.mode] || MODES.classic;

  function newState(m) {
    return { v: 1, mode: m || 'classic', money: 0, raw: 0, goods: 0, lv: {}, time: 0, earned: 0, taps: 0,
      done: false, doneTime: 0, boostT: 0, boostM: 1, ts: Date.now(), tut: 0, nextGold: 35, seen: {}, q: 0, petCd: 0 };
  }

  function maxOf(S, u) {
    const md = mode(S);
    if (u.helper && md.noHelpers) return 0;
    if (u.id === 'expand') return md.endless ? 10 : u.max;
    if (u.id === 'goal') return md.endless ? 0 : 1;
    return u.max;
  }

  function cost(S, id, E) {
    E = conf(E); const u = BY[id]; const lv = L(S, id);
    if (lv >= maxOf(S, u)) return Infinity;
    if (id === 'expand') return E.expandCosts[lv] || E.expandCosts[E.expandCosts.length - 1] * Math.pow(10, lv - E.expandCosts.length + 1);
    if (id === 'goal') return E.goal * mode(S).goalMul;
    return u.cost(lv);
  }

  // Every producer milestone doubles what the producers make.
  const MILESTONES = [10, 25, 50, 75, 100];
  function milestone(n) { let k = 0; while (k < MILESTONES.length && n >= MILESTONES[k]) k++; return { mult: Math.pow(2, k), next: MILESTONES[k] || null, reached: k }; }
  const helperRate = (lv) => (lv ? lv * Math.pow(1.12, lv) : 0);

  function derive(S, E) {
    E = conf(E); const md = mode(S);
    const ex = L(S, 'expand'), expM = Math.pow(2, ex);
    return {
      expM,
      prod: L(S, 'unit') * E.unitRate * (1 + 0.35 * L(S, 'speed')) * expM * milestone(L(S, 'unit')).mult,
      capA: Math.max(4, Math.round(12 * Math.pow(1.8, L(S, 'capA')) * (1 + ex * 0.5) * (md.capMul || 1))),
      capB: Math.max(4, Math.round(10 * Math.pow(1.8, L(S, 'capB')) * (1 + ex * 0.5) * (md.capMul || 1))),
      batchB: (3 + 3 * L(S, 'tapB')) * (1 + ex) * md.tapMul,
      batchC: (3 + 3 * L(S, 'tapC')) * (1 + ex) * md.tapMul,
      rateB: helperRate(L(S, 'helpB')) * expM,
      rateC: helperRate(L(S, 'helpC')) * expM,
      price: E.price0 * Math.pow(1.75, L(S, "menu")) * (S.boostT > 0 ? S.boostM : 1),
    };
  }

  function earn(S, m) { S.money += m; S.earned += m; return m; }

  // Advance the shop by dt seconds. Returns money earned by helpers.
  function step(S, dt, E) {
    const d = derive(S, E);
    S.raw = Math.min(d.capA, S.raw + d.prod * dt);
    const mv = Math.min(S.raw, d.rateB * dt, Math.max(0, d.capB - S.goods));
    if (mv > 0) { S.raw -= mv; S.goods += mv; }
    let got = 0;
    const sell = Math.min(S.goods, d.rateC * dt);
    if (sell > 0) { S.goods -= sell; got = earn(S, sell * d.price); }
    if (S.boostT > 0) S.boostT = Math.max(0, S.boostT - dt);
    return got;
  }

  // Taps. Each returns how much happened (0 = nothing to do).
  function tapA(S, E) {
    const d = derive(S, E); const add = Math.min(Math.max(1, d.prod * 0.6), d.capA - S.raw);
    if (add <= 0) return 0; S.raw += add; S.taps++; return add;
  }
  function tapB(S, E) {
    const d = derive(S, E); const mv = Math.min(S.raw, d.batchB, Math.max(0, d.capB - S.goods));
    if (mv <= 0) return 0; S.raw -= mv; S.goods += mv; S.taps++; return mv;
  }
  function tapC(S, E) {
    const d = derive(S, E); const n = Math.min(S.goods, d.batchC);
    if (n <= 0) return 0; S.goods -= n; S.taps++; return earn(S, n * d.price);
  }

  function buy(S, id, E) {
    const c = cost(S, id, E);
    if (!(c <= S.money)) return false;
    S.money -= c; S.lv[id] = L(S, id) + 1;
    if (id === 'goal') { S.done = true; S.doneTime = S.time; }
    return true;
  }

  // Money per second the helpers can make right now (the slowest link).
  function income(S, E) {
    const d = derive(S, E);
    const flow = Math.min(d.prod, d.rateB || 0, d.rateC || 0);
    return flow * d.price;
  }

  const api = { DEF, UP, BY, MODES, MILESTONES, milestone, conf, L, newState, maxOf, cost, derive, step, tapA, tapB, tapC, buy, income, helperRate };
  root.IdleEcon = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
