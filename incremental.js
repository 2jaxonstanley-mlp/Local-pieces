/**
 * Chess Incremental (Variants > Not so chess). One white king on an 8x8 board, enemy pawns that never move.
 * Capture pawns to earn pawns, spend them on a short upgrade tree that starts at the bottom and grows upward:
 *   Pawn Spawning > Double Capture > Capture Multiplier I > II, then it splits:
 *   left = pawn economy, right = king upgrades, they join again (Royal Court) and lead into Prestige.
 * Prestige turns your pawns into kings: floor(log10(pawns / 10) * 1.43), needs 100 pawns. It resets pawns and the tree but keeps prestige upgrades.
 * Landscape only. Saved in localStorage 'localPieces.incremental':
 *   { v, pawns, owned: { nodeId: 1 }, caught, kings, prestiges, mine }.
 * Milestones (captures this run, S.run): walls from milestone 1 (new pattern every milestone, always a gap so every square can be reached),
 *   Bishops (Shooter Pawns) from milestone 2, THE ROOK from milestone 4. Prestige resets the run.
 * Base look: Retro king, Kirikun pawns, base board colours. The Skin switch uses your equipped board and piece set instead.
 * LP.incremental.open() shows the page.
 */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const KEY = 'localPieces.incremental';
  const VER = 3;
  const BASE = { value: 1, add: 0, mul: 1, cap: 1, delay: 4000, cd: 3000, cdx: 1, ch: 0, reach: 1, ortho: 0, shoot: 0, capx: 1, size: 8, rook: 0, scared: 0, knight: 0, grow: 0, freecap: 0, kmult: 1.43, trap: 0, dvd: 0, passive: 0, aggr: 0, interest: 0, shardx: 1, shardluck: 0, shardmax: 3, warnx: 1, bosscut: 0, shield: 0, bosscheap: 0, shardadd: 0 };
  const AGG = { delay: 'min', cd: 'min', add: 'sum', ch: 'sum', grow: 'sum', mul: 'mul', cdx: 'mul', capx: 'mul', shardx: 'mul', warnx: 'mul', bosscut: 'sum', bosscheap: 'sum', shardadd: 'sum' };   // anything else: the highest value wins
  const PRESTIGE_AT = 100;   // pawns needed to prestige

  /* ------------------------------------------------------------------ the upgrade tree
     at = [column, row]: row 0 is the bottom and rows go up (negative). from = every node that must be owned first.
     cur 'king' = paid in kings, pres = kept when you prestige. */
  const NODES = [
    { id: 'root', n: 'Pawn Spawning', d: 'Enemy pawns appear, one at a time', cost: 0, at: [0, 0], from: [], fx: {} },
    // pawn gain path from Pawn Spawning, unlocked by Royal Decree: right 2, down 2, right 1, up 2 (pawn cost, resets each prestige)
    { id: 'g1', n: 'Pawn Tax', d: '+1 pawn on every capture, per level', cost: [25, 38, 56, 84, 127, 190, 285, 427, 641, 961, 1442, 2162, 3244, 4865, 7298], max: 5, levels: [{ add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }, { add: 1 }], need: ['p1'], at: [1, 0], from: ['root'] },
    { id: 'sc', n: 'Scared Pawn', d: 'Some pawns run away from you. Worth 2x', more: '20% of pawns are Scared: every 4s they step away from your king, but they are worth 2x a normal capture', cost: 30, at: [-1, 0], from: ['root'], fx: { scared: 0.2 } },
    { id: 'dc', n: 'Double Capture', d: '2 pawns per capture instead of 1', cost: 4, at: [0, -1], from: ['root'], fx: { value: 2 } },
    { id: 'm1', n: 'Capture Multiplier I', d: 'Pawn gain x1.5', cost: 6, at: [0, -2], from: ['dc'], fx: { mul: 1.5 } },
    { id: 'm2', n: 'Capture Multiplier II', d: 'Pawn gain x1.5 again', cost: 10, at: [0, -3], from: ['m1'], fx: { mul: 1.5 } },
    // left: Pawn Legion (green, thin lines)
    { id: 'e1', n: 'Faster Spawn', d: 'Next pawn after 3s', cost: 15, path: 'pl', at: [-1, -4], from: ['m2'], fx: { delay: 3000 } },
    { id: 'e2', n: 'More Pawns', d: '+1 enemy pawn on the board at once, per level', cost: [30, 60, 120, 240], max: 2, path: 'pl', levels: [{ cap: 2 }, { cap: 3 }, { cap: 4 }, { cap: 5 }], at: [-1, -5], from: ['e1'] },
    { id: 'e3', n: 'Pawn Stack', d: '+1 pawn on every capture', cost: 60, path: 'pl', at: [-1, -6], from: ['e2'], fx: { add: 1 } },
    // right: Royal Path (blue, thicker lines)
    { id: 'k1', n: 'Quick King', d: 'King cooldown 2.5s', cost: 15, path: 'rp', at: [1, -4], from: ['m2'], fx: { cd: 2500 } },
    { id: 'k2', n: 'Spare Step', d: '+1 move before the cooldown starts', cost: 35, path: 'rp', at: [1, -5], from: ['k1'], fx: { ch: 1 } },
    { id: 'k3', n: 'Swift King', d: 'King cooldown 1.8s', cost: 70, path: 'rp', at: [1, -6], from: ['k2'], fx: { cd: 1800 } },
    // synergy cards: only open when you own cards from BOTH paths
    { id: 's1', n: 'Legion Drill', d: 'Pawn gain x1.5. Needs Faster Spawn and Quick King', cost: 40, path: 'sy', at: [0, -4.5], from: ['e1', 'k1'], fx: { mul: 1.5 } },
    { id: 's2', n: 'Royal Escort', d: 'King cooldown x0.8. Needs max More Pawns and Spare Step', cost: 90, path: 'sy', at: [0, -5.5], from: ['e2', 'k2'], fx: { cdx: 0.8 } },
    { id: 's3', n: 'Grand Alliance', d: 'Pawn gain x2. Needs Pawn Stack and Swift King', cost: 250, path: 'sy', at: [0, -6.5], from: ['e3', 'k3'], fx: { mul: 2 } },
    // the paths join again
    { id: 'rc', n: 'Royal Court', d: '3 enemy pawns at once, next pawn after 2s', cost: 400, at: [0, -8], from: ['e3', 'k3'], fx: { cap: 3, delay: 2000 } },
    // comes out of Pawn Tax when it is maxed: raises the max level of an earlier numbered upgrade
    { id: 'gx', n: 'Overflow', d: 'Pawn Tax can be bought 1 more time, per level', boosts: 'g1', by: 1, cost: [100, 150, 225, 338, 506, 759, 1139, 1709, 2563, 3844], max: 10, levels: [{}, {}, {}, {}, {}, {}, {}, {}, {}, {}], need: ['p1'], at: [1, 1], from: ['g1'] },
    // prestige
    { id: 'pr', n: 'Prestige', d: 'Trade your pawns for kings (resets pawns and this tree)', cost: 100, at: [0, -9], from: ['rc'], fx: {} },
    { id: 'p1', n: 'Royal Decree', d: 'Pawn gain x1.5 forever. King cooldown x1.25 longer, but +1 move before it', cost: 1, cur: 'king', pres: true, at: [0, -10], from: ['pr'], fx: { mul: 1.5, cdx: 1.25, ch: 1 } },
    { id: 'p3', n: 'Third Decree', d: 'Pawn gain x2. The king moves up to 2 squares, but only straight: no diagonals', cost: 4, cur: 'king', pres: true, at: [0, -11], from: ['p1'], fx: { mul: 2, reach: 2, ortho: 1 } },
    { id: 'kn', n: 'Knight Leap', d: 'The king can also move like a knight', more: 'The king can also jump like a knight (2 squares one way, 1 the other). It leaps over walls and pieces, and still works with Third Decree', cost: 6, cur: 'king', pres: true, at: [0, -12], from: ['p3'], fx: { knight: 1 } },
    { id: 'hr', n: "Hunter's Rhythm", d: '1 fewer move before the cooldown, but captures cost no move', more: 'You get 1 move less before the cooldown starts, but a capture does not use up a move, so chains of captures never stop you. Unlocked with shards', cost: 5, cur: 'king', pres: true, unlock: 'uhr', at: [-1, -11], from: ['p1'], fx: { ch: -1, freecap: 1 } },
    { id: 'gr', n: 'Long Reach', d: 'The king moves up to 3 squares. The board grows by 3 each level', more: 'Level 1: the king moves up to 3 squares in a line and the board grows by 3 (8x8 becomes 11x11). Level 2: the board grows by 3 more and the reach is 4. The number of pawns does not change. Unlocked with shards', cost: [4, 8], max: 2, levels: [{ reach: 3, grow: 3 }, { reach: 4, grow: 3 }], cur: 'king', pres: true, unlock: 'ugr', at: [-2, -11], from: ['p1'] },
    { id: 'qs', n: "Queen's Summons", d: 'Opens the Shard tree and the Queen boss fight', more: 'Opens the Shard tree to the right of this one. At its bottom you can challenge the Queen: survive 30s to win shards', cost: 8, cur: 'king', pres: true, at: [0, -13], from: ['kn'], fx: {} },
    { id: 'bd', n: 'Bigger Board', d: 'The board becomes 9x9. Max pawns on the board x2', cost: 4, cur: 'king', pres: true, at: [1, -11], from: ['p1'], fx: { size: 9, capx: 2 } },
    { id: 'mb', n: 'Massive Board', d: 'The board becomes 11x11. Max pawns on the board x0.5', cost: 6, cur: 'king', pres: true, at: [1, -12], from: ['bd'], fx: { size: 11, capx: 0.5 } },
    // new pawn upgrades, opened by shard cards
    { id: 'pi', n: 'Pawn Interest', d: 'Every 10s you earn 1% of your pawns', more: 'Every 10s you earn 1% of the pawns you have (at most 30 captures worth). Unlocked with shards', cost: 800, unlock: 'upi', need: ['p1'], at: [3, 0], from: ['g2'], fx: { interest: 1 } },
    { id: 'km', n: 'Kingmaker', d: 'Prestige pays more kings: the 1.43 in the formula goes up', more: 'Kings = floor(log10(pawns / 10) x number). The number starts at 1.43: level 1 makes it 1.7, level 2 makes it 2. Unlocked with shards', cost: [2000, 30000], max: 2, levels: [{ kmult: 1.7 }, { kmult: 2 }], unlock: 'ukm', need: ['p1'], at: [2, 1], from: ['g2'] },
    // the Shard tree (right of the main tree, opened by Queen's Summons). Paid in shards, kept on prestige
    { id: 'boss', n: 'Challenge Boss', d: 'Fight the Queen and win shards', cost: 0, cur: 'shard', path: 'sd', pres: true, noline: true, at: [7, 0], from: ['qs'] },
    // the Queen path: makes the fight easier or pay more
    { id: 'qa', n: 'Steady Hands', d: 'Her warnings last 25% longer', cost: 3, cur: 'shard', path: 'sq', pres: true, at: [6, -1], from: ['boss'], fx: { warnx: 1.25 } },
    { id: 'qb', n: 'Short Fight', d: 'The fight is 5s shorter', more: 'The Queen fight lasts 25s instead of 30s', cost: 4, cur: 'shard', path: 'sq', pres: true, at: [6, -2], from: ['qa'], fx: { bosscut: 5000 } },
    { id: 'qc', n: 'Royal Shield', d: 'Block the first hit of every fight', more: 'The first hit you take in each Queen fight is blocked. You get 1.5s of safety after it', cost: 6, cur: 'shard', path: 'sq', pres: true, at: [6, -3], from: ['qb'], fx: { shield: 1 } },
    { id: 'qd', n: 'Fair Price', d: 'Challenging the Queen costs 1 fewer king', more: 'Challenging costs 1 fewer king (never less than 1)', cost: 6, cur: 'shard', path: 'sq', pres: true, at: [6, -4], from: ['qc'], fx: { bosscheap: 1 } },
    { id: 'qe', n: "Queen's Ransom", d: '+1 shard on every win', cost: 8, cur: 'shard', path: 'sq', pres: true, at: [6, -5], from: ['qd'], fx: { shardadd: 1 } },
    { id: 'sa', n: 'Shard Boost', d: 'Shards from the Queen +50%', cost: 2, cur: 'shard', path: 'sd', pres: true, at: [8, -1], from: ['boss'], fx: { shardx: 1.5 } },
    { id: 'sb', n: 'Lucky Shards', d: 'The Queen rolls your shards twice and keeps the higher', cost: 3, cur: 'shard', path: 'sd', pres: true, at: [7, -2], from: ['sa'], fx: { shardluck: 1 } },
    { id: 'sc2', n: 'Shard Vein', d: 'The Queen can give up to 5 shards', cost: 4, cur: 'shard', path: 'sd', pres: true, at: [9, -2], from: ['sa'], fx: { shardmax: 5 } },
    { id: 'ep', n: 'Passive Hunter', d: '+0.1x pawn gain for every passive enemy on the board', more: 'Pawn gain +0.1x for every passive enemy on the board (pawns, trapped pawns and the DVD square)', cost: 4, cur: 'shard', path: 'sd', pres: true, at: [7, -3], from: ['sb'], fx: { passive: 1 } },
    { id: 'dv', n: 'DVD Square', d: 'A white square bounces around. Corners pay pawns', more: 'A passive white square bounces around the board and ignores walls. Every time it hits a corner the number above its head goes up and you get pawns (more per level and per corner). You cannot capture it. It counts as a passive enemy', cost: [4, 6, 9], max: 3, levels: [{ dvd: 1 }, { dvd: 2 }, { dvd: 3 }], cur: 'shard', path: 'sd', pres: true, at: [8, -3], from: ['sa'] },
    { id: 'ea', n: 'Aggressive Hunter', d: '+0.1x pawn gain for every aggressive enemy on the board', more: 'Pawn gain +0.1x for every aggressive enemy on the board (bishops, rooks and knights)', cost: 4, cur: 'shard', path: 'sd', pres: true, at: [9, -3], from: ['sc2'], fx: { aggr: 1 } },
    { id: 'upi', n: 'Unlock: Pawn Interest', d: 'Adds Pawn Interest to the pawn tree', cost: 5, cur: 'shard', path: 'sd', pres: true, at: [7, -4], from: ['ep'], fx: {} },
    { id: 'ukm', n: 'Unlock: Kingmaker', d: 'Adds Kingmaker to the pawn tree', cost: 6, cur: 'shard', path: 'sd', pres: true, at: [8, -4], from: ['dv'], fx: {} },
    { id: 'uhr', n: "Unlock: Hunter's Rhythm", d: "Adds Hunter's Rhythm to the king tree", cost: 6, cur: 'shard', path: 'sd', pres: true, at: [9, -4], from: ['ea'], fx: {} },
    { id: 'ugr', n: 'Unlock: Long Reach', d: 'Adds Long Reach to the king tree', cost: 8, cur: 'shard', path: 'sd', pres: true, at: [9, -5], from: ['uhr'], fx: {} },
    // rest of the pawn gain path
    { id: 'g2', n: 'Pawn Bank', d: 'Pawn gain x1.5', cost: 500, need: ['p1'], at: [2, 0], from: ['g1'], fx: { mul: 1.5 } },
  ];
  /** every card has a number tag (#1, #2...) in this order: the normal upgrades first, then Overflow right after the last of them */
  NODES.forEach((x, i) => { x.num = i + 1; });
  const byId = {}; NODES.forEach((x) => { byId[x.id] = x; });

  /* ------------------------------------------------------------------ saved state */
  const fresh0 = () => ({ v: VER, pawns: 0, owned: { root: 1 }, caught: 0, run: 0, kings: 0, shards: 0, bossWins: 0, bossAt: 0, prestiges: 0, mine: 0, seen: 0 });
  let S = fresh0();
  try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.owned && x.v === VER) S = Object.assign(S, x); } catch (e) { /* ignore */ }
  S.owned.root = 1;
  if (S.run == null) S.run = S.caught || 0;
  if (S.owned.qs) S.owned.boss = 1;   // the Shard tree opens with Queen's Summons   // captures this run: milestones count these
  // Second Decree and Rook Decree are gone (bishops and the rook now come with milestones): give those kings back
  [['p2', 2], ['rkp', 4]].forEach(([id, c]) => { if (S.owned[id] && !byId[id]) S.kings += c; });
  Object.keys(S.owned).forEach((k) => { if (!byId[k]) delete S.owned[k]; });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
  function stats() {
    const o = Object.assign({}, BASE);
    NODES.forEach((x) => {
      const l = S.owned[x.id] || 0;
      if (!l) return;
      const list = x.levels ? x.levels.slice(0, l) : [x.fx || {}];   // one effect per level bought
      list.forEach((fx) => Object.keys(fx).forEach((k) => {
        const v = fx[k], a = AGG[k];
        if (a === 'min') o[k] = Math.min(o[k], v);
        else if (a === 'sum') o[k] += v;
        else if (a === 'mul') o[k] *= v;
        else o[k] = Math.max(o[k], v);
      }));
    });
    o.ms = msOf(S.run);
    if (o.ms >= BISHOPS_AT) o.shoot = Math.max(o.shoot, 0.25);   // Shooter Pawns (bishops) start spawning
    if (o.ms >= ROOK_AT) o.rook = 1;                              // THE ROOK starts spawning
    o.trap = o.ms >= 1 ? 0.18 : 0;                                  // trapped pawns start at milestone 1
    o.nite = o.ms >= KNIGHT_AT ? 1 : 0;                           // the Knight starts spawning
    o.n = o.size + o.grow;                                          // board side (Long Reach adds 3 per level)
    o.cap = Math.max(1, Math.round(o.cap * o.capx));   // max pawns on the board (Bigger Board doubles it)
    o.cdTime = o.cd * o.cdx;       // cooldown after the last move
    o.moves = Math.max(1, 1 + o.ch);   // moves before the cooldown starts
    return o;
  }
  /* ------------------------------------------------------------------ milestones: captures this run. They add walls, then Bishops, then THE ROOK */
  const MS_AT = (k) => 5 * k * (k + 3);   // captures needed for milestone k: 20, 50, 90, 140, 200...
  const msOf = (n) => { let k = 0; while (n >= MS_AT(k + 1)) k++; return k; };
  const BISHOPS_AT = 2, ROOK_AT = 4, KNIGHT_AT = 6;
  const pw = (M, at) => Math.max(0, M - at);   // how many milestones past the one an enemy arrived at: it gets stronger with each
  /** passive enemies on the board: pawns (not bishops, rooks or knights) and the DVD square. Aggressive: bishops, rooks, knights */
  const passiveN = () => (st ? st.pawns.filter((p) => !p.sh && !p.rk && !p.kn).length + (st.dvd ? 1 : 0) : 0);
  const aggrN = () => (st ? st.pawns.filter((p) => p.sh || p.rk || p.kn).length : 0);
  // extra = flat base pawns (Shooters); raw = without the +0.1x per enemy hunter cards (used for damage, so more enemies do not mean harder hits)
  const gainOf = (s, extra, raw) => Math.max(1, Math.round((s.value + s.add + (extra || 0)) * s.mul * (raw ? 1 : 1 + (s.passive ? 0.1 * passiveN() : 0) + (s.aggr ? 0.1 * aggrN() : 0))));
  const kingsFor = () => (S.pawns >= PRESTIGE_AT ? Math.floor(Math.log10(S.pawns / 10) * stats().kmult) : 0);
  const fmt = (n) => {
    n = Math.floor(n);
    if (n < 10000) return String(n);
    const u = ['k', 'M', 'B', 'T']; let i = -1, v = n;
    while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, '') + u[i];
  };
  const secs = (ms) => (ms / 1000).toFixed(2).replace(/0+$/, '').replace(/\.$/, '') + 's';

  /* ------------------------------------------------------------------ pieces */
  /** base look: Retro king and Kirikun pawns. With the Skin switch on: the equipped piece set, when it is a picture set (12 cells, white first) */
  function pieceCss(kind) {
    const v = S.mine ? getComputedStyle(document.documentElement).getPropertyValue('--sheet').trim() : '';
    const own = v && v !== 'none';
    const img = own ? v : 'url(pk-kirikun-hd.png)';
    // cells: white king 3, then the black pieces: pawn 6, bishop 7 (Shooters), rook 11. Kirikun sheet: white king (cool, with shades) is cell 3
    const cell = { king: 3, pawn: 6, bishop: 7, queen: 8, knight: 10, rook: 11 }[kind] || 6;
    return `background-image:${img};background-position:${(cell / 11) * 100}% 50%`;
  }

  /* ------------------------------------------------------------------ sound (synthesised; follows the Settings sound switch and volume) */
  let ac = null, nbuf = null;
  const sAt = {};
  function audio() {
    try {
      if (LP.prefs && LP.prefs.get('sound') === false) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ac) ac = new AC();
      if (ac.state === 'suspended') ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  const vol = () => { const v = LP.prefs ? LP.prefs.get('volume') : 0.6; return Math.max(0, Math.min(1, v == null ? 0.6 : v)); };
  function tone(c, t, f0, f1, dur, type, g) {
    const o = c.createOscillator(), a = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + 0.012); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a); a.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  /** a short filtered noise burst (a tap or a thud) */
  function noise(c, t, freq, dur, g, kind) {
    if (!nbuf) { nbuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.4), c.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const src = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain();
    src.buffer = nbuf; f.type = kind; f.frequency.value = freq;
    a.gain.setValueAtTime(Math.max(0.0002, g), t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(a); a.connect(c.destination); src.start(t, Math.random() * 0.1); src.stop(t + dur + 0.02);
  }
  const SFX = {
    move: (c, t, g) => { tone(c, t, 420, 300, 0.07, 'triangle', g * 0.5); noise(c, t, 1400, 0.03, g * 0.25, 'bandpass'); },
    capture: (c, t, g, n) => { const r = 1 + Math.min(8, n || 0) * 0.05; tone(c, t, 520 * r, 340 * r, 0.09, 'square', g * 0.3); tone(c, t + 0.07, 780 * r, 1040 * r, 0.12, 'triangle', g * 0.45); noise(c, t, 2200, 0.04, g * 0.2, 'highpass'); },
    spawn: (c, t, g) => { tone(c, t, 240, 420, 0.1, 'sine', g * 0.4); },
    spawnShooter: (c, t, g) => { tone(c, t, 200, 420, 0.12, 'sawtooth', g * 0.22); tone(c, t + 0.1, 420, 200, 0.12, 'sawtooth', g * 0.22); },
    ready: (c, t, g) => { tone(c, t, 880, 1180, 0.08, 'sine', g * 0.3); },
    deny: (c, t, g) => { tone(c, t, 160, 110, 0.14, 'square', g * 0.22); },
    buy: (c, t, g) => { tone(c, t, 660, 660, 0.08, 'triangle', g * 0.45); tone(c, t + 0.07, 880, 880, 0.08, 'triangle', g * 0.45); tone(c, t + 0.14, 1320, 1320, 0.16, 'triangle', g * 0.45); },
    prestige: (c, t, g) => { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, t + i * 0.09, f, f, 0.22, 'triangle', g * 0.45)); },
    milestone: (c, t, g) => { [523, 659, 784, 1047].forEach((f, i) => tone(c, t + i * 0.07, f, f, 0.14, 'square', g * 0.25)); },
    jump: (c, t, g) => { tone(c, t, 300, 620, 0.08, 'square', g * 0.22); },
    boom: (c, t, g) => { noise(c, t, 300, 0.3, g * 0.6, 'lowpass'); tone(c, t, 160, 50, 0.3, 'sawtooth', g * 0.4); },
    tick: (c, t, g) => { tone(c, t, 880, 760, 0.02, 'square', g * 0.08); },
    warn: (c, t, g) => { tone(c, t, 330, 330, 0.09, 'square', g * 0.25); tone(c, t + 0.12, 330, 330, 0.09, 'square', g * 0.25); },
    fire: (c, t, g) => { tone(c, t, 1100, 260, 0.16, 'square', g * 0.22); },
    bounce: (c, t, g) => { tone(c, t, 700, 520, 0.05, 'triangle', g * 0.3); },
    hurt: (c, t, g) => { tone(c, t, 180, 60, 0.28, 'sawtooth', g * 0.55); noise(c, t, 500, 0.18, g * 0.5, 'lowpass'); },
  };
  /** play a sound (gated so a burst of events cannot pile up) */
  function sfx(name, arg) {
    const now = performance.now();
    if (now - (sAt[name] || 0) < 50) return;
    sAt[name] = now;
    const c = audio(); if (!c) return;
    try { SFX[name](c, c.currentTime, vol() * 0.6, arg); } catch (e) { /* sound is optional */ }
  }

  /* ------------------------------------------------------------------ walls: a new pattern every milestone, always with gaps so every free square can be reached */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /** how many separate groups of free squares there are (sideways and up/down steps only: if this is 1 every square can be entered) */
  function groups(W, n) {
    const id = new Array(n * n).fill(-1); let c = 0;
    for (let q = 0; q < n * n; q++) {
      if (W.has(q) || id[q] >= 0) continue;
      const stack = [q]; id[q] = c;
      while (stack.length) {
        const a = stack.pop(), f = a % n, r = Math.floor(a / n);
        [[f + 1, r], [f - 1, r], [f, r + 1], [f, r - 1]].forEach(([x, y]) => {
          if (x < 0 || y < 0 || x >= n || y >= n) return;
          const b = y * n + x;
          if (!W.has(b) && id[b] < 0) { id[b] = c; stack.push(b); }
        });
      }
      c++;
    }
    return { id, c };
  }
  /** the wall squares for a milestone on an n x n board (the same every time: nothing to save) */
  function wallsFor(M, n) {
    const W = new Set();
    if (M < 1) return W;
    const R = rng(M * 7919 + n * 104729), pk = (a, b) => a + Math.floor(R() * (b - a + 1));
    const put = (f, r) => { if (f >= 0 && r >= 0 && f < n && r < n) W.add(r * n + f); };
    const kind = (M - 1) % 6, lvl = Math.floor((M - 1) / 6), mid = Math.floor(n / 2);
    if (kind === 0) {                       // a few single blocks
      for (let i = 0; i < 3 + lvl * 2; i++) put(pk(0, n - 1), pk(1, n - 1));
    } else if (kind === 1 || kind === 2) {  // bars across the board with a gap (or two) in each
      const rows = lvl ? [mid - 2, mid + 1] : [mid - 1], gaps = lvl ? 1 : 2;
      rows.forEach((r) => {
        const gp = new Set(); while (gp.size < gaps) gp.add(pk(0, n - 1));
        for (let i = 0; i < n; i++) if (!gp.has(i)) (kind === 1 ? put(i, r) : put(r, i));
      });
    } else if (kind === 3) {                // a box in the middle with one door
      const a = Math.floor((n - 4) / 2), b = n - 1 - a, door = pk(a + 1, b - 1), side = pk(0, 3);
      for (let i = a; i <= b; i++) {
        [[i, a], [i, b], [a, i], [b, i]].forEach(([f, r], k) => { if (!(k === side && (k < 2 ? f : r) === door)) put(f, r); });
      }
    } else if (kind === 4) {                // diagonal lines with gaps
      for (let i = 0; i < n; i++) { if (i % 3 !== 1) put(i, i); if (lvl && i % 3 !== 0) put(n - 1 - i, i); }
    } else {                                // pillars
      for (let f = 1; f < n; f += 2) for (let r = 1; r < n; r += (lvl ? 2 : 3)) put(f, r);
    }
    for (let i = 0; i < Math.floor(M / 3); i++) put(pk(0, n - 1), pk(1, n - 1));   // a few extra blocks as the milestones go up
    const all = Array.from(W);
    while (W.size > n * n * 0.34) { const q = all.pop(); W.delete(q); }              // never more than about a third of the board
    // make sure every free square is reachable: knock out a wall that touches two separate groups (or the nearest one) until there is only one
    for (let guard = 0; guard < 300; guard++) {
      const g = groups(W, n);
      if (g.c <= 1) break;
      let best = -1, bestN = 0;
      Array.from(W).forEach((q) => {
        const f = q % n, r = Math.floor(q / n), seen = new Set();
        [[f + 1, r], [f - 1, r], [f, r + 1], [f, r - 1]].forEach(([x, y]) => { if (x >= 0 && y >= 0 && x < n && y < n && !W.has(y * n + x)) seen.add(g.id[y * n + x]); });
        if (seen.size > bestN) { bestN = seen.size; best = q; }
      });
      if (best < 0) { W.clear(); break; }
      W.delete(best);
    }
    return W;
  }

  /* ------------------------------------------------------------------ the game */
  let st = null;   // { king, pawns: [{sq}], pending: [time], walls: Set, M: milestone, cd, cdMax, ch, T, last }
  let raf = 0, built = false, sel = '', zoom = 0.8;

  let N = stats().n;   // the board is N x N (8, 9 or 11, plus 3 per Long Reach level)
  const sqIdx = (f, r) => r * N + f;
  const fi = (q) => q % N, ri = (q) => Math.floor(q / N);
  /** (re)draws the empty squares for the current size */
  function drawBoard() {
    const bd = $('#inc-board'); if (!bd) return;
    bd.style.gridTemplateColumns = bd.style.gridTemplateRows = `repeat(${N}, 1fr)`;
    let h = '';
    for (let r = N - 1; r >= 0; r--) for (let f = 0; f < N; f++) h += `<div class="square ${(r + f) % 2 ? 'light' : 'dark'}" data-s="${sqIdx(f, r)}"></div>`;
    bd.innerHTML = h;
    if (st) paint();
  }
  /** change the board size; keep = keep the pieces where they are (same file and rank) */
  function setN(n, keep) {
    const bd = $('#inc-board');
    if (n === N && (!bd || bd.childElementCount === N * N)) return;
    const o = N; N = n;
    if (keep && st) {
      const re = (q) => (q % o) + Math.floor(q / o) * N;
      st.king = re(st.king); st.pawns.forEach((p) => { p.sq = re(p.sq); }); st.pending.forEach((p) => { p.sq = re(p.sq); });
      applyWalls();
    }
    drawBoard();
  }
  function fresh() {
    const s = stats();
    setN(s.n, false);
    st = { king: sqIdx(Math.floor(N / 2), 0), pawns: [], pending: [], walls: new Set(), M: s.ms, boss: null, dvd: null, nextInt: 10000, shots: [], sweeps: [], cd: 0, cdMax: s.cdTime, ch: s.moves, T: 0, last: 0 };
    st.walls = wallsFor(st.M, N); st.walls.delete(st.king);
    for (let i = 0; i < s.cap; i++) queue(600 + i * 400);
    if (s.nite) queue(2500, 'kn');
    const sh = $('#inc-shots'); if (sh) sh.innerHTML = '';
    bossUi(false);
    document.querySelectorAll('#inc-board .inc-sp').forEach((e) => e.remove());
  }
  /** a random empty square (no king, pawn or other waiting pawn), or -1 */
  function pick() {
    const taken = new Set([st.king].concat(Array.from(st.walls), st.pawns.map((p) => p.sq), st.pending.map((p) => p.sq)));
    const free = [];
    for (let q = 0; q < N * N; q++) if (!taken.has(q)) free.push(q);
    return free.length ? free[Math.floor(Math.random() * free.length)] : -1;
  }
  /** put the walls for the current milestone on the board: the king's square is never a wall, pieces standing on a new wall move to a free square */
  function applyWalls() {
    st.walls = wallsFor(st.M, N); st.walls.delete(st.king);
    st.pawns = st.pawns.filter((p) => { if (!st.walls.has(p.sq)) return true; const q = pick(); if (q < 0) return false; p.sq = q; return true; });
    st.pending.forEach((p) => { if (st.walls.has(p.sq)) { const q = pick(); if (q >= 0) p.sq = q; } });
  }
  /** a new milestone: new walls, and Bishops and THE ROOK join in at their milestones */
  function checkMilestone() {
    const M = msOf(S.run);
    if (M <= st.M) return;
    st.M = M; applyWalls();
    const s = stats();
    let t = `Milestone ${M}! New walls`;
    if (M === 1) t = `Milestone ${M}! New walls and trapped pawns`;
    if (M === BISHOPS_AT) t = `Milestone ${M}! Bishops are coming`;
    if (M === ROOK_AT) t = `Milestone ${M}! Rooks are coming`;
    if (M === KNIGHT_AT) t = `Milestone ${M}! A Knight is hunting you`;
    if (s.nite && !st.pawns.some((p) => p.kn) && !st.pending.some((p) => p.kn)) queue(2500, 'kn');
    toast(t); sfx('milestone');
    const w = $('.inc-boardwrap'); if (w) { w.classList.remove('inc-msflash'); void w.offsetWidth; w.classList.add('inc-msflash'); setTimeout(() => w.classList.remove('inc-msflash'), 700); }
    paint();
  }
  /** the next pawn: its square is chosen now and fills up (like the king's cooldown) until it appears */
  function queue(delay, kind) {
    const sq = pick();
    if (sq >= 0) st.pending.push({ at: st.T + delay, start: st.T, sq, rk: kind === true || kind === 'rk', kn: kind === 'kn' });
  }

  function build() {
    if (built) return;
    built = true;
    const pg = $('#incremental');
    pg.innerHTML = `
      <header class="game-header">
        <button id="inc-back" class="text-btn" aria-label="Back to menu">&larr; Menu</button>
        <span class="mode-title">Chess Incremental</span>
        <span class="inc-cur"><span class="inc-shardbox hidden" id="inc-shardbox" title="Shards from the Queen"><i class="inc-gem"></i> <b id="inc-shards">0</b></span><span class="inc-crown hidden" id="inc-crown" title="Kings from prestige"><i class="inc-pawn" id="inc-kpic" style="${pieceCss('king')}"></i> <b id="inc-kings">0</b></span><span title="Pawns"><i class="inc-pawn" id="inc-pic" style="${pieceCss('pawn')}"></i><b id="inc-pawns">0</b></span></span>
      </header>
      <div class="inc-main">
        <div class="inc-left">
          <div class="inc-boardwrap">
            <div class="inc-board" id="inc-board" aria-label="Board"></div>
            <div class="inc-shots" id="inc-shots"></div>
            <span class="inc-chip hidden" id="inc-streak"></span>
          </div>
          <div class="inc-bossbar hidden" id="inc-bossbar"><span class="inc-bqf"><i class="inc-bq inc-pawn" id="inc-bq"></i></span><div class="inc-bmid"><span class="inc-bn" id="inc-bn">QUEEN</span><div class="inc-bb"><i id="inc-bossfill"></i></div></div><b id="inc-bosst">30s</b></div>
          <p class="inc-msbar" id="inc-ms"></p>
          <p class="inc-hint" id="inc-hint">Tap a square next to your king to move. Capture pawns to earn pawns.</p>
        </div>
        <aside class="inc-tree" aria-label="Upgrade tree">
          <div class="inc-tree-head">
            <b>Upgrades</b>
            <span class="inc-btns">
              <button type="button" class="inc-tb" id="inc-cheap" title="Buy the cheapest pawn upgrade you can afford">Buy cheapest</button>
              <button type="button" class="inc-tb" id="inc-skin" title="Base look or your equipped board and pieces">Skin: base</button>
              <button type="button" class="inc-tb" id="inc-zm" aria-label="Zoom out">&minus;</button>
              <button type="button" class="inc-tb" id="inc-zp" aria-label="Zoom in">+</button>
              <button type="button" class="inc-tb" id="inc-reset">Reset</button>
            </span>
          </div>
          <div class="inc-stats" id="inc-stats"></div>
          <div class="inc-scroll" id="inc-scroll"><div class="inc-sizer" id="inc-sizer"><div class="inc-canvas" id="inc-canvas"></div></div></div>
          <div class="inc-info" id="inc-info"></div>
          <div class="inc-mr" id="inc-mr"><button type="button" class="inc-mr-q" id="inc-mrq" aria-label="Talk to MR">?</button><i class="inc-mr-face"></i></div>
          <div class="inc-dlg hidden" id="inc-dlg" role="dialog" aria-label="MR"><b class="dlg-name">MR</b><p class="dlg-text" id="dlg-text"></p><div class="dlg-opts" id="dlg-opts"></div></div>
        </aside>
      </div>
      <div class="inc-rot" role="alert"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M12 15h.01"/></svg><p>Please rotate your device to landscape</p></div>`;
    const bd = $('#inc-board');
    drawBoard();
    bd.addEventListener('click', (e) => { const q = e.target.closest('.square'); if (q) tap(+q.dataset.s); });
    $('#inc-back').addEventListener('click', close);
    $('#inc-reset').addEventListener('click', () => {
      if (!window.confirm('Reset Chess Incremental? You lose everything: pawns, upgrades and kings.')) return;
      const m = S.mine; S = fresh0(); S.mine = m; save(); sel = ''; fresh(); renderTree(); paint();
    });
    $('#inc-cheap').addEventListener('click', buyCheapest);
    $('#inc-skin').addEventListener('click', () => { S.mine = S.mine ? 0 : 1; save(); skin(); });
    $('#inc-zm').addEventListener('click', () => setZoom(zoom - 0.15));
    $('#inc-zp').addEventListener('click', () => setZoom(zoom + 0.15));
    buildTree();
    panning();
    $('#inc-mrq').addEventListener('click', () => talk('hi'));
  }
  /** base board colours and pieces, or the equipped ones */
  function skin() {
    const bd = $('#inc-board'); if (!bd) return;
    bd.classList.toggle('base', !S.mine);
    $('#inc-skin').textContent = 'Skin: ' + (S.mine ? 'mine' : 'base');
    const pic = $('#inc-pic'); if (pic) pic.setAttribute('style', pieceCss('pawn'));
    const kp = $('#inc-kpic'); if (kp) kp.setAttribute('style', pieceCss('king'));
    bd.querySelectorAll('.inc-pc').forEach((e) => e.remove());
    paint(); renderTree();
  }

  /* ------------------------------------------------------------------ MR: a little square with a smiley face who explains things, Roblox-style (he speaks, you pick a reply) */
  const TALK = {
    hi: { say: "Hi! I'm MR. Do you want help?", opts: [['Yes, please', 'help'], ['Why are you here?', 'why'], ["What's your name?", 'name'], ['Just chatting', 'chat'], ['Leave', null]] },
    chat: { say: 'Sure, I never get visitors. What do you want to talk about?', opts: [['What is this place?', 'place'], ["Who's the king?", 'king'], ['What about the Rook?', 'rook'], ['What do you do for fun?', 'fun'], ['Back', 'hi']] },
    help: { say: 'Sure! What do you want to know?', opts: [['How do I earn pawns?', 'earn'], ['What are the two paths?', 'paths'], ['How do the cards work?', 'cards'], ['What is Prestige?', 'pres'], ['What are milestones?', 'ms'], ["What's the Queen?", 'queen'], ['Back', 'hi']] },
    queen: { say: 'The Queen? She lives behind Queen\'s Summons, at the top of the king path. Challenge her at the bottom of the Shard tree: survive 30s, and her health bar is the timer. She hits hard and learns new tricks every time you beat her.', opts: [['More help', 'help'], ['Leave', null]] },
    ms: { say: 'Every few captures you hit a milestone. Walls pop up and the pattern changes every time, but there is always a gap. Bishops show up at milestone 2, rooks at 4 (1 in 10 pawns) and a Knight at 6. They get stronger with every milestone. Prestige resets them.', opts: [['More help', 'help'], ['Leave', null]] },
    earn: { say: 'Move your king onto an enemy pawn to capture it. Every capture pays pawns, and pawns buy cards in the tree. The king needs a short rest after its moves.', opts: [['More help', 'help'], ['Leave', null]] },
    paths: { say: 'Pawn Legion (green, left) brings more pawns and more pawns per capture. Royal Path (blue, right) makes your king faster. Own cards from BOTH and the gold Synergy cards in the middle open up.', opts: [['More help', 'help'], ['Leave', null]] },
    cards: { say: 'Tap a card to read it, tap it again to buy. Light cards you can afford, grey ones not yet, red means you tapped one you can\'t afford. A pulsing line means the next card is ready. A counter like 1/2 means you can buy it more than once.', opts: [['More help', 'help'], ['Leave', null]] },
    pres: { say: 'Once you own Royal Court you can Prestige: your pawns turn into kings, and the tree resets. The blue king cards stay forever and are bought with kings. More pawns before you prestige means more kings.', opts: [['More help', 'help'], ['Leave', null]] },
    why: { say: 'I woke up here. No idea how. One second there was nothing, the next I was floating next to a tree.', opts: [['You woke up here?', 'woke'], ['Do you want to leave?', 'leaveq'], ['Back', 'hi']] },
    woke: { say: 'Yep. No memories. Just a square body, this face, and a very tall tree. I figured somebody has to look after it, so I stayed.', opts: [['Are you lonely?', 'lonely'], ['What is this place?', 'place'], ['Back', 'hi']] },
    lonely: { say: 'A little. Then somebody taps my ? box and it gets better. So please keep tapping it.', opts: [['Why are you here?', 'why'], ['Back', 'hi']] },
    leaveq: { say: 'I tried walking off the edge once. There is no edge. Just more void. So here I am.', opts: [['What is this place?', 'place'], ['Back', 'hi']] },
    place: { say: 'I call it the void. Nothing out here but darkness, a few stars and this tree. Every pawn you capture helps it grow. I think. I woke up here, remember?', opts: [['You woke up here?', 'woke'], ["Who's the king?", 'king'], ['Back', 'chat']] },
    name: { say: 'MR. Just MR. It fits on the square.', opts: [['Why MR?', 'mrname'], ['Why do you look like that?', 'face'], ['Back', 'hi']] },
    mrname: { say: 'It was the only thing on me when I woke up. Mister? Might Remember? I am still working on it.', opts: [['Why do you look like that?', 'face'], ['Back', 'hi']] },
    face: { say: "Don't ask me, I woke up with this face. Finger to my lips... either I'm keeping a secret or telling you to shush. I forgot which.", opts: [['Tell me a secret', 'secret'], ['Back', 'hi']] },
    secret: { say: 'Okay, one tip. Tap a card once to read it, tap again to buy. And Buy max is for when you are feeling rich. Shh.', opts: [['Back', 'hi'], ['Leave', null]] },
    king: { say: 'The white one with the shades? He never says a word. Very cool. I think he is a bit scared of the Rook though.', opts: [['What about the Rook?', 'rook'], ['Back', 'chat']] },
    rook: { say: 'Rooks scare me. I stay in my corner, far from their rows and columns. Smart, right? The Knight is worse: it hops three times and then falls over.', opts: [["Who's the king?", 'king'], ['Back', 'chat']] },
    fun: { say: 'I count the stars. There are a few near the tree and I named every one. Please do not ask me what they are called.', opts: [['Back', 'chat'], ['Leave', null]] },
    bye: { say: 'See you around!', opts: [] },
  };
  let typeT = 0, typeFull = '';
  function skipType() { if (typeT) { clearInterval(typeT); typeT = 0; $('#dlg-text').textContent = typeFull; } }
  /** show what MR says one letter at a time, then the replies */
  function talk(key) {
    const d = TALK[key], box = $('#inc-dlg');
    if (!d || !box) return;
    box.classList.remove('hidden');
    $('#inc-mr').classList.add('talking');
    const txt = $('#dlg-text'), opts = $('#dlg-opts');
    opts.innerHTML = '';
    clearInterval(typeT); typeFull = d.say; txt.textContent = '';
    let i = 0;
    const showOpts = () => {
      opts.innerHTML = '';
      d.opts.forEach(([label, to]) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'dlg-o'; b.textContent = label;
        b.addEventListener('click', () => { sfx('move'); if (to) talk(to); else leave(); });
        opts.appendChild(b);
      });
    };
    typeT = setInterval(() => {
      i += 2; txt.textContent = typeFull.slice(0, i);
      if (i % 4 === 0) sfx('tick');
      if (i >= typeFull.length) { clearInterval(typeT); typeT = 0; txt.textContent = typeFull; showOpts(); }
    }, 22);
    if (!d.say.length) showOpts();
    // tapping the text skips the typing: show the replies as well
    txt.onclick = () => { if (typeT) { skipType(); showOpts(); } };
  }
  function leave() {
    const box = $('#inc-dlg');
    clearInterval(typeT); typeT = 0;
    $('#dlg-text').textContent = TALK.bye.say; $('#dlg-opts').innerHTML = '';
    setTimeout(() => { box.classList.add('hidden'); $('#inc-mr').classList.remove('talking'); }, 900);
  }

  /* ------------------------------------------------------------------ the tree: starts at the bottom and grows upward */
  const CW = 178, RH = 108, PAD = 84;
  let minR = 0, maxR = 0, minC = 0;
  const X = (c) => PAD + (c - minC) * CW;
  const Y = (r) => PAD + (r - minR) * RH;
  /* levels: S.owned[id] is how many levels you have (1 for a normal one-time card) */
  const lv = (id) => S.owned[id] || 0;
  const owns = (id) => lv(id) > 0;
  const baseMax = (x) => x.max || 1;
  const done = (id) => lv(id) >= baseMax(byId[id]);   // reached its normal max (cards after it open up)
  /** the real max level: Overflow-style cards raise it */
  const maxOf = (x) => baseMax(x) + NODES.reduce((a, b) => a + (b.boosts === x.id ? b.by * lv(b.id) : 0), 0);
  const costAt = (x, l) => (Array.isArray(x.cost) ? x.cost[Math.min(l, x.cost.length - 1)] : x.cost);   // price of the next level when you have l
  const nextCost = (x) => costAt(x, lv(x.id));
  /** a card shows once the card before it on its path has reached its max (Prestige's reward shows together with Prestige) */
  const needs = (x) => (x.need || []).every(owns);   // extra upgrades that must be owned (Royal Decree, for the gain path)
  const visible = (x) => (!x.unlock || owns(x.unlock)) && (x.id === 'root' || owns(x.id) || ((x.id === 'pr' || x.id === 'p1') ? !!S.seen : needs(x) && x.from.some(done)));
  const unlocked = (x) => x.id === 'p1' || (needs(x) && x.from.every(done));
  const wallet = (x) => (x.cur === 'king' ? S.kings : x.cur === 'shard' ? S.shards : S.pawns);
  const canBuy = (x) => !!x && lv(x.id) < maxOf(x) && unlocked(x) && wallet(x) >= nextCost(x) && (x.id !== 'pr' || kingsFor() >= 1);
  function buildTree() {
    const cv = $('#inc-canvas');
    minR = Math.min(...NODES.map((x) => x.at[1])); maxR = Math.max(...NODES.map((x) => x.at[1]));
    minC = Math.min(...NODES.map((x) => x.at[0]));
    const maxC = Math.max(...NODES.map((x) => x.at[0]));
    const W = X(maxC) + PAD, H = Y(maxR) + PAD;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    let lines = '', nodes = '';
    NODES.forEach((x) => {
      if (!x.noline) x.from.forEach((f) => {
        const p = byId[f], x0 = X(p.at[0]), y0 = Y(p.at[1]), x1 = X(x.at[0]), y1 = Y(x.at[1]), my = (y0 + y1) / 2;
        lines += `<path data-l="${x.id}" data-f="${f}" d="M${x0} ${y0} C ${x0} ${my}, ${x1} ${my}, ${x1} ${y1}"/>`;
      });
      nodes += `<button type="button" class="inc-node${x.id === 'root' ? ' root' : ''}" data-n="${x.id}" style="left:${X(x.at[0])}px;top:${Y(x.at[1])}px"><b class="in-n">#${x.num}</b><b class="in-l"></b><span class="in-t"></span><span class="in-d"></span><span class="in-c"></span></button>`;
    });
    // names of the two main paths
    const lab = (t, c, r, f, cls) => `<span class="inc-lab ${cls}" data-for="${f}" style="left:${X(c)}px;top:${Y(r)}px">${t}</span>`;
    nodes += lab('PAWN LEGION', -1, -3.4, 'e1', 'pl') + lab('ROYAL PATH', 1, -3.4, 'k1', 'rp') + lab('SHARD TREE', 7, 0.75, 'boss', 'sd') + lab('QUEEN PATH', 6, -6.1, 'qa', 'sq') + lab('BUFF PATH', 8, -6.1, 'sa', 'sd');
    cv.innerHTML = `<svg class="inc-lines" width="${W}" height="${H}">${lines}</svg>${nodes}`;
    cv.addEventListener('click', (e) => {
      const b = e.target.closest('.inc-node');
      if (!b) return;
      const id = b.dataset.n, x = byId[id];
      if (sel === id && canBuy(x)) { buy(id); return; }   // tap the selected card again to buy it
      sel = id; renderTree();
      if (!owns(id) && !canBuy(x)) { sfx('deny'); const nb = $(`.inc-node[data-n="${id}"]`); nb.classList.add('bad'); setTimeout(() => nb.classList.remove('bad'), 650); }   // tapped while it can't be afforded: red flash
    });
    renderTree();
  }
  function setZoom(z) {
    zoom = Math.max(0.45, Math.min(1.3, z));
    const sc = $('#inc-scroll'), cv = $('#inc-canvas'), sz = $('#inc-sizer');
    if (!sc || !cv) return;
    const cx = (sc.scrollLeft + sc.clientWidth / 2) / (sz.offsetWidth || 1), cy = (sc.scrollTop + sc.clientHeight / 2) / (sz.offsetHeight || 1);
    const w0 = cv.offsetWidth, h0 = cv.offsetHeight;
    cv.style.transform = 'scale(' + zoom + ')'; cv.style.transformOrigin = '0 0';
    sz.style.width = w0 * zoom + 'px'; sz.style.height = h0 * zoom + 'px';
    sc.scrollLeft = cx * w0 * zoom - sc.clientWidth / 2; sc.scrollTop = cy * h0 * zoom - sc.clientHeight / 2;
  }
  /** the tree starts at the bottom, so show the bottom of it with the start card centred */
  function home() {
    setZoom(zoom);
    const sc = $('#inc-scroll');
    if (!sc) return;
    sc.scrollLeft = Math.max(0, X(1) * zoom - sc.clientWidth / 2);   // the gain path goes right, so centre a little to the right of the start
    sc.scrollTop = Math.max(0, Y(maxR) * zoom + 70 * zoom - sc.clientHeight);   // the bottom of the tree (the gain path goes below the start)
  }
  /** drag the tree with a mouse (a finger already scrolls it) */
  function panning() {
    const sc = $('#inc-scroll');
    let d = null;
    sc.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !e.target.closest('.inc-node')) d = { x: e.clientX, y: e.clientY, l: sc.scrollLeft, t: sc.scrollTop }; });
    window.addEventListener('pointermove', (e) => { if (d) { sc.scrollLeft = d.l - (e.clientX - d.x); sc.scrollTop = d.t - (e.clientY - d.y); } });
    window.addEventListener('pointerup', () => { d = null; });
    window.addEventListener('resize', () => { if (built) setZoom(zoom); });
  }
  const costHtml = (x) => {
    if (x.id === 'root') return 'Start';
    if (x.id === 'boss') return 'Fight';
    if (lv(x.id) >= maxOf(x)) return baseMax(x) > 1 || maxOf(x) > 1 ? 'MAX' : 'Owned';
    const c = nextCost(x);
    if (x.id === 'pr') { const g = kingsFor(); return g ? `+${g} king${g > 1 ? 's' : ''}` : `Needs ${x.cost} pawns`; }
    if (x.cur === 'king') return `<i class="inc-pawn" style="${pieceCss('king')}"></i>${c} king${c > 1 ? 's' : ''}`;
    if (x.cur === 'shard') return `<i class="inc-gem"></i>${c} shard${c > 1 ? 's' : ''}`;
    return `<i class="inc-pawn" style="${pieceCss('pawn')}"></i>${fmt(c)}`;
  };
  /** line colour group: the card's own path, or the path it comes from (Royal Court joins both) */
  const lineGroup = (x, f) => x.path || (byId[f] && byId[f].path) || '';
  function renderTree() {
    if (!S.seen && (owns('rc') || S.prestiges)) { S.seen = 1; save(); }   // once the prestige part of the tree has shown, it stays visible
    NODES.forEach((x) => {
      const b = $(`.inc-node[data-n="${x.id}"]`);
      if (!b) return;
      const l = lv(x.id), mx = maxOf(x), vis = visible(x), full = l >= mx;
      const bad = b.classList.contains('bad');
      const state = full ? 'own' : !vis ? 'lock hidden' : canBuy(x) ? 'can' : 'open';
      b.className = 'inc-node' + (x.id === 'root' ? ' root' : '') + (x.id === 'pr' || x.cur === 'king' ? ' kg' : '') + (x.path ? ' ' + x.path : '') + ' ' + state + (l > 0 && !full ? ' part' : '') + (sel === x.id ? ' sel' : '') + (bad ? ' bad' : '');
      $('.in-t', b).textContent = x.n;
      $('.in-d', b).textContent = x.d;
      $('.in-c', b).innerHTML = costHtml(x);
      $('.in-l', b).textContent = mx > 1 ? (full ? 'MAX' : l + '/' + mx) : '';   // level counter for cards you can buy more than once
    });
    document.querySelectorAll('.inc-lab').forEach((e) => e.classList.toggle('hidden', !visible(byId[e.dataset.for])));
    document.querySelectorAll('.inc-lines path').forEach((p) => {
      const x = byId[p.dataset.l], f = p.dataset.f;
      const show = visible(x) && (done(f) || ((x.id === 'p1' || x.id === 'pr') && visible(byId[f])));
      const st2 = !show ? 'hidden' : owns(x.id) ? 'own' : unlocked(x) ? 'open pulse' : 'open';   // the next card on a path pulses gently
      p.setAttribute('class', lineGroup(x, f) + ' ' + st2);
    });
    info(); head();
  }
  /** how many levels of x you could buy right now with what you have */
  function affordable(x) {
    let w = wallet(x), l = lv(x.id), n = 0;
    while (l < maxOf(x) && costAt(x, l) <= w) { w -= costAt(x, l); l++; n++; }
    return n;
  }
  function info() {
    const el = $('#inc-info');
    const x = byId[sel];
    if (!x || !visible(x)) { el.innerHTML = '<span class="ii-m">Tap an upgrade to see what it does. Tap it again to buy it. Drag to look around, + and &minus; zoom.</span>'; return; }
    const l = lv(x.id), mx = maxOf(x), left = mx - l;
    let r;
    if (x.id === 'boss') {
      const cd = bossCd(), cost = bossCost();
      r = st && st.boss ? '<span class="ii-m">The fight is on!</span>' : cd > 0 ? `<span class="ii-m">The Queen rests: <b>${Math.floor(cd / 60000)}:${String(Math.ceil(cd / 1000) % 60).padStart(2, '0')}</b></span>` : S.kings >= cost ? `<button type="button" class="inc-buy" id="inc-buy">Challenge &middot; <i class="inc-pawn" style="${pieceCss('king')}"></i>${cost} king${cost > 1 ? 's' : ''}</button>` : `<span class="ii-m">Needs <b>${cost}</b> king${cost > 1 ? 's' : ''} to challenge</span>`;
      el.innerHTML = `<span class="ii-t"><b>#${x.num} ${x.n}</b> <i class="ii-lv">Queen LV ${S.bossWins + 1}</i> Survive ${Math.round((BOSS_MS - stats().bosscut) / 1000)}s against the Queen: her health bar is the timer. Any hit and you lose. Win for shards. She gets stronger and costs more every time you beat her (won ${S.bossWins}x).</span><span class="ii-r">${r}</span>`;
      const bb = $('#inc-buy'); if (bb) bb.onclick = bossStart;
      return;
    }
    if (l >= mx) r = '<span class="ii-ok">' + (mx > 1 ? 'MAX' : 'Owned') + '</span>';
    else if (!unlocked(x)) r = `<span class="ii-m">Needs <b>${x.from.filter((f) => !done(f)).concat(x.need || []).filter((f) => !owns(f) || x.from.includes(f)).map((f) => byId[f].n).join(' and ')}</b> first</span>`;
    else if (x.id === 'pr') r = kingsFor() >= 1 ? `<button type="button" class="inc-buy" id="inc-buy">Prestige &middot; +${kingsFor()} <i class="inc-pawn" style="${pieceCss('king')}"></i></button>` : `<span class="ii-m">Need <b>${x.cost - S.pawns}</b> more pawns (${x.cost})</span>`;
    else if (wallet(x) >= nextCost(x)) {
      const n = affordable(x);
      r = `<button type="button" class="inc-buy" id="inc-buy">Buy &middot; ${costHtml(x)}</button>` + (left > 1 && n > 1 ? `<button type="button" class="inc-buy" id="inc-buymax">Buy max (${n})</button>` : '');
    } else r = `<span class="ii-m">Need <b>${fmt(nextCost(x) - wallet(x))}</b> more ${x.cur === 'king' ? 'kings' : x.cur === 'shard' ? 'shards' : 'pawns'} (${fmt(nextCost(x))})</span>`;
    const extra = x.id === 'pr' ? ` Kings = floor(log10(pawns / 10) * ${stats().kmult}).` : '';
    const lvTxt = mx > 1 ? ` <i class="ii-lv">Level ${l}/${mx}</i>` : '';
    el.innerHTML = `<span class="ii-t"><b>#${x.num} ${x.n}</b>${lvTxt} ${x.more || x.d}.${extra}</span><span class="ii-r">${r}</span>`;
    const bb = $('#inc-buy'); if (bb) bb.onclick = () => buy(x.id);
    const bm = $('#inc-buymax'); if (bm) bm.onclick = () => buyMax(x.id);
  }
  function head() {
    const s = stats();
    $('#inc-stats').innerHTML = `<span><b>${fmt(gainOf(s))}</b>/capture</span><span><b>${s.cap}</b> pawn${s.cap > 1 ? 's' : ''} at once</span><span><b>${secs(s.delay)}</b> spawn</span><span><b>${secs(s.cdTime)}</b> king</span>${s.moves > 1 ? `<span><b>${s.moves}</b> moves per cooldown</span>` : ''}${s.n > 8 ? `<span><b>${s.n}x${s.n}</b> board</span>` : ''}${s.ortho ? `<span>straight only, <b>${s.reach}</b> squares</span>` : s.reach > 1 ? `<span><b>${s.reach}</b> squares</span>` : ''}${s.shoot ? `<span><b>${Math.round(s.shoot * 100)}%</b> shooters</span>` : ''}${s.scared ? `<span><b>${Math.round(s.scared * 100)}%</b> scared</span>` : ''}<span>${S.caught} captured</span>`;
    $('#inc-kings').textContent = S.kings; $('#inc-crown').classList.toggle('hidden', !S.kings && !S.prestiges);
    $('#inc-shards').textContent = S.shards; $('#inc-shardbox').classList.toggle('hidden', !owns('qs') && !S.shards);
    const cb = $('#inc-cheap'); if (cb) cb.disabled = !cheapest();
  }
  /** pay for one level (no screen updates yet) */
  function payLevel(x) {
    const c = nextCost(x);
    if (x.cur === 'king') S.kings -= c; else if (x.cur === 'shard') S.shards -= c; else S.pawns -= c;
    S.owned[x.id] = lv(x.id) + 1;
  }
  /** what changed in the game after buying: cooldown, extra moves, board size, pawns at once, the Rook */
  function afterBuy(before) {
    save(); sfx('buy');
    const s = stats();
    st.cdMax = s.cdTime;
    if (s.moves > before.moves && st.cd <= 0) st.ch = Math.min(s.moves, st.ch + (s.moves - before.moves));
    if (s.n !== before.n) setN(s.n, true);
    const plain = (a) => a.filter((q) => !q.kn).length;   // the Knight is extra: it does not count towards the max pawns
    while (!st.boss && plain(st.pawns) + plain(st.pending) < s.cap && pick() >= 0) queue(500);
    renderTree(); paint();
  }
  function pulseCard(id) { const b = $(`.inc-node[data-n="${id}"]`); if (b) { b.classList.remove('bought'); void b.offsetWidth; b.classList.add('bought'); } }
  function buy(id) {
    const x = byId[id];
    if (!canBuy(x)) { sfx('deny'); shake($(`.inc-node[data-n="${id}"]`)); return; }
    if (id === 'pr') { prestige(); return; }
    const before = stats();
    payLevel(x);
    if (id === 'qs') S.owned.boss = 1;   // the Shard tree opens
    afterBuy(before); pulseCard(id);
    if (id === 'qs') showBoss();
  }
  /** scroll the tree to the Challenge Boss card */
  function showBoss() {
    const b = $('.inc-node[data-n="boss"]'), sc = $('#inc-scroll');
    if (!b || !sc) return;
    sel = 'boss'; renderTree();
    sc.scrollTo({ left: Math.max(0, b.offsetLeft * zoom - sc.clientWidth / 2), top: Math.max(0, b.offsetTop * zoom - sc.clientHeight / 2), behavior: 'smooth' });
  }
  /** buy as many levels of this card as you can afford */
  function buyMax(id) {
    const x = byId[id];
    if (!canBuy(x) || id === 'pr') { sfx('deny'); shake($(`.inc-node[data-n="${id}"]`)); return; }
    const before = stats();
    while (canBuy(x)) payLevel(x);
    afterBuy(before); pulseCard(id);
  }
  /** the cheapest pawn upgrade you can afford right now (king upgrades are paid in kings, so they are left out) */
  function cheapest() {
    let best = null, bc = Infinity;
    NODES.forEach((x) => {
      if (x.cur || x.id === 'pr' || !visible(x) || !canBuy(x)) return;
      const c = nextCost(x);
      if (c < bc) { bc = c; best = x; }
    });
    return best;
  }
  function buyCheapest() {
    const x = cheapest();
    if (!x) { sfx('deny'); toast('Nothing you can afford'); return; }
    sel = x.id; buy(x.id);
    toast('Bought ' + x.n);
  }
  function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  /** Prestige: pawns become kings, pawns and the normal upgrades reset, prestige upgrades stay */
  function prestige() {
    const g = kingsFor();
    if (g < 1) return;
    if (st && st.boss) { toast('Not during the Queen fight'); return; }
    if (!window.confirm(`Prestige: your ${fmt(S.pawns)} pawns become ${g} king${g > 1 ? 's' : ''}. Pawns and the normal upgrades reset, prestige upgrades stay. Do it?`)) return;
    const keep = { root: 1 };
    NODES.forEach((x) => { if (x.pres && owns(x.id)) keep[x.id] = 1; });
    S.kings += g; S.prestiges++; S.pawns = 0; S.run = 0; S.owned = keep; sel = '';
    save(); fresh(); renderTree(); paint();
    sfx('prestige');
    toast(`Prestige! +${g} king${g > 1 ? 's' : ''}`);
    showFirstKing();
  }

  /** after prestiging: scroll the tree to the first king upgrade you can buy and select it */
  function showFirstKing() {
    const x = NODES.find((n) => n.cur === 'king' && visible(n) && lv(n.id) < maxOf(n) && unlocked(n));
    const sc = $('#inc-scroll');
    if (!x || !sc) return;
    sel = x.id; renderTree();
    sc.scrollTo({ left: Math.max(0, X(x.at[0]) * zoom - sc.clientWidth / 2), top: Math.max(0, Y(x.at[1]) * zoom - sc.clientHeight / 2), behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------ playing */
  /** can the king go from a to b: a straight line (row, column or diagonal) no longer than its reach with no wall in the way, or a knight leap */
  function reaches(a, b, s) {
    if (st && st.walls.has(b)) return false;   // walls cannot be entered
    const dx = fi(b) - fi(a), dy = ri(b) - ri(a), ax = Math.abs(dx), ay = Math.abs(dy);
    if (!dx && !dy) return false;
    if (s.knight && ((ax === 1 && ay === 2) || (ax === 2 && ay === 1))) return true;   // a knight leap jumps over walls
    if (s.ortho && dx && dy) return false;   // straight only: no diagonals at all
    if (!(Math.max(ax, ay) <= s.reach && (!dx || !dy || ax === ay))) return false;
    for (let i = 1; i < Math.max(ax, ay); i++) if (st && st.walls.has(sqIdx(fi(a) + Math.sign(dx) * i, ri(a) + Math.sign(dy) * i))) return false;   // a wall in the way
    return true;
  }
  function tap(sq) {
    if (!st) return;
    const s = stats();
    if (!reaches(st.king, sq, s)) return;
    if (st.pawns.some((p) => p.sq === sq && p.kn && p.ph !== 'dizzy')) { sfx('deny'); return; }   // a Knight can only be taken while it is dizzy
    if (st.cd > 0) { sfx('deny'); shake($('.inc-king')); return; }
    go(sq);
    const h = $('#inc-hint'); if (h && S.caught > 2) h.textContent = 'Upgrades are in the tree on the right: it starts at the bottom and grows upward.';
  }
  function go(sq) {
    const s = stats();
    const i = st.pawns.findIndex((p) => p.sq === sq);
    const kEl = $('.inc-king'), from = kEl ? kEl.getBoundingClientRect() : null;
    st.king = sq;
    let captured = false;
    if (i >= 0) {
      const p = st.pawns.splice(i, 1)[0];
      captured = true;
      if (st.boss) { pop(sq, 'x', ''); burst(sq); sfx('capture', 0); }   // the Queen's helpers pay nothing
      else if (p.tr) {                                                    // a trapped pawn pays nothing and goes off at once
        pop(sq, '0', 'bad'); boomAt(sq); queue(s.delay);
        if (hurt(gainOf(s, 2, true))) return;
      } else {
        S.caught++; S.run++;
        const gain = p.kn ? gainOf(s) * 4 : p.rk ? gainOf(s) * 3 : p.sc ? gainOf(s) * 2 : gainOf(s, p.sh ? 2 : 0);
        S.pawns += gain; save();
        queue(p.kn ? s.delay * 2 + 3000 : s.delay, p.kn ? 'kn' : undefined);
        pop(sq, '+' + fmt(gain), p.sh || p.rk || p.sc || p.kn ? 'lucky' : '');
        sfx('capture', Math.min(8, st.combo = (st.T - (st.lastCap || -1e9) < 3000 ? (st.combo || 0) + 1 : 0))); st.lastCap = st.T;
        burst(sq);
        renderTree();
        checkMilestone();
      }
    }
    if (i < 0) sfx('move');
    if (!(captured && s.freecap)) st.ch--;   // a move used (Hunter's Rhythm: not when you capture); when none are left the cooldown starts
    st.cdMax = s.cdTime;
    st.cd = st.ch > 0 ? 0 : st.cdMax;
    paint();
    hop(from);
  }
  function toast(t) {
    const w = $('.inc-boardwrap'); if (!w) return;
    const e = document.createElement('div'); e.className = 'inc-toast'; e.textContent = t; w.appendChild(e); setTimeout(() => e.remove(), 2200);
  }
  function pop(sq, text, cls) {
    const cell = $(`#inc-board .square[data-s="${sq}"]`);
    if (!cell) return;
    const e = document.createElement('span'); e.className = 'inc-pop ' + (cls || ''); e.textContent = text;
    cell.appendChild(e); setTimeout(() => e.remove(), 950);
  }
  /** pixel burst on a capture: square bits fly out in steps, plus an optional puff sprite (inc-dust.png, 4 frames) */
  function burst(sq) {
    const cell = $(`#inc-board .square[data-s="${sq}"]`);
    if (!cell) return;
    const cols = ['#fff6c8', '#ffd34d', '#ff9a3d', '#ffffff'];
    for (let i = 0; i < 8; i++) {
      const e = document.createElement('i'); e.className = 'inc-px';
      const a = (i / 8) * Math.PI * 2 + 0.2, d = 110 + (i % 2) * 40;
      e.style.setProperty('--dx', Math.round(Math.cos(a) * d) + '%'); e.style.setProperty('--dy', Math.round(Math.sin(a) * d) + '%');
      e.style.background = cols[i % cols.length];
      cell.appendChild(e); setTimeout(() => e.remove(), 520);
    }
    const pf = document.createElement('i'); pf.className = 'inc-puff'; cell.appendChild(pf); setTimeout(() => pf.remove(), 420);
  }
  /** the board flashes red and shakes when you are hit */
  function hurtFx() {
    const w = $('.inc-boardwrap'); if (!w) return;
    w.classList.remove('inc-hurt'); void w.offsetWidth; w.classList.add('inc-hurt');
    setTimeout(() => w.classList.remove('inc-hurt'), 420);
  }
  /** the king hops to its new square in steps instead of jumping (call with the king's old position) */
  function hop(from) {
    const k = $('.inc-king');
    if (!k || !from) return;
    const r = k.getBoundingClientRect();
    const dx = from.left - r.left, dy = from.top - r.top;
    if (!dx && !dy) return;
    k.style.transition = 'none'; k.style.transform = `translate(${dx}px,${dy}px)`;
    void k.offsetWidth;
    k.style.transition = 'transform .16s steps(5)'; k.style.transform = '';
  }
  /** a waiting pawn appears (if the king stands there it takes another free square). Pawns and bishops fade after 20s; the Rook and the Knight stay */
  function spawnAt(sq, rk, kn) {   // (rk is not used any more: Rooks are a 10% roll on normal spawns)
    if (sq === st.king || st.walls.has(sq) || st.pawns.some((p) => p.sq === sq)) { sq = pick(); if (sq < 0) return; }
    const s = stats();
    if (kn) { st.pawns.push({ sq, kn: true, ph: 'hunt', n: 0, next: st.T + 1500 }); sfx('spawnShooter'); return; }
    const rkr = s.rook && Math.random() < 0.1;   // from milestone 4, 1 in 10 spawns is a Rook
    if (rkr) { st.pawns.push({ sq, rk: true, next: st.T + 2500, exp: st.T + 20000 }); sfx('spawnShooter'); return; }
    const sh = Math.random() < s.shoot;
    const sc = !sh && Math.random() < s.scared;
    const tr = !sh && !sc && Math.random() < s.trap;
    st.pawns.push({ sq, sh, sc, tr, next: st.T + (sc ? 4000 : shotGap(s)), exp: st.T + 20000 });
    sfx(sh ? 'spawnShooter' : 'spawn');
  }
  const shotGap = (s) => Math.max(2200, 5000 - 280 * pw(s.ms, BISHOPS_AT));   // bishops fire faster every milestone
  const rookGap = (s) => Math.max(1100, 2500 - 160 * pw(s.ms, ROOK_AT));       // and the Rook sweeps more often
  /** a Scared pawn steps to the free neighbouring square that is furthest from the king (stays put if it is already as far as it can get) */
  function flee(p) {
    const far = (q) => Math.max(Math.abs(fi(q) - fi(st.king)), Math.abs(ri(q) - ri(st.king))) * 100 + Math.hypot(fi(q) - fi(st.king), ri(q) - ri(st.king));
    const waiting = new Set(st.pending.map((x) => x.sq));
    let best = p.sq, bv = far(p.sq);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const f = fi(p.sq) + dx, r = ri(p.sq) + dy;
      if ((!dx && !dy) || f < 0 || r < 0 || f >= N || r >= N) continue;
      const q = sqIdx(f, r);
      if (q === st.king || st.walls.has(q) || waiting.has(q) || st.pawns.some((o) => o.sq === q)) continue;
      if (far(q) > bv) { bv = far(q); best = q; }
    }
    if (best === p.sq) return false;
    p.sq = best; return true;
  }
  /** the king takes a hit: pawns are lost (in the Queen fight any hit ends the fight). Returns true when the fight ended */
  function hurt(loss) {
    if (st.boss) return bossHit();
    loss = Math.min(S.pawns, Math.max(1, Math.round(loss)));
    S.pawns -= loss; save();
    pop(st.king, '-' + fmt(loss), 'bad'); sfx('hurt'); hurtFx(); renderTree(); paint();
    return false;
  }
  /** A Rook flashes the king's row OR column (never both at once; from milestone 7 also a random parallel lane per 3 milestones); a moment later a rook sweeps across it from a random end */
  function sweep(s) {
    const row = Math.random() < 0.5;
    sweepOne(s, row, row ? ri(st.king) : fi(st.king));
    for (let i = 0; i < Math.floor(pw(s.ms, ROOK_AT) / 3); i++) sweepOne(s, row, Math.floor(Math.random() * N));
  }
  function sweepOne(s, row, idx) {
    const dir = Math.random() < 0.5 ? 1 : -1, k = pw(s.ms, ROOK_AT);
    const w = $('#inc-shots'); if (!w) return;
    const lane = document.createElement('i'); lane.className = 'inc-lane';
    if (row) { lane.style.cssText = `left:0;width:100%;top:${(N - 1 - idx) / N * 100}%;height:${100 / N}%`; }
    else { lane.style.cssText = `top:0;height:100%;left:${idx / N * 100}%;width:${100 / N}%`; }
    const el = document.createElement('i'); el.className = 'inc-shot inc-sw'; el.setAttribute('style', pieceCss('rook')); el.style.display = 'none';
    w.appendChild(lane); w.appendChild(el);
    // stronger every milestone: shorter warning, faster sweep, bigger hit
    st.sweeps.push({ row, idx, dir, t: 0, warn: Math.max(420, 700 - 35 * k), spd: 5 + 0.25 * k, pos: dir > 0 ? -0.5 : N + 0.5, loss: gainOf(s, 2, true) * (1 + 0.15 * k), hit: false, lane, el });
    sfx('warn');
  }
  /** moves the sweeping rooks: warning first, then a fast sweep that hurts the king if it is still on the lane */
  function moveSweeps(dt) {
    const kx = fi(st.king) + 0.5, ky = ri(st.king) + 0.5;
    for (let i = st.sweeps.length - 1; i >= 0; i--) {
      const h = st.sweeps[i];
      h.t += dt;
      if (h.t < h.warn) continue;                                // still warning
      if (h.lane) { h.lane.remove(); h.lane = null; h.el.style.display = ''; sfx('fire'); }
      h.pos += h.dir * h.spd * dt / 1000;                          // squares per second
      const along = h.row ? kx : ky, on = h.row ? ri(st.king) === h.idx : fi(st.king) === h.idx;
      if (!h.hit && on && Math.abs(h.pos - along) < 0.6) {
        h.hit = true;
        if (hurt(h.loss)) return;
      }
      if (h.pos < -0.7 || h.pos > N + 0.7) { h.el.remove(); st.sweeps.splice(i, 1); continue; }
      const x = h.row ? h.pos : h.idx + 0.5, y = h.row ? h.idx + 0.5 : h.pos;
      h.el.style.left = (x / N * 100) + '%'; h.el.style.top = ((N - y) / N * 100) + '%';
    }
  }
  /** a Shooter fires a bouncy pawn from its square in a random diagonal-ish direction; it bounces off the edges and walls and vanishes after 6 bounces. Faster and harder every milestone */
  function fire(p, s) {
    const k = pw(s.ms, BISHOPS_AT), sp = 4.2 + 0.2 * k;
    const a = (20 + Math.random() * 50) * Math.PI / 180, qd = Math.floor(Math.random() * 4);
    const vx = Math.cos(a) * (qd & 1 ? -1 : 1) * sp, vy = Math.sin(a) * (qd & 2 ? -1 : 1) * sp;   // squares per second
    const el = document.createElement('i'); el.className = 'inc-shot'; el.setAttribute('style', pieceCss('pawn'));
    const w = $('#inc-shots'); if (w) w.appendChild(el);
    sfx('fire');
    st.shots.push({ x: fi(p.sq) + 0.5, y: ri(p.sq) + 0.5, vx, vy, b: 0, loss: gainOf(s, 2, true) / 2 * (1 + 0.12 * k), el });
  }
  /** moves the bouncy pawns, bounces them off the edges and walls and checks for the king */
  function moveShots(dt) {
    const k = { x: fi(st.king) + 0.5, y: ri(st.king) + 0.5 };
    for (let i = st.shots.length - 1; i >= 0; i--) {
      const h = st.shots[i];
      // walls: bounce off the side that was hit (a corner flips both ways)
      const wallAt = (x, y) => x >= 0 && y >= 0 && x < N && y < N && st.walls.has(sqIdx(Math.floor(x), Math.floor(y)));
      const sx = Math.sign(h.vx), sy = Math.sign(h.vy), nx = h.x + h.vx * dt / 1000, ny = h.y + h.vy * dt / 1000;
      const hitX = wallAt(nx + sx * 0.3, h.y), hitY = wallAt(h.x, ny + sy * 0.3), corner = !hitX && !hitY && wallAt(nx + sx * 0.3, ny + sy * 0.3);
      let hit = false;
      if (hitX || corner) { h.vx = -h.vx; hit = true; } else h.x = nx;
      if (hitY || corner) { h.vy = -h.vy; hit = true; } else h.y = ny;
      if (h.x < 0.35) { h.x = 0.35; h.vx = Math.abs(h.vx); hit = true; } else if (h.x > N - 0.35) { h.x = N - 0.35; h.vx = -Math.abs(h.vx); hit = true; }
      if (h.y < 0.35) { h.y = 0.35; h.vy = Math.abs(h.vy); hit = true; } else if (h.y > N - 0.35) { h.y = N - 0.35; h.vy = -Math.abs(h.vy); hit = true; }
      if (hit) { h.b++; sfx('bounce'); }
      let gone = h.b >= 6;
      if (Math.abs(h.x - k.x) < 0.5 && Math.abs(h.y - k.y) < 0.5) {   // it hit the king
        h.el.remove(); st.shots.splice(i, 1);
        if (hurt(h.loss)) return;
        continue;
      }
      if (gone) { h.el.remove(); st.shots.splice(i, 1); continue; }
      h.el.style.left = (h.x / N * 100) + '%'; h.el.style.top = ((N - h.y) / N * 100) + '%';
    }
  }

  /** the Knight: 3 jumps toward the king (0.4s apart), then it is dizzy for 8s and can be taken. Stronger every milestone. A jump that lands on the king is a hit */
  function knightTick(p, s) {
    const k = pw(s.ms, KNIGHT_AT);
    if (p.ph === 'dizzy') { if (st.T >= p.next) { p.ph = 'hunt'; p.n = 0; p.next = st.T + 900; return true; } return false; }
    if (st.T < p.next) return false;
    const f0 = fi(p.sq), r0 = ri(p.sq), kf = fi(st.king), kr = ri(st.king);
    const taken = new Set(st.pawns.filter((o) => o !== p).map((o) => o.sq).concat(st.pending.map((o) => o.sq)));
    let best = -1, bd = 1e9;
    [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].forEach(([dx, dy]) => {
      const f = f0 + dx, r = r0 + dy;
      if (f < 0 || r < 0 || f >= N || r >= N) return;
      const q = sqIdx(f, r);
      if (st.walls.has(q) || taken.has(q)) return;
      const d = Math.hypot(f - kf, r - kr) + Math.random() * 0.01;
      if (d < bd) { bd = d; best = q; }
    });
    p.n++;
    const dizzy = () => { p.ph = 'dizzy'; p.next = st.T + Math.max(4500, 8000 - 300 * k); };
    if (best === st.king) {                       // it jumps onto the king: a hit, then it is dizzy where it stands
      dizzy(); sfx('jump');
      const dead = hurt(gainOf(s, 2, true) * (1 + 0.2 * k));
      return !dead;
    }
    if (best >= 0) { p.sq = best; sfx('jump'); }
    if (p.n >= 3 || best < 0) dizzy(); else p.next = st.T + Math.max(250, 400 - 20 * k);
    return true;
  }
  /** a trapped pawn goes off: the 3x3 around it flashes, and the king is hurt if it stands in it */
  function boomAt(sq) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const f = fi(sq) + dx, r = ri(sq) + dy;
      if (f < 0 || r < 0 || f >= N || r >= N) continue;
      const c = $(`#inc-board .square[data-s="${sqIdx(f, r)}"]`);
      if (c) { c.classList.add('inc-boom'); setTimeout(() => c.classList.remove('inc-boom'), 450); }
    }
    sfx('boom');
  }
  function trapTick(s) {
    let changed = false;
    st.pawns.slice().forEach((p) => {
      if (!p.tr) return;
      const near = Math.max(Math.abs(fi(p.sq) - fi(st.king)), Math.abs(ri(p.sq) - ri(st.king)));
      if (!p.arm && near <= 2) { p.arm = st.T + 2000; p.beep = st.T; changed = true; }
      if (!p.arm) return;
      if (st.T >= p.beep) { sfx('warn'); p.beep += 450; }
      if (st.T >= p.arm) {
        st.pawns.splice(st.pawns.indexOf(p), 1); queue(s.delay); changed = true;
        boomAt(p.sq);
        if (Math.max(Math.abs(fi(p.sq) - fi(st.king)), Math.abs(ri(p.sq) - ri(st.king))) <= 1) hurt(gainOf(s, 2, true));
      }
    });
    return changed;
  }

  /** the DVD square: bounces around ignoring walls; each corner hit adds 1 to the number over its head and pays pawns */
  const DVD_V = [2, 1.5];   // squares per second (the 4:3 ratio makes it hit a corner every 4 sideways trips)
  function dvdTick(dt, s) {
    const w = $('#inc-shots');
    if (!s.dvd || !w) { if (st.dvd) { if (st.dvd.el) st.dvd.el.remove(); st.dvd = null; } return; }
    if (!st.dvd) {
      const el = document.createElement('i'); el.className = 'inc-dvd'; el.innerHTML = '<b>0</b>'; w.appendChild(el);
      st.dvd = { u: 0, v: 0, n: 0, x: 0.5, y: 0.5, el };
    }
    const d = st.dvd, L = N - 1;
    const u0 = Math.floor(d.u + 1e-6), v0 = Math.floor(d.v + 1e-6);
    d.u += DVD_V[0] * dt / 1000 / L; d.v += DVD_V[1] * dt / 1000 / L;
    if (Math.floor(d.u + 1e-6) > u0 && Math.floor(d.v + 1e-6) > v0) {   // both walls at once: a corner
      d.n++;
      const pay = gainOf(s, 0, true) * 3 * s.dvd * Math.min(d.n, 10);
      S.pawns += pay; save(); d.el.firstChild.textContent = d.n;
      const f = Math.round(d.u) % 2 ? N - 1 : 0, r = Math.round(d.v) % 2 ? N - 1 : 0;
      pop(sqIdx(f, r), '+' + fmt(pay), 'lucky'); sfx('capture', 4); renderTree(); paint();
    }
    const tri = (z) => { const m = ((z % 2) + 2) % 2; return m <= 1 ? m : 2 - m; };
    d.x = 0.5 + tri(d.u) * L; d.y = 0.5 + tri(d.v) * L;
    d.el.style.left = (d.x / N * 100) + '%'; d.el.style.top = ((N - d.y) / N * 100) + '%';
  }

  /* ------------------------------------------------------------------ the Queen boss fight: survive 30s in an arena, her health bar is the timer */
  const BOSS_MS = 30000, BOSS_CD = 120000;
  const bossCost = () => Math.max(1, 1 + S.bossWins - stats().bosscheap);                                   // kings to challenge: 1, then 1 more after every win
  const bossCd = () => Math.max(0, BOSS_CD - (Date.now() - (S.bossAt || 0)));   // 2 minutes between fights
  const cellEl = (q) => $(`#inc-board .square[data-s="${q}"]`);
  const setCls = (cells, cls, on) => cells.forEach((q) => { const c = cellEl(q); if (c) c.classList.toggle(cls, on); });
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const place = (el, q) => { el.style.left = ((fi(q) + 0.5) / N * 100) + '%'; el.style.top = ((N - ri(q) - 0.5) / N * 100) + '%'; };
  /** every square on the straight line through q in direction dx,dy, from one edge of the board to the other */
  function lineCells(q, dx, dy) {
    let f = fi(q), r = ri(q);
    while (f - dx >= 0 && f - dx < N && r - dy >= 0 && r - dy < N) { f -= dx; r -= dy; }
    const out = [];
    while (f >= 0 && f < N && r >= 0 && r < N) { out.push(sqIdx(f, r)); f += dx; r += dy; }
    return out;
  }
  /** a big pixel text that pops over the board for a moment */
  function banner(t, cls) {
    const w = $('.inc-boardwrap'); if (!w) return;
    const e = document.createElement('div'); e.className = 'inc-banner ' + (cls || ''); e.textContent = t;
    w.appendChild(e); setTimeout(() => e.remove(), 1700);
  }
  function bossUi(on) {
    const w = $('.inc-boardwrap'), b = $('#inc-bossbar');
    if (w) w.classList.toggle('inc-bossing', !!on);
    if (b) b.classList.toggle('hidden', !on);
    const ms = $('#inc-ms'); if (ms) ms.classList.toggle('hidden', !!on);
    const q = $('#inc-bq'); if (q) q.setAttribute('style', pieceCss('queen'));
    const bn = $('#inc-bn'); if (bn && st && st.boss) bn.textContent = 'QUEEN LV ' + (st.boss.L + 1) + (st.boss.shield ? ' + SHIELD' : '');
    if (on && st && st.boss) banner('QUEEN LV ' + (st.boss.L + 1), 'warn');
    const h = $('#inc-hint'); if (h && on) h.textContent = 'Survive ' + Math.round(st.boss.ms / 1000) + 's! Stay off the red squares and lanes. Any hit and you lose.';
  }
  /** 1 to 3 shards (up to 5 with Shard Vein); Lucky Shards rolls twice and keeps the higher; Shard Boost adds 50% */
  function rollShards(s) {
    const roll = () => 1 + Math.floor(Math.random() * s.shardmax);
    let n = roll();
    if (s.shardluck) n = Math.max(n, roll());
    return Math.ceil(n * s.shardx) + s.shardadd;
  }
  function bossStart() {
    if (!st || st.boss) return;
    const cost = bossCost();
    if (bossCd() > 0) { sfx('deny'); toast('The Queen is resting'); return; }
    if (S.kings < cost) { sfx('deny'); toast('Not enough kings'); return; }
    if (!window.confirm(`Challenge the Queen for ${cost} king${cost > 1 ? 's' : ''}? Survive ${Math.round((BOSS_MS - stats().bosscut) / 1000)}s. Any hit ends the fight and the king${cost > 1 ? 's are' : ' is'} spent. Win to get shards.`)) return;
    S.kings -= cost; S.bossAt = Date.now(); save();
    st.shots.forEach((h) => h.el.remove()); st.shots = [];
    st.sweeps.forEach((h) => { if (h.lane) h.lane.remove(); h.el.remove(); }); st.sweeps = [];
    const s1 = stats();
    st.boss = { L: S.bossWins, t0: st.T, ms: BOSS_MS - s1.bosscut, shield: !!s1.shield, grace: 0, warnx: s1.warnx, nextAtk: st.T + 1800, nextB: st.T + 5000, nextR: st.T + 9000, hz: [], stash: { pawns: st.pawns, pending: st.pending } };
    st.pawns = []; st.pending = [];
    if (st.dvd && st.dvd.el) st.dvd.el.style.display = 'none';
    st.cd = 0; st.ch = stats().moves;
    bossUi(true); sfx('warn'); renderTree(); paint();
  }
  /** the fight is over: win = she is beaten (shards), otherwise you were hit. Puts the normal game back where it was */
  function bossEnd(win) {
    const b = st.boss;
    if (!b) return true;
    b.hz.forEach((h) => { setCls(h.cells, 'inc-hzw', false); setCls(h.cells, 'inc-hzp', false); setCls(h.cells, 'inc-hzh', false); if (h.el) h.el.remove(); });
    st.shots.forEach((h) => h.el.remove()); st.shots = [];
    st.sweeps.forEach((h) => { if (h.lane) h.lane.remove(); h.el.remove(); }); st.sweeps = [];
    const d = st.T - b.t0;
    st.pawns = b.stash.pawns; st.pending = b.stash.pending;
    st.pending.forEach((q) => { q.at += d; q.start += d; });
    st.pawns.forEach((p) => { if (p.next != null) p.next += d; if (p.exp) p.exp += d; });
    st.nextInt += d;
    st.boss = null;
    st.walls = wallsFor(st.M, N); st.walls.delete(st.king);
    if (st.dvd && st.dvd.el) st.dvd.el.style.display = '';
    S.bossAt = Date.now();
    if (win) { const n = rollShards(stats()); S.shards += n; S.bossWins++; sfx('prestige'); toast(`Queen defeated! +${n} shard${n > 1 ? 's' : ''}`); banner('QUEEN DEFEATED', 'win'); }
    else { sfx('hurt'); hurtFx(); toast('The Queen got you!'); banner('YOU LOSE', 'lose'); }
    save(); bossUi(false); renderTree(); paint();
    return true;
  }
  /** the king got hit in the Queen fight: the Royal Shield blocks the first one, anything else ends the fight. Returns true when the fight ended */
  function bossHit() {
    const b = st.boss; if (!b) return false;
    if (st.T < (b.grace || 0)) return false;
    if (b.shield) {
      b.shield = false; b.grace = st.T + 1500; sfx('hurt'); hurtFx(); toast('Royal Shield blocked a hit!');
      const bn = $('#inc-bn'); if (bn) bn.textContent = 'QUEEN LV ' + (b.L + 1);
      return false;
    }
    bossEnd(false); return true;
  }
  function mkHz(kind, cells, o) {
    st.boss.hz.push({ kind, cells, warn: o.warn, step: o.step || 0, hold: o.hold || 400, t: -(o.delay || 0), head: o.head, el: null, shown: false, on: false, last: -1 });
  }
  function endHz(h) {
    setCls(h.cells, 'inc-hzw', false); setCls(h.cells, 'inc-hzp', false); setCls(h.cells, 'inc-hzh', false);
    if (h.kind === 'pop') { h.cells.forEach((q) => st.walls.delete(q)); st.walls.delete(st.king); paint(); }
    if (h.el) h.el.remove();
    st.boss.hz.splice(st.boss.hz.indexOf(h), 1);
  }
  /** walls pop up on the warned squares for a few seconds; the king loses if one pops up on it */
  function popOn(h) {
    if (h.cells.includes(st.king)) { if (bossHit()) return true; h.cells = h.cells.filter((c) => c !== st.king); }
    h.cells.forEach((q) => { st.walls.add(q); const i = st.pawns.findIndex((p) => p.sq === q); if (i >= 0) st.pawns.splice(i, 1); });
    sfx('boom'); paint();
    return false;
  }
  /** warnings (red squares with an X), then the attack itself: lanes and rain move cell by cell, the rest flash for a moment. Touching a lit square ends the fight */
  function hzTick(dt) {
    const b = st.boss;
    for (let i = b.hz.length - 1; i >= 0; i--) {
      const h = b.hz[i];
      h.t += dt;
      if (h.t < 0) continue;
      if (!h.shown) { h.shown = true; setCls(h.cells, h.kind === 'pop' ? 'inc-hzp' : 'inc-hzw', true); sfx('warn'); }
      if (h.t < h.warn) continue;
      if (!h.on) {
        h.on = true; setCls(h.cells, 'inc-hzw', false); setCls(h.cells, 'inc-hzp', false); sfx('fire');
        if (h.kind === 'pop' && popOn(h)) return true;
        if (h.head) { h.el = document.createElement('i'); h.el.className = 'inc-shot inc-hzhead'; h.el.setAttribute('style', pieceCss(h.head)); const w = $('#inc-shots'); if (w) w.appendChild(h.el); }
      }
      const a = h.t - h.warn;
      if (h.kind === 'pop') { if (a > h.hold) endHz(h); continue; }
      let lit;
      if (h.step) {
        const idx = Math.floor(a / h.step);
        if (idx >= h.cells.length) { endHz(h); continue; }
        lit = [h.cells[idx]];
        if (idx !== h.last) { if (h.last >= 0) setCls([h.cells[h.last]], 'inc-hzh', false); setCls(lit, 'inc-hzh', true); h.last = idx; if (h.el) place(h.el, lit[0]); }
      } else {
        if (a > h.hold) { endHz(h); continue; }
        lit = h.cells;
        if (h.last < 0) { h.last = 0; setCls(h.cells, 'inc-hzh', true); }
      }
      if (lit.includes(st.king)) { if (bossHit()) return true; }
    }
    return false;
  }
  /** what the Queen can do. She learns a new one every win */
  const ATK = {
    charge(L, W, kq) {   // she charges along the king's row or column (both from win 3)
      const row = Math.random() < 0.5;
      const make = (r, delay) => { const c = lineCells(kq, r ? 1 : 0, r ? 0 : 1); if (Math.random() < 0.5) c.reverse(); mkHz('q', c, { warn: W, step: Math.max(35, 60 - 3 * L), head: 'queen', delay }); };
      make(row, 0); if (L >= 2) make(!row, 300);
    },
    diag(L, W, kq) {     // a beam along a diagonal (both diagonals from win 5)
      const d = Math.random() < 0.5 ? 1 : -1;
      mkHz('d', lineCells(kq, 1, d), { warn: W, hold: 350 }); if (L >= 4) mkHz('d', lineCells(kq, 1, -d), { warn: W, hold: 350, delay: 200 });
    },
    rain(L, W, kq) {     // pawns fall down some columns, one column after another
      const n = 2 + Math.floor(L / 2), cols = shuffle(Array.from({ length: N }, (_, i) => i)).slice(0, n);
      if (Math.random() < 0.7 && !cols.includes(fi(kq))) cols[0] = fi(kq);
      cols.forEach((f, i) => { const c = []; for (let r = N - 1; r >= 0; r--) c.push(sqIdx(f, r)); mkHz('r', c, { warn: W, step: 80, head: 'pawn', delay: i * 180 }); });
    },
    red(L, W, kq) {      // random squares turn red and strike
      const free = []; for (let q = 0; q < N * N; q++) if (!st.walls.has(q)) free.push(q);
      const cells = shuffle(free).slice(0, 4 + L);
      if (Math.random() < 0.5 && !cells.includes(kq)) cells[0] = kq;
      mkHz('s', cells, { warn: W + 250, hold: 450 });
    },
    pop(L, W) {          // walls pop up (a gap always stays, so you can always get around)
      const free = []; for (let q = 0; q < N * N; q++) if (!st.walls.has(q)) free.push(q);
      const W2 = new Set(st.walls), out = [], n = 2 + Math.floor(L / 2);
      shuffle(free).forEach((q) => { if (out.length >= n) return; W2.add(q); if (groups(W2, N).c <= 1) out.push(q); else W2.delete(q); });
      if (out.length) mkHz('pop', out, { warn: W, hold: 5000 });
    },
    half(L, W) {         // half the arena is swept
      const side = Math.floor(Math.random() * 4), h = Math.floor(N / 2), cells = [];
      for (let q = 0; q < N * N; q++) {
        const f = fi(q), r = ri(q);
        if (side === 0 ? f < h : side === 1 ? f >= N - h : side === 2 ? r < h : r >= N - h) cells.push(q);
      }
      mkHz('h', cells, { warn: W + 600, hold: 500 });
    },
  };
  function bossAttack(b) {
    const L = b.L, W = Math.max(500, 1100 - 60 * L) * b.warnx;
    const kinds = ['charge'];
    if (L >= 1) kinds.push('diag'); if (L >= 2) kinds.push('rain'); if (L >= 3) kinds.push('red'); if (L >= 4) kinds.push('pop'); if (L >= 5) kinds.push('half');
    const pool = kinds.concat(kinds.slice(-2));   // her newest attacks come up more often
    for (let j = 0; j < (L >= 6 ? 2 : 1); j++) ATK[pool[Math.floor(Math.random() * pool.length)]](L, W, st.king);
  }
  /** she calls a bishop (and from win 2 a rook) onto the board; they go away after 12s */
  function summon(rook) {
    const free = [];
    for (let q = 0; q < N * N; q++) if (!st.walls.has(q) && q !== st.king && !st.pawns.some((p) => p.sq === q) && Math.max(Math.abs(fi(q) - fi(st.king)), Math.abs(ri(q) - ri(st.king))) >= 2) free.push(q);
    if (!free.length) return;
    const sq = free[Math.floor(Math.random() * free.length)];
    st.pawns.push(rook ? { sq, rk: true, sum: true, next: st.T + 1800, exp: st.T + 12000 } : { sq, sh: true, sum: true, next: st.T + 1500, exp: st.T + 12000 });
    sfx('spawnShooter'); paint();
  }
  function bossTick(dt) {
    const b = st.boss, el = st.T - b.t0, L = b.L;
    const f = $('#inc-bossfill'), t = $('#inc-bosst');
    if (f) f.style.width = Math.max(0, (1 - el / b.ms) * 100) + '%';
    if (t) t.textContent = Math.max(0, Math.ceil((b.ms - el) / 1000)) + 's';
    if (el >= b.ms) { bossEnd(true); return; }
    if (hzTick(dt)) return;
    if (st.T >= b.nextAtk) { bossAttack(b); b.nextAtk = st.T + Math.max(1100, 2600 - 140 * L); }
    if (st.T >= b.nextB) { summon(false); b.nextB = st.T + Math.max(5000, 9000 - 400 * L); }
    if (L >= 1 && st.T >= b.nextR) { summon(true); b.nextR = st.T + Math.max(8000, 13000 - 500 * L); }
  }

  /** draws the board pieces, the cooldown bar and the numbers */
  function paint() {
    const bd = $('#inc-board');
    if (!bd || !st) return;
    const s = stats();
    bd.querySelectorAll('.square').forEach((c) => {
      const q = +c.dataset.s;
      const isK = q === st.king, p = st.pawns.find((x) => x.sq === q);
      const want = isK ? 'king' : p ? (p.kn ? (p.ph === 'dizzy' ? 'knightd' : 'knight') : p.rk ? 'rook' : p.sh ? 'shooter' : p.tr ? (p.arm ? 'trapa' : 'trap') : p.sc ? 'scared' : 'pawn') : '';
      let pc = c.querySelector('.inc-pc');
      if (pc && pc.dataset.k !== want) { pc.remove(); pc = null; }
      if (want && !pc) {
        pc = document.createElement('i'); pc.className = 'inc-pc ' + (want === 'king' ? 'inc-king' : 'inc-ep' + (want === 'shooter' ? ' inc-sh' : want === 'rook' ? ' inc-rk' : want === 'scared' ? ' inc-sc' : want === 'knight' ? ' inc-kn' : want === 'knightd' ? ' inc-kn inc-dz' : want === 'trap' ? ' inc-tr' : want === 'trapa' ? ' inc-tr inc-arm' : '')); pc.dataset.k = want;
        pc.setAttribute('style', pieceCss(want === 'shooter' ? 'bishop' : want === 'knight' || want === 'knightd' ? 'knight' : want === 'trap' || want === 'trapa' ? 'pawn' : want));
        if (want === 'king') pc.innerHTML = '<u class="inc-fill"></u><em class="inc-t"></em>';
        c.appendChild(pc);
      }
      c.classList.toggle('inc-wall', st.walls.has(q));
      c.classList.toggle('inc-go', st.cd <= 0 && reaches(st.king, q, s) && !(p && p.kn && p.ph !== 'dizzy'));
      // the square the next pawn will appear on shows a fill that grows from the middle
      const waiting = st.pending.some((x) => x.sq === q);
      let sp = c.querySelector('.inc-sp');
      if (waiting && !sp) { sp = document.createElement('u'); sp.className = 'inc-sp'; sp.dataset.s = q; c.insertBefore(sp, c.firstChild); }
      else if (!waiting && sp) sp.remove();
    });
    const pt = fmt(S.pawns), pe = $('#inc-pawns');
    if (pe.textContent !== pt) { pe.textContent = pt; const bx = pe.parentElement; bx.classList.remove('inc-bump'); void bx.offsetWidth; bx.classList.add('inc-bump'); }
    const mt = $('#inc-ms'), M = msOf(S.run);
    if (mt) { const t = `Milestone ${M} \u00b7 ${S.run}/${MS_AT(M + 1)} captures${M >= BISHOPS_AT ? '' : ' \u00b7 bishops at ' + MS_AT(BISHOPS_AT)}`; if (mt.textContent !== t) mt.textContent = t; }
    const ch = $('#inc-streak');
    if (ch) { const on = s.moves > 1; ch.classList.toggle('hidden', !on); if (on) ch.textContent = 'Moves ' + (st.cd > 0 ? 0 : st.ch) + '/' + s.moves; }
    bar();
  }
  function bar() {
    st.pending.forEach((x) => {
      const e = $(`#inc-board .inc-sp[data-s="${x.sq}"]`);
      if (e) { const p = Math.max(0.08, Math.min(1, (st.T - x.start) / Math.max(1, x.at - x.start))) * 100; e.style.width = p + '%'; e.style.height = p + '%'; }
    });
    st.pawns.forEach((p) => {   // pawns blink for the last 3 seconds before they fade away
      if (!p.exp) return;
      const e = $(`#inc-board .square[data-s="${p.sq}"] .inc-ep`);
      if (e) e.style.opacity = p.exp - st.T < 3000 ? (Math.floor(st.T / 150) % 2 ? 0.4 : 1) : '';
    });
    const k = $('.inc-king');
    if (!k) return;
    const f = $('.inc-fill', k), t = $('.inc-t', k), on = st.cd > 0;
    f.style.height = on ? Math.min(100, Math.ceil((1 - st.cd / st.cdMax) * 10) * 10) + '%' : '0%';   // fills in 10 chunky steps
    t.textContent = on ? (st.cd / 1000).toFixed(1) + 's' : '';
    k.classList.toggle('cool', on);
  }

  function tick(now) {
    raf = 0;
    const pg = $('#incremental');
    if (!pg || !pg.classList.contains('active')) return;   // left the page: the loop stops (open() starts it again)
    const portrait = window.matchMedia && window.matchMedia('(orientation: portrait)').matches;
    const dt = st.last && !portrait && !document.hidden ? Math.min(now - st.last, 250) : 0;   // no time passes while rotated or hidden
    st.last = now;
    if (dt) {
      st.T += dt;
      if (st.cd > 0) {
        st.cd -= dt;
        if (st.cd <= 0) {   // the bar is full: it flashes once, the moves are back and the king can move
          st.cd = 0; st.ch = stats().moves; sfx('ready');
          const k = $('.inc-king'); if (k) { k.classList.remove('ready'); void k.offsetWidth; k.classList.add('ready'); }
          paint();
        }
      }
      let changed = false;
      const s0 = stats();
      if (st.boss) bossTick(dt);
      else {
        for (let i = st.pending.length - 1; i >= 0; i--) {
          if (st.pending[i].at <= st.T) { const q = st.pending.splice(i, 1)[0]; spawnAt(q.sq, q.rk, q.kn); changed = true; }
        }
        if (s0.interest && st.T >= st.nextInt) {   // Pawn Interest: 1% of your pawns every 10s (at most 30 captures worth)
          st.nextInt += 10000;
          const pay = Math.min(Math.ceil(S.pawns * 0.01), gainOf(s0, 0, true) * 30);
          if (pay > 0) { S.pawns += pay; save(); pop(st.king, '+' + fmt(pay), 'lucky'); renderTree(); changed = true; }
        }
        if (trapTick(s0)) changed = true;
        st.pawns.slice().forEach((p) => { if (p.kn && knightTick(p, s0)) changed = true; });
        dvdTick(dt, s0);
      }
      {
        // pawns and bishops fade after 20s (the Queen's helpers after 12s); the Rook and the Knight spawned normally stay
        for (let i = st.pawns.length - 1; i >= 0; i--) {
          const p = st.pawns[i];
          if (p.exp && st.T >= p.exp) { st.pawns.splice(i, 1); changed = true; if (!st.boss && !p.sum) queue(s0.delay); }
        }
      }
      st.pawns.forEach((p) => { if (p.sh && st.T >= p.next) { p.next += shotGap(s0); fire(p, s0); } });
      st.pawns.forEach((p) => { if (p.sc && st.T >= p.next) { p.next += 4000; if (flee(p)) changed = true; } });
      st.pawns.forEach((p) => { if (p.rk && st.T >= p.next) { p.next += rookGap(s0); sweep(s0); } });
      if (st.shots.length) moveShots(dt);
      if (st.sweeps.length) moveSweeps(dt);
      if (changed) paint(); else bar();
    }
    raf = requestAnimationFrame(tick);
  }

  let lastAfford = '';
  setInterval(() => {
    const a = NODES.map((x) => (canBuy(x) ? 1 : 0)).join('') + (sel === 'boss' ? Math.ceil(bossCd() / 1000) + (st && st.boss ? 'f' : '') : '');
    if (a !== lastAfford) { lastAfford = a; if (built && $('#incremental.active')) renderTree(); }
  }, 400);

  function open() {
    build();
    if (!st) fresh();
    st.last = 0;
    LP.showPage('incremental');
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not allowed here: the rotate message covers it */ }
    skin();
    requestAnimationFrame(home);
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function close() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ignore */ }
    LP.showPage('menu');
  }

  LP.incremental = {
    open,
    /** Mod menu: add pawns, kings or shards (what the game shows is refreshed if it is on screen) */
    give(kind, n) {
      if (!['pawns', 'kings', 'shards'].includes(kind) || !(n > 0)) return;
      S[kind] += n; save();
      try { head(); renderTree(); paint(); } catch (e) { /* the game is not open right now */ }
    },
  };
})();
