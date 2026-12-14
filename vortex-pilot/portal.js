// Portal adapter for the 3D games: one small API, whatever site hosts them. build.py copies it into each portal build
// and sets window.GAME_PORTAL ('crazygames', 'poki' or 'none') and window.PORTAL_ADS (false during CrazyGames Basic Launch).
'use strict';
window.Portal = (() => {
  const kind = window.GAME_PORTAL || 'none', SRC = { crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js', poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js' };
  let sdk = null, playing = false, siteMuted = false, device = null;
  const listeners = { pause: [], resume: [], audio: [] };
  const emit = (e, a) => listeners[e].forEach((f) => { try { f(a); } catch (err) { console.warn(err); } });
  const quiet = (f) => { try { return f(); } catch (e) { return undefined; } };
  const load = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });

  async function connect() {
    await load(SRC[kind]);
    if (kind === 'poki') { await window.PokiSDK.init(); sdk = window.PokiSDK; return; } // Poki: no mute setting or cloud saves; the browser keeps saves
    const S = window.CrazyGames.SDK;
    await S.init();
    if (S.environment === 'disabled') return;
    sdk = S;
    quiet(() => sdk.game.loadingStart());
    device = quiet(() => sdk.user.systemInfo.device.type) || null; // 'desktop' | 'tablet' | 'mobile'
    siteMuted = !!quiet(() => sdk.game.settings.muteAudio);
    quiet(() => sdk.game.addSettingsChangeListener((st) => { siteMuted = !!st?.muteAudio; emit('audio', siteMuted); }));
  }
  async function init() {
    if (!SRC[kind]) return;
    // never let a blocked or slow SDK keep the player out of the game
    try { await Promise.race([connect(), new Promise((_, rej) => setTimeout(() => rej(new Error('SDK timeout')), 8000))]); } catch (err) { console.warn('Portal SDK unavailable, playing without it.', err); }
  }
  function ad(type) {
    return new Promise((res) => {
      if (!sdk || !window.PORTAL_ADS) return res(false);
      if (kind === 'poki') { // commercialBreak / rewardedBreak call back when the ad starts and resolve when it ends
        let started = false; const st = () => { started = true; emit('pause'); };
        Promise.resolve(type === 'rewarded' ? sdk.rewardedBreak(st) : sdk.commercialBreak(st)).then((ok) => { if (started) emit('resume'); res(type === 'rewarded' ? !!ok : true); }, () => { if (started) emit('resume'); res(false); });
        return;
      }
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
  const data = () => (sdk && kind === 'crazygames' && quiet(() => sdk.data)) || null;
  return {
    kind, init,
    loaded() { if (sdk) quiet(() => (kind === 'poki' ? sdk.gameLoadingFinished() : sdk.game.loadingStop())); },
    playStart() { if (playing) return; playing = true; if (sdk) quiet(() => (kind === 'poki' ? sdk.gameplayStart() : sdk.game.gameplayStart())); },
    playStop() { if (!playing) return; playing = false; if (sdk) quiet(() => (kind === 'poki' ? sdk.gameplayStop() : sdk.game.gameplayStop())); },
    celebrate() { if (sdk && kind === 'crazygames') quiet(() => sdk.game.happytime()); },
    async midgame() { await ad('midgame'); },
    rewarded: () => ad('rewarded'),
    getItem(k) { const d = data(); if (d) try { return d.getItem(k); } catch (e) { /* data module off: use the browser */ } return quiet(() => localStorage.getItem(k)) ?? null; },
    setItem(k, v) { const d = data(); if (d) try { d.setItem(k, v); return; } catch (e) { /* same */ } quiet(() => localStorage.setItem(k, v)); },
    on: (e, f) => listeners[e].push(f),
    get ads() { return !!sdk && !!window.PORTAL_ADS; },
    get siteMuted() { return siteMuted; },
    get device() { return device; },
  };
})();
