// Pixel-art icons that match the scene. They replace emoji everywhere in the UI, so the panel, HUD and pop-ups
// share one look with the game world (emoji look different on every device and clash with pixel art).
// Each icon is 12x12; '.' is clear. ICONS.html(text) swaps any known emoji in a string for an <img>.
'use strict';
window.ICONS = (() => {
  const PAL = {
    k: '#1b1b1b', t: '#2b2140', w: '#ffffff', s: '#d6d3e6', S: '#8a849f', y: '#ffd23f', Y: '#b07a00', l: '#fff1a8',
    r: '#e63946', R: '#9d1d2a', o: '#ff8c2a', g: '#5ec96a', G: '#2f7d3e', h: '#b5f0a0', b: '#4ea8de', B: '#23577a', c: '#a8e6ff',
    m: '#b388eb', M: '#5a3d8a', n: '#a0522d', N: '#5b3a1e', q: '#d9a066', Q: '#8f5a2b', p: '#f1c27d', P: '#8d5524',
  };
  const S = {
    chef: ['...wwwwww...', '..wwwwwwww..', '..wwwwwwww..', '...wwwwww...', '...ssssss...', '..NppppppN..', '..pkppppkp..', '..pppppppp..', '...pprrpp...', '..wwwwwwww..', '.wwwwrwwwww.', '.wwwwwwwwww.'],
    chef2: ['...wwwwww...', '..wwwwwwww..', '..wwwwwwww..', '...wwwwww...', '...ssssss...', '..NPPPPPPN..', '..PkPPPPkP..', '..PPPPPPPP..', '...PPrrPP...', '..wwwwwwww..', '.wwwwrwwwww.', '.wwwwwwwwww.'],
    knife: ['..........s.', '.........ss.', '........sws.', '.......sws..', '......sws...', '.....sws....', '....sss.....', '...Ns.......', '..NnN.......', '.NnN........', 'NnN.........', 'NN..........'],
    box: ['............', '............', '.QQQQQQQQQQ.', '.QqqqllqqqQ.', '.QQQQllQQQQ.', '.QqqqllqqqQ.', '.QqqqqqqqqQ.', '.QqqqqqqqqQ.', '.QqqqqqqqqQ.', '.QqqqqqqqqQ.', '.QQQQQQQQQQ.', '............'],
    pan: ['............', '...kkkkkk...', '..kSSSSSSk..', '.kSSwwwwSSk.', '.kSwwyywwSk.', '.kSwwyywwSk.', '.kSSwwwwSSk.', '..kSSSSSSk..', '...kkkkkkNN.', '.........NNN', '..........NN', '............'],
    serve: ['............', '.....SS.....', '....wwww....', '..wwwwwwww..', '.wwwwwwwwsS.', '.wwwwwwwssS.', '.wwwwwwsssS.', 'SSSSSSSSSSSS', '.SSSSSSSSSS.', '............', '............', '............'],
    clip: ['....SSSS....', '..nnSkkSnn..', '..nwwwwwwn..', '..nwkkkkwn..', '..nwwwwwwn..', '..nwkkkwwn..', '..nwwwwwwn..', '..nwkkkkwn..', '..nwwwwwwn..', '..nwkkwwwn..', '..nwwwwwwn..', '..nnnnnnnn..'],
    bell: ['............', '.....kk.....', '....yyyy....', '...yllyyy...', '..yllyyyyy..', '..ylyyyyyY..', '..yyyyyyyY..', '.yyyyyyyyyY.', 'SSSSSSSSSSSS', 'SkkkkkkkkkkS', '............', '............'],
    receipt: ['..wwwwwwww..', '..wkkkkkkw..', '..wwwwwwww..', '..wkkkwwww..', '..wwwwwwww..', '..wkkkkkww..', '..wwwwwwww..', '..wkkwwkkw..', '..wwwwwwww..', '..wwwwwwww..', '..w.ww.ww.w.', '............'],
    truck: ['............', '............', 'yyyyyyyyy...', 'yrwrwrwry...', 'ytttttttyy..', 'ytttttttycy.', 'yyyyyyyyyccy', 'rrrrrrrrryyy', 'yyyyyyyyyyyy', 'ykkyyyyykkyy', '.kSk....kSk.', '..k......k..'],
    hq: ['.....y......', '.....yy.....', '..bbbbbbbb..', '..bcbbcbbc..', '..bbbbbbbb..', '..bcbbcbbc..', '..bbbbbbbb..', '..bcbbcbbc..', '..bbbbbbbb..', '..bbbnnbbb..', '..bbbnnbbb..', 'kkkkkkkkkkkk'],
    tent: ['.....r......', '.....rr.....', '.....k......', '....rwr.....', '...rwrwr....', '..rwrwrwr...', '.rwrwrwrwr..', 'rwrwrwrwrwr.', '.wwwwwwwww..', '.wrwtttwrw..', '.wrwtttwrw..', '.wwwtttwww..'],
    ferris: ['....bbbb....', '..bb.SS.bb..', '.b..S..S..b.', '.b.S....S.b.', 'b..S.yy.S..b', 'bSSSyyyySSSb', 'b..S.yy.S..b', '.b.S....S.b.', '.b..S..S..b.', '..bb.SS.bb..', '...nb..bn...', '..nn....nn..'],
    city: ['........SS..', '.bb.....SS..', '.bb..mm.SS..', '.bc..mm.Sc..', '.bb..mc.SS.b', 'bbc.bmm.Scbb', 'bbbbbmmmSSbc', 'bcbcbmcmScbb', 'bbbbbmmmSSbb', 'bcbcbmcmScbc', 'bbbbbmmmSSbb', 'kkkkkkkkkkkk'],
    globe: ['....bbbb....', '..bbggbbbb..', '.bggggbbggb.', '.bgggbbbggb.', 'bbbggbbbbggb', 'bbbbgbbbbbgb', 'bbbbbbggbbbb', 'bbbbbbgggbbb', '.bbbbbgggbb.', '.bbbbbbggbb.', '..bbbbbbbb..', '....bbbb....'],
    plane: ['............', '....ss......', '.....ss.....', '......ss....', 's....wwws...', 'wwwwwwwwwwwb', 'swwwwwwwwwbb', 's....wwws...', '......ss....', '.....ss.....', '....ss......', '............'],
    stadium: ['............', '..r......r..', '.SSSSSSSSSS.', 'SwwwwwwwwwwS', 'SwGgGgGgGgwS', 'SwgGgGgGgGwS', 'SwGgGgGgGgwS', 'SwwwwwwwwwwS', 'SSSSSSSSSSSS', 'SbSbSbSbSbSS', 'SSSSSSSSSSSS', '............'],
    ship: ['............', '.....rr.....', '.....rr.....', '...wwwwww...', '...wcwcww...', '.wwwwwwwwww.', '.wcwcwcwcww.', 'rrrrrrrrrrrr', '.tttttttttt.', '..tttttttt..', 'bcbbbcbbbcbb', 'bbbbbbbbbbbb'],
    moon: ['....llll....', '...lll......', '..lll.......', '.llll.......', '.lll......w.', '.lll.......', '.lll........', '.llll.......', '..llll....l.', '..lllll.lll.', '...llllll...', '....llll....'],
    galaxy: ['............', '...mmmm.....', '..m....m..w.', '.m..mmm.m...', '.m.m..wm.m..', '.m.m.lw.m.m.', '.m..mm..m.m.', '..m....m..m.', 'w..mmmm..m..', '........m...', '....mmmm....', '............'],
    sparkle: ['.....y......', '.....y......', '....yly.....', '..yyylyyy...', '....yly...w.', '.....y...www', '.....y....w.', '..w.........', '.www....y...', '..w....yly..', '........y...', '............'],
    lettuce: ['............', '...gGg......', '..ghgggG....', '.gGgghggg...', '.ggGgggGgg..', '..gghgGgggg.', '..gGggghggG.', '...gggghgg..', '....gGgggg..', '.....hhh....', '............', '............'],
    burger: ['............', '...oooooo...', '..olollooo..', '.oooooooooo.', '.gggggggggg.', '.rrrrrrrrrr.', '.NNNNNNNNNN.', '.yyyyyyyyyy.', '.oooooooooo.', '..oooooooo..', '............', '............'],
    inf: ['............', '............', '............', '..yy....yy..', '.y..y..y..y.', 'y....yy....y', 'y....yy....y', '.y..y..y..y.', '..yy....yy..', '............', '............', '............'],
    cherry: ['........G...', '.......G....', '......GG....', '.....G..G...', '....G....G..', '...G.....G..', '.rrr....rrr.', 'rrwrr..rrwrr', 'rrrrr..rrrrr', 'rrrrR..rrrrR', '.RRR....RRR.', '............'],
    coffee: ['....s..s....', '.....s..s...', '....s..s....', '............', '.wwwwwwwww..', '.wNNNNNNNwww', '.wwwwwwwww.w', '.wwwwwwwww.w', '.wwwwwwwwwww', '..wwwwwww...', '...wwwww....', 'SSSSSSSSSSS.'],
    sprout: ['............', '..gg....gg..', '.gggg..gggg.', '.gGggggggGg.', '..gGggggGg..', '....gGGg....', '.....gg.....', '.....gg.....', '.....gg.....', '...nnnnnn...', '..nNNNNNNn..', '...nnnnnn...'],
    drop: ['.....b......', '.....b......', '....bbb.....', '....bbb.....', '...bcbbb....', '...cbbbb....', '..bcbbbbb...', '..bcbbbbb...', '..bbbbbbB...', '...bbbbB....', '....BBB.....', '............'],
    basket: ['............', '...nnnnnn...', '..n......n..', '..n......n..', 'QQQQQQQQQQQQ', 'QqNqNqNqNqNQ', '.qNqNqNqNqN.', '.NqNqNqNqNq.', '.qNqNqNqNqN.', '..QQQQQQQQ..', '............', '............'],
    fire: ['.....r......', '....rr...r..', '....rro..rr.', '...rroo.rrr.', '..rrooo.rro.', '..rrooyoroo.', '.rroooyyooor', '.rrooyyyyoor', '.rrooyllyoor', '..rroyllyor.', '...rroyyor..', '....rrrrr...'],
    wood: ['............', '............', '..nnnnnnnn..', '.nNNNNNNNNq.', 'nNNNNNNNNqQq', 'nnnnnnnnnqqq', 'NNNNNNNNNqQq', 'nnnnnnnnnnq.', '.nnnnnnnnn..', '............', '............', '............'],
    bean: ['............', '....NNNN....', '...NnnnnN...', '..NnnNnnnN..', '..NnnnNnnN..', '..NnnnNnnN..', '..NnnnNnnN..', '..NnnNnnnN..', '...NnnnnN...', '....NNNN....', '............', '............'],
    jebena: ['.....NN.....', '....NnnN....', '.....nn.....', '.....nn....N', '.....nn...N.', '....nnnn.N..', '...nnnnnnN..', '..nnnnnnnN.N', '..nqnnnnnnN.', '..nqnnnnnn..', '...nnnnnn...', '....NNNN....'],
    host: ['....gggg....', '...gggggg...', '..ggPPPPgg..', '..gPkPPkPg..', '..gPPPPPPg..', '..ggPrrPgg..', '...gggggg...', '..wwwwwwww..', '.wwgwwwwgww.', '.wwwwwwwwww.', '.wwgwwwwgww.', '.wwwwwwwwww.'],
    mountain: ['............', '............', '.....S......', '....SwS.....', '...SwwSS....', '...SSSSS..S.', '..SSSSSSSSSS', '.SSSSSSSSSSS', '.SSSGSSSSSGS', 'SSSGGGSSSGGG', 'SSGGGGGSGGGG', 'GGGGGGGGGGGG'],
    house: ['............', '.....rr.....', '....rrrr....', '...rrrrrr...', '..rrrrrrrr..', '.rrrrrrrrrr.', '..wwwwwwww..', '..wcwwnnww..', '..wwwwnnww..', '..wwwwnnww..', 'gggggggggggg', 'GGGGGGGGGGGG'],
    party: ['..m....y..r.', '.......y....', '...b........', '..........g.', '.....yy.....', '....yrry.m..', '...yrryy....', '..yrryy.....', '.yrryy......', 'yrryy.......', 'yyy.........', '............'],
    museum: ['.....SS.....', '...SSSSSS...', '.SSSSSSSSSS.', 'SSSSSSSSSSSS', '.w.w.ww.w.w.', '.w.w.ww.w.w.', '.w.w.ww.w.w.', '.w.w.ww.w.w.', 'SSSSSSSSSSSS', 'wwwwwwwwwwww', '............', '............'],
    tree: ['...gggg.....', '..gggggGg...', '.ggGggggggg.', '.gggggGgggg.', 'ggGgggggGggg', 'ggggggggggGg', '.gggGgggggg.', '..ggggggggg.', '....nnnn....', '.....nn.....', '.....nn.....', '...NNNNNN...'],
    target: ['....rrrr....', '..rrwwwwrr..', '.rwwrrrrwwr.', '.rwrrwwrrwr.', 'rwrwwrrwwrwr', 'rwrwrkkrwrwr', 'rwrwrkkrwrwr', 'rwrwwrrwwrwr', '.rwrrwwrrwr.', '.rwwrrrrwwr.', '..rrwwwwrr..', '....rrrr....'],
    gift: ['...y....y...', '....y..y....', '.....yy.....', '.mmmmyymmmm.', '.mmmmyymmmm.', '.yyyyyyyyyy.', '..mmmyymmm..', '..mmmyymmm..', '..mmmyymmm..', '..mmmyymmm..', '..MMMyyMMM..', '............'],
    timer: ['....SSSS....', '.....SS..S..', '...wwwwww...', '..wwwwkwww..', '.wwwwwkwwww.', '.wwwwwkwwww.', '.wwwwwkkkww.', '.wwwwwwwwww.', '.wwwwwwwwww.', '..wwwwwwww..', '...wwwwww...', '............'],
    hand: ['............', '...p.p.p....', '..pp.p.pp...', '..pp.p.pp.p.', '..pppppppp.p', '..pppppppppp', '..ppppppppp.', '..ppppppppp.', '...pppppp...', '...pppppp...', '............', '............'],
    flag: ['Skwkwkwkw...', 'Swkwkwkwk...', 'Skwkwkwkw...', 'Swkwkwkwk...', 'Skwkwkwkw...', 'S...........', 'S...........', 'S...........', 'S...........', 'S...........', 'S...........', 'S...........'],
    lock: ['............', '....SSSS....', '...S....S...', '...S....S...', '...S....S...', '..yyyyyyyy..', '..yyyyyyyy..', '..yyykkyyy..', '..yyykkyyy..', '..yyyyyyyy..', '..YYYYYYYY..', '............'],
    check: ['............', '..........g.', '.........gg.', '........gg..', '.......gg...', 'g.....gg....', 'gg...gg.....', '.gg.gg......', '..ggg.......', '...g........', '............', '............'],
    heart: ['............', '.rrr...rrr..', 'rrwrr.rrrrr.', 'rwrrrrrrrrr.', 'rrrrrrrrrrr.', 'rrrrrrrrrrr.', '.rrrrrrrrr..', '..rrrrrrr...', '...rrrrr....', '....rrr.....', '.....r......', '............'],
    finger: ['....kk......', '...kwwk.....', '...kwwk.....', '...kwwk.....', '...kwwkkk...', '...kwwkwwkk.', '.kkkwwkwwkwk', 'kwwkwwwwwwwk', 'kwwwwwwwwwwk', '.kwwwwwwwwk.', '..kwwwwwwk..', '...kkkkkk...'],
    trophy: ['............', '..yyyyyyyy..', 'yyylyyyyyyyy', 'y.ylyyyyyy.y', 'y.ylyyyyyy.y', '.yylyyyyyyy.', '...yyyyyy...', '.....yy.....', '.....yy.....', '....YYYY....', '...NNNNNN...', '...NNNNNN...'],
    sound: ['............', '....w.......', '...ww...w...', '..www..w.w..', 'wwwww...w.w.', 'wwwww.w.w.w.', 'wwwww.w.w.w.', 'wwwww...w.w.', '..www..w.w..', '...ww...w...', '....w.......', '............'],
    mute: ['............', '....w.......', '...ww.......', '..www.......', 'wwwww.r...r.', 'wwwww..r.r..', 'wwwww...r...', 'wwwww..r.r..', '..www.r...r.', '...ww.......', '....w.......', '............'],
    note: ['............', '....wwwwwww.', '....wwwwwww.', '....w.....w.', '....w.....w.', '....w.....w.', '....w.....w.', '..www...www.', '.wwww..wwww.', '.wwww..wwww.', '..ww....ww..', '............'],
    menu: ['............', '............', '.wwwwwwwwww.', '.wwwwwwwwww.', '............', '.wwwwwwwwww.', '.wwwwwwwwww.', '............', '.wwwwwwwwww.', '.wwwwwwwwww.', '............', '............'],
  };
  const ALIAS = {
    '🧑‍🍳': 'chef', '🧑🏽‍🍳': 'chef2', '🧑🏾‍🍳': 'chef2', '🔪': 'knife', '📦': 'box', '🍳': 'pan', '🍽': 'serve', '📋': 'clip', '🛎': 'bell', '🧾': 'receipt',
    '🚚': 'truck', '🏢': 'hq', '🎪': 'tent', '🎡': 'ferris', '🏙': 'city', '🏘': 'city', '🌎': 'globe', '🌍': 'globe', '✈': 'plane', '🏟': 'stadium',
    '🛳': 'ship', '🚢': 'ship', '🌙': 'moon', '🌌': 'galaxy', '✨': 'sparkle', '🥬': 'lettuce', '🍔': 'burger', '♾': 'inf', '∞': 'inf', '🍒': 'cherry',
    '☕': 'coffee', '🌱': 'sprout', '💧': 'drop', '💦': 'drop', '🧺': 'basket', '🔥': 'fire', '🪵': 'wood', '🫘': 'bean', '🫖': 'jebena', '🧕🏾': 'host',
    '⛰': 'mountain', '🏡': 'house', '🎉': 'party', '🏛': 'museum', '🌳': 'tree', '🎯': 'target', '🎁': 'gift', '⏱': 'timer', '✋': 'hand', '🏁': 'flag',
    '🔒': 'lock', '✔': 'check', '❤': 'heart', '👆': 'finger', '🏆': 'trophy', '🔊': 'sound', '🔇': 'mute', '♪': 'note', '☰': 'menu',
  };
  const strip = (s) => String(s).replace(/\uFE0F/g, '');
  const keyOf = (e) => (S[e] ? e : ALIAS[strip(e)] || null);
  const cv = {}, urls = {};
  function canvasOf(k) {
    if (cv[k]) return cv[k];
    const c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d');
    S[k].forEach((row, y) => { for (let x = 0; x < 12; x++) { const ch = row[x]; if (ch && ch !== '.' && PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x, y, 1, 1); } } });
    return (cv[k] = c);
  }
  // Drawn at 4x so browsers that ignore image-rendering still show sharp pixels.
  function url(k) {
    if (urls[k]) return urls[k];
    const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(canvasOf(k), 0, 0, 48, 48); return (urls[k] = c.toDataURL());
  }
  function img(e, cls) { const k = keyOf(e); return k ? `<img class="px${cls ? ' ' + cls : ''}" src="${url(k)}" alt="" draggable="false">` : e; }
  const RE = new RegExp(Object.keys(ALIAS).sort((a, b) => b.length - a.length).map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu');
  const html = (s) => strip(s).replace(RE, (m) => img(m));
  // Split a leading icon off a canvas label: '🎯 +$5' -> ['target', '+$5']
  function lead(text) { const t = strip(text); for (const a of Object.keys(ALIAS).sort((a, b) => b.length - a.length)) if (t.startsWith(a)) return [ALIAS[a], t.slice(a.length).trimStart()]; return [null, t]; }
  function draw(g, k, x, y, size) { k = keyOf(k) || k; if (!S[k]) return; const s = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false; g.drawImage(canvasOf(k), Math.round(x), Math.round(y), size, size); g.imageSmoothingEnabled = s; }
  return { html, img, lead, draw, keyOf, names: Object.keys(S) };
})();
