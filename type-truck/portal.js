// Portal adapter: one small API for the game, whatever site hosts it.
//   Portal.init(), Portal.loaded(), Portal.playStart(), Portal.playStop(),
//   Portal.midgame()  -> Promise<void>     (ad between matches; resolves when done or skipped)
//   Portal.rewarded() -> Promise<boolean>  (ad for a reward; true = give the reward)
//   Portal.celebrate()                      (big moment, e.g. a cup win)
//   Portal.getItem(k) / Portal.setItem(k,v)  (saved data; CrazyGames Data Module when available)
//   Portal.on('audio', (muted) => ...)        (the portal muted/unmuted the game; also Portal.siteMuted)
// window.GAME_PORTAL is set by build.py: 'none' | 'poki' | 'crazygames'.
// Check each portal's current SDK docs before submitting; both change from time to time.
'use strict';
const Portal = (() => {
  const kind = window.GAME_PORTAL || 'none';
  const SRC = {
    poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
    crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  };
  let sdk = null, playing = false;
  const listeners = { pause: [], resume: [], audio: [] };
  const emit = (e, arg) => listeners[e].forEach((f) => { try { f(arg); } catch (err) { console.warn(err); } });
  let siteMuted = false; // the portal's own "mute audio" setting (CrazyGames)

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
      if (kind === 'crazygames') {
        await window.CrazyGames.SDK.init(); sdk = window.CrazyGames.SDK; sdk.game.loadingStart();
        try {
          siteMuted = !!(sdk.game.settings && sdk.game.settings.muteAudio);
          if (siteMuted) emit('audio', true);
          sdk.game.addSettingsChangeListener((st) => { siteMuted = !!(st && st.muteAudio); emit('audio', siteMuted); });
        } catch (e) { /* older SDK: no audio setting */ }
      }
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

  // window.PORTAL_ADS (set by build.py) is false while a portal shows no ads yet, e.g. CrazyGames Basic Launch.
  const adsOn = () => !!sdk && window.PORTAL_ADS !== false;
  async function midgame() {
    if (!adsOn()) return;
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

  // Saved data: CrazyGames' Data Module (follows the player's CrazyGames account), else this browser.
  function getItem(key) {
    try { if (sdk && kind === 'crazygames' && sdk.data) return sdk.data.getItem(key); } catch (e) { /* fall back */ }
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function setItem(key, value) {
    try { if (sdk && kind === 'crazygames' && sdk.data) { sdk.data.setItem(key, value); return; } } catch (e) { /* fall back */ }
    try { localStorage.setItem(key, value); } catch (e) { /* private mode */ }
  }

  function celebrate() {
    if (!sdk) return;
    try { if (kind === 'crazygames') sdk.game.happytime(); } catch (e) { /* ignore */ }
  }

  return {
    kind, init, loaded, playStart, playStop, midgame, rewarded, celebrate, getItem, setItem,
    get hasAds() { return adsOn(); },
    get siteMuted() { return siteMuted; },
    on: (e, f) => listeners[e].push(f),
  };
})();
