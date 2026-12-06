// Portal adapter: one small API for the game, whatever site hosts it.
//   Portal.init(), Portal.loaded(), Portal.playStart(), Portal.playStop(),
//   Portal.midgame()  -> Promise<void>     (ad between matches; resolves when done or skipped)
//   Portal.rewarded() -> Promise<boolean>  (ad for a reward; true = give the reward)
//   Portal.celebrate()                      (big moment, e.g. a cup win)
// window.SPOTKICK_PORTAL is set by build.py: 'none' | 'poki' | 'crazygames'.
// Check each portal's current SDK docs before submitting; both change from time to time.
'use strict';
const Portal = (() => {
  const kind = window.SPOTKICK_PORTAL || 'none';
  const SRC = {
    poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
    crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  };
  let sdk = null, playing = false;
  const listeners = { pause: [], resume: [] };
  const emit = (e) => listeners[e].forEach((f) => { try { f(); } catch (err) { console.warn(err); } });

  function load(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  async function init() {
    if (!SRC[kind]) return;
    try {
      await load(SRC[kind]);
      if (kind === 'poki') { await window.PokiSDK.init(); sdk = window.PokiSDK; }
      if (kind === 'crazygames') { await window.CrazyGames.SDK.init(); sdk = window.CrazyGames.SDK; sdk.game.loadingStart(); }
    } catch (err) { console.warn('Portal SDK unavailable, playing without ads.', err); sdk = null; }
  }

  function loaded() {
    if (!sdk) return;
    try { if (kind === 'poki') sdk.gameLoadingFinished(); else sdk.game.loadingStop(); } catch (e) { /* ignore */ }
  }
  function playStart() {
    if (!sdk || playing) return; playing = true;
    try { if (kind === 'poki') sdk.gameplayStart(); else sdk.game.gameplayStart(); } catch (e) { /* ignore */ }
  }
  function playStop() {
    if (!sdk || !playing) return; playing = false;
    try { if (kind === 'poki') sdk.gameplayStop(); else sdk.game.gameplayStop(); } catch (e) { /* ignore */ }
  }

  function crazyAd(type) {
    return new Promise((res) => {
      let started = false;
      try {
        sdk.ad.requestAd(type, {
          adStarted: () => { started = true; emit('pause'); },
          adFinished: () => { emit('resume'); res(true); },
          adError: () => { if (started) emit('resume'); res(false); },
        });
      } catch (e) { res(false); }
    });
  }

  async function midgame() {
    if (!sdk) return;
    playStop();
    try {
      if (kind === 'poki') { await sdk.commercialBreak(() => emit('pause')); emit('resume'); }
      else await crazyAd('midgame');
    } catch (e) { emit('resume'); }
  }

  async function rewarded() {
    if (!sdk) return true; // no ads here: just give the reward
    playStop();
    try {
      if (kind === 'poki') { const ok = await sdk.rewardedBreak(() => emit('pause')); emit('resume'); return !!ok; }
      return await crazyAd('rewarded');
    } catch (e) { emit('resume'); return false; }
  }

  function celebrate() {
    if (!sdk) return;
    try { if (kind === 'crazygames') sdk.game.happytime(); } catch (e) { /* ignore */ }
  }

  return {
    kind, init, loaded, playStart, playStop, midgame, rewarded, celebrate,
    get hasAds() { return !!sdk; },
    on: (e, f) => listeners[e].push(f),
  };
})();
