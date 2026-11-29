/**
 * Chess Incremental (Variants > Not so chess). One white king on an 8x8 board, enemy pawns that never move.
 * Capture pawns to earn pawns, spend them on a short upgrade tree that starts at the bottom and grows upward:
 *   Pawn Spawning > Double Capture > Capture Multiplier I > II, then it splits:
 *   left = pawn economy, right = king upgrades, they join again (Royal Court) and lead into Prestige.
 * Prestige turns your pawns into kings: floor(log10(pawns / 10) * 1.43), needs 100 pawns. It resets pawns and the tree but keeps prestige upgrades.
 * Landscape only. Saved in localStorage 'localPieces.incremental':
 *   { v, pawns, owned: { nodeId: 1 }, caught, kings, prestiges, mine }.
 * Base look: Retro king, Kirikun pawns, base board colours. The Skin switch uses your equipped board and piece set instead.
 * LP.incremental.open() shows the page.
 */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const KEY = 'localPieces.incremental';
  const VER = 3;
  const BASE = { value: 1, add: 0, mul: 1, cap: 1, delay: 4000, cd: 3000, cdx: 1, ch: 0, reach: 1, ortho: 0, shoot: 0, capx: 1, size: 8, rook: 0 };
  const AGG = { delay: 'min', cd: 'min', add: 'sum', ch: 'sum', mul: 'mul', cdx: 'mul', capx: 'mul' };   // anything else: the highest value wins
  const PRESTIGE_AT = 100;   // pawns needed to prestige

  /* ------------------------------------------------------------------ the upgrade tree
     at = [column, row]: row 0 is the bottom and rows go up (negative). from = every node that must be owned first.
     cur 'king' = paid in kings, pres = kept when you prestige. */
  const NODES = [
    { id: 'root', n: 'Pawn Spawning', d: 'Enemy pawns appear, one at a time', cost: 0, at: [0, 0], from: [], fx: {} },
    { id: 'dc', n: 'Double Capture', d: '2 pawns per capture instead of 1', cost: 4, at: [0, -1], from: ['root'], fx: { value: 2 } },
    { id: 'm1', n: 'Capture Multiplier I', d: 'Pawn gain x1.5', cost: 6, at: [0, -2], from: ['dc'], fx: { mul: 1.5 } },
    { id: 'm2', n: 'Capture Multiplier II', d: 'Pawn gain x1.5 again', cost: 10, at: [0, -3], from: ['m1'], fx: { mul: 1.5 } },
    // left: pawn economy
    { id: 'e1', n: 'Faster Spawn', d: 'Next pawn after 3s', cost: 15, at: [-1, -4], from: ['m2'], fx: { delay: 3000 } },
    { id: 'e2', n: 'More Pawns', d: '2 enemy pawns at once', cost: 30, at: [-1, -5], from: ['e1'], fx: { cap: 2 } },
    { id: 'e3', n: 'Pawn Stack', d: '+1 pawn on every capture', cost: 60, at: [-1, -6], from: ['e2'], fx: { add: 1 } },
    // right: king
    { id: 'k1', n: 'Quick King', d: 'King cooldown 2.5s', cost: 15, at: [1, -4], from: ['m2'], fx: { cd: 2500 } },
    { id: 'k2', n: 'Spare Step', d: '+1 move before the cooldown starts', cost: 35, at: [1, -5], from: ['k1'], fx: { ch: 1 } },
    { id: 'k3', n: 'Swift King', d: 'King cooldown 1.8s', cost: 70, at: [1, -6], from: ['k2'], fx: { cd: 1800 } },
    // the paths join again
    { id: 'rc', n: 'Royal Court', d: '3 enemy pawns at once, next pawn after 2s', cost: 400, at: [0, -7], from: ['e3', 'k3'], fx: { cap: 3, delay: 2000 } },
    // prestige
    { id: 'pr', n: 'Prestige', d: 'Trade your pawns for kings (resets pawns and this tree)', cost: 100, at: [0, -8], from: ['rc'], fx: {} },
    { id: 'p1', n: 'Royal Decree', d: 'Pawn gain x1.5 forever. King cooldown x1.25 longer, but +1 move before it', cost: 1, cur: 'king', pres: true, at: [0, -9], from: ['pr'], fx: { mul: 1.5, cdx: 1.25, ch: 1 } },
    { id: 'p2', n: 'Second Decree', d: 'Opens a new upgrade on the pawn side', cost: 1, cur: 'king', pres: true, at: [0, -10], from: ['p1'], fx: {} },
    { id: 'sh', n: 'Shooter Pawns', d: '25% of pawns are Shooters', more: 'A Shooter Pawn is worth 2 extra pawns when captured, but every 5s it fires a bouncy pawn (3 bounces). If that hits your king you lose half of what capturing the Shooter would have paid', cost: 150, at: [-1, -10], from: ['p2'], fx: { shoot: 0.25 } },
    { id: 'rk', n: 'THE ROOK', d: 'A rook appears: 3x pawns. It sweeps your row or column', more: 'A Rook sits on the board and is worth 3x a normal capture. Every 2.5s it picks your row or column and flashes it red; 0.7s later a rook sweeps across it. If that rook hits your king you lose everything capturing the Rook would have paid, so step off the lane', cost: 200, at: [-1, -11], from: ['sh'], fx: { rook: 1 } },
    { id: 'p3', n: 'Third Decree', d: 'Pawn gain x2. The king moves up to 2 squares, but only straight: no diagonals', cost: 2, cur: 'king', pres: true, at: [0, -11], from: ['p2'], fx: { mul: 2, reach: 2, ortho: 1 } },
    { id: 'bd', n: 'Bigger Board', d: 'The board becomes 9x9. Max pawns on the board x2', cost: 2, cur: 'king', pres: true, at: [1, -10], from: ['p1'], fx: { size: 9, capx: 2 } },
  ];
  const byId = {}; NODES.forEach((x) => { byId[x.id] = x; });

  /* ------------------------------------------------------------------ saved state */
  const fresh0 = () => ({ v: VER, pawns: 0, owned: { root: 1 }, caught: 0, kings: 0, prestiges: 0, mine: 0, seen: 0 });
  let S = fresh0();
  try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.owned && x.v === VER) S = Object.assign(S, x); } catch (e) { /* ignore */ }
  S.owned.root = 1;
  Object.keys(S.owned).forEach((k) => { if (!byId[k]) delete S.owned[k]; });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
  function stats() {
    const o = Object.assign({}, BASE);
    NODES.forEach((x) => {
      if (!S.owned[x.id]) return;
      Object.keys(x.fx).forEach((k) => {
        const v = x.fx[k], a = AGG[k];
        if (a === 'min') o[k] = Math.min(o[k], v);
        else if (a === 'sum') o[k] += v;
        else if (a === 'mul') o[k] *= v;
        else o[k] = Math.max(o[k], v);
      });
    });
    o.cap = Math.round(o.cap * o.capx);   // max pawns on the board (Bigger Board doubles it)
    o.cdTime = o.cd * o.cdx;       // cooldown after the last move
    o.moves = 1 + o.ch;            // moves before the cooldown starts
    return o;
  }
  const gainOf = (s, extra) => Math.max(1, Math.round((s.value + s.add + (extra || 0)) * s.mul));   // extra = flat base pawns (Shooters)
  const kingsFor = () => (S.pawns >= PRESTIGE_AT ? Math.floor(Math.log10(S.pawns / 10) * 1.43) : 0);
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
    const img = own ? v : 'url(' + (kind === 'king' ? 'pk-retro-hd.png' : 'pk-kirikun-hd.png') + ')';
    // cells: white king 3, then the black pieces: pawn 6, bishop 7 (Shooters), rook 11. The Retro and Kirikun sheets share this layout
    const cell = { king: 3, pawn: 6, bishop: 7, rook: 11 }[kind] || 6;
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

  /* ------------------------------------------------------------------ the game */
  let st = null;   // { king, pawns: [{sq}], pending: [time], cd, cdMax, ch, T, last }
  let raf = 0, built = false, sel = '', zoom = 0.8;

  let N = stats().size;   // the board is N x N (8, or 9 with Bigger Board)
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
    }
    drawBoard();
  }
  function fresh() {
    const s = stats();
    setN(s.size, false);
    st = { king: sqIdx(4, 0), pawns: [], pending: [], shots: [], sweeps: [], cd: 0, cdMax: s.cdTime, ch: s.moves, T: 0, last: 0 };
    for (let i = 0; i < s.cap; i++) queue(600 + i * 400);
    if (s.rook) queue(1500, true);
    const sh = $('#inc-shots'); if (sh) sh.innerHTML = '';
    document.querySelectorAll('#inc-board .inc-sp').forEach((e) => e.remove());
  }
  /** a random empty square (no king, pawn or other waiting pawn), or -1 */
  function pick() {
    const taken = new Set([st.king].concat(st.pawns.map((p) => p.sq), st.pending.map((p) => p.sq)));
    const free = [];
    for (let q = 0; q < N * N; q++) if (!taken.has(q)) free.push(q);
    return free.length ? free[Math.floor(Math.random() * free.length)] : -1;
  }
  /** the next pawn: its square is chosen now and fills up (like the king's cooldown) until it appears */
  function queue(delay, rook) {
    const sq = pick();
    if (sq >= 0) st.pending.push({ at: st.T + delay, start: st.T, sq, rk: !!rook });
  }

  function build() {
    if (built) return;
    built = true;
    const pg = $('#incremental');
    pg.innerHTML = `
      <header class="game-header">
        <button id="inc-back" class="text-btn" aria-label="Back to menu">&larr; Menu</button>
        <span class="mode-title">Chess Incremental</span>
        <span class="inc-cur"><span class="inc-crown hidden" id="inc-crown" title="Kings from prestige">&#9818; <b id="inc-kings">0</b></span><span title="Pawns"><i class="inc-pawn" id="inc-pic" style="${pieceCss('pawn')}"></i><b id="inc-pawns">0</b></span></span>
      </header>
      <div class="inc-main">
        <div class="inc-left">
          <div class="inc-boardwrap">
            <div class="inc-board" id="inc-board" aria-label="Board"></div>
            <div class="inc-shots" id="inc-shots"></div>
            <span class="inc-chip hidden" id="inc-streak"></span>
          </div>
          <p class="inc-hint" id="inc-hint">Tap a square next to your king to move. Capture pawns to earn pawns.</p>
        </div>
        <aside class="inc-tree" aria-label="Upgrade tree">
          <div class="inc-tree-head">
            <b>Upgrades</b>
            <span class="inc-btns">
              <button type="button" class="inc-tb" id="inc-skin" title="Base look or your equipped board and pieces">Skin: base</button>
              <button type="button" class="inc-tb" id="inc-zm" aria-label="Zoom out">&minus;</button>
              <button type="button" class="inc-tb" id="inc-zp" aria-label="Zoom in">+</button>
              <button type="button" class="inc-tb" id="inc-reset">Reset</button>
            </span>
          </div>
          <div class="inc-stats" id="inc-stats"></div>
          <div class="inc-scroll" id="inc-scroll"><div class="inc-sizer" id="inc-sizer"><div class="inc-canvas" id="inc-canvas"></div></div></div>
          <div class="inc-info" id="inc-info"></div>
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
    $('#inc-skin').addEventListener('click', () => { S.mine = S.mine ? 0 : 1; save(); skin(); });
    $('#inc-zm').addEventListener('click', () => setZoom(zoom - 0.15));
    $('#inc-zp').addEventListener('click', () => setZoom(zoom + 0.15));
    buildTree();
    panning();
  }
  /** base board colours and pieces, or the equipped ones */
  function skin() {
    const bd = $('#inc-board'); if (!bd) return;
    bd.classList.toggle('base', !S.mine);
    $('#inc-skin').textContent = 'Skin: ' + (S.mine ? 'mine' : 'base');
    const pic = $('#inc-pic'); if (pic) pic.setAttribute('style', pieceCss('pawn'));
    bd.querySelectorAll('.inc-pc').forEach((e) => e.remove());
    paint(); renderTree();
  }

  /* ------------------------------------------------------------------ the tree: starts at the bottom and grows upward */
  const CW = 178, RH = 108, PAD = 84;
  let minR = 0, maxR = 0, minC = 0;
  const X = (c) => PAD + (c - minC) * CW;
  const Y = (r) => PAD + (r - minR) * RH;
  const owns = (id) => !!S.owned[id];
  /** a card shows once any card before it on its path is owned (Prestige's reward shows together with Prestige) */
  const visible = (x) => x.id === 'root' || owns(x.id) || ((x.id === 'pr' || x.id === 'p1') ? !!S.seen : x.from.some(owns));
  const unlocked = (x) => x.id === 'p1' || x.from.every(owns);
  const wallet = (x) => (x.cur === 'king' ? S.kings : S.pawns);
  const canBuy = (x) => !!x && !owns(x.id) && unlocked(x) && wallet(x) >= x.cost && (x.id !== 'pr' || kingsFor() >= 1);
  function buildTree() {
    const cv = $('#inc-canvas');
    minR = Math.min(...NODES.map((x) => x.at[1])); maxR = Math.max(...NODES.map((x) => x.at[1]));
    minC = Math.min(...NODES.map((x) => x.at[0]));
    const maxC = Math.max(...NODES.map((x) => x.at[0]));
    const W = X(maxC) + PAD, H = Y(maxR) + PAD;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    let lines = '', nodes = '';
    NODES.forEach((x) => {
      x.from.forEach((f) => {
        const p = byId[f], x0 = X(p.at[0]), y0 = Y(p.at[1]), x1 = X(x.at[0]), y1 = Y(x.at[1]), my = (y0 + y1) / 2;
        lines += `<path data-l="${x.id}" data-f="${f}" d="M${x0} ${y0} C ${x0} ${my}, ${x1} ${my}, ${x1} ${y1}"/>`;
      });
      nodes += `<button type="button" class="inc-node${x.id === 'root' ? ' root' : ''}" data-n="${x.id}" style="left:${X(x.at[0])}px;top:${Y(x.at[1])}px"><span class="in-t"></span><span class="in-d"></span><span class="in-c"></span></button>`;
    });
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
    sc.scrollLeft = Math.max(0, X(0) * zoom - sc.clientWidth / 2);
    sc.scrollTop = Math.max(0, Y(0) * zoom + 70 * zoom - sc.clientHeight);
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
    if (owns(x.id)) return 'Owned';
    if (x.id === 'pr') { const g = kingsFor(); return g ? `+${g} king${g > 1 ? 's' : ''}` : `Needs ${x.cost} pawns`; }
    if (x.cur === 'king') return `&#9818; ${x.cost} king${x.cost > 1 ? 's' : ''}`;
    return `<i class="inc-pawn" style="${pieceCss('pawn')}"></i>${fmt(x.cost)}`;
  };
  function renderTree() {
    if (!S.seen && (owns('rc') || S.prestiges)) { S.seen = 1; save(); }   // once the prestige part of the tree has shown, it stays visible
    NODES.forEach((x) => {
      const b = $(`.inc-node[data-n="${x.id}"]`);
      if (!b) return;
      const own = owns(x.id), vis = visible(x);
      const bad = b.classList.contains('bad');
      const state = own ? 'own' : !vis ? 'lock hidden' : canBuy(x) ? 'can' : 'open';
      b.className = 'inc-node' + (x.id === 'root' ? ' root' : '') + (x.id === 'pr' || x.cur === 'king' ? ' kg' : '') + ' ' + state + (sel === x.id ? ' sel' : '') + (bad ? ' bad' : '');
      $('.in-t', b).textContent = x.n;
      $('.in-d', b).textContent = x.d;
      $('.in-c', b).innerHTML = costHtml(x);
    });
    document.querySelectorAll('.inc-lines path').forEach((p) => {
      const x = byId[p.dataset.l], f = p.dataset.f;
      const show = visible(x) && (owns(f) || ((x.id === 'p1' || x.id === 'pr') && visible(byId[f])));
      p.setAttribute('class', !show ? 'hidden' : owns(x.id) ? 'own' : 'open');
    });
    info(); head();
  }
  function info() {
    const el = $('#inc-info');
    const x = byId[sel];
    if (!x || !visible(x)) { el.innerHTML = '<span class="ii-m">Tap an upgrade to see what it does. Tap it again to buy it. Drag to look around, + and &minus; zoom.</span>'; return; }
    let r;
    if (owns(x.id)) r = '<span class="ii-ok">Owned</span>';
    else if (!unlocked(x)) r = `<span class="ii-m">Needs <b>${x.from.filter((f) => !owns(f)).map((f) => byId[f].n).join(' and ')}</b> first</span>`;
    else if (x.id === 'pr') r = kingsFor() >= 1 ? `<button type="button" class="inc-buy" id="inc-buy">Prestige &middot; +${kingsFor()} &#9818;</button>` : `<span class="ii-m">Need <b>${x.cost - S.pawns}</b> more pawns (${x.cost})</span>`;
    else if (wallet(x) >= x.cost) r = `<button type="button" class="inc-buy" id="inc-buy">Buy &middot; ${costHtml(x)}</button>`;
    else r = `<span class="ii-m">Need <b>${fmt(x.cost - wallet(x))}</b> more ${x.cur === 'king' ? 'kings' : 'pawns'} (${fmt(x.cost)})</span>`;
    const extra = x.id === 'pr' ? ' Kings = floor(log10(pawns / 10) * 1.43).' : '';
    el.innerHTML = `<span class="ii-t"><b>${x.n}</b> ${x.more || x.d}.${extra}</span><span class="ii-r">${r}</span>`;
    const bb = $('#inc-buy'); if (bb) bb.onclick = () => buy(x.id);
  }
  function head() {
    const s = stats();
    $('#inc-stats').innerHTML = `<span><b>${fmt(gainOf(s))}</b>/capture</span><span><b>${s.cap}</b> pawn${s.cap > 1 ? 's' : ''} at once</span><span><b>${secs(s.delay)}</b> spawn</span><span><b>${secs(s.cdTime)}</b> king</span>${s.moves > 1 ? `<span><b>${s.moves}</b> moves per cooldown</span>` : ''}${s.size > 8 ? `<span><b>${s.size}x${s.size}</b> board</span>` : ''}${s.ortho ? '<span>straight only, <b>2</b> squares</span>' : ''}${s.shoot ? `<span><b>${Math.round(s.shoot * 100)}%</b> shooters</span>` : ''}<span>${S.caught} captured</span>`;
    $('#inc-kings').textContent = S.kings; $('#inc-crown').classList.toggle('hidden', !S.kings && !S.prestiges);
  }
  function buy(id) {
    const x = byId[id];
    if (!canBuy(x)) { sfx('deny'); shake($(`.inc-node[data-n="${id}"]`)); return; }
    if (id === 'pr') { prestige(); return; }
    if (x.cur === 'king') S.kings -= x.cost; else S.pawns -= x.cost;
    S.owned[id] = 1; save(); sfx('buy');
    const s = stats();
    st.cdMax = s.cdTime;
    if (x.fx.ch && st.cd <= 0) st.ch = Math.min(s.moves, st.ch + x.fx.ch);
    if (x.fx.size) setN(s.size, true);
    const plain = (a) => a.filter((q) => !q.rk).length;   // the Rook is extra: it does not count towards the max pawns
    if (x.fx.cap || x.fx.capx) while (plain(st.pawns) + plain(st.pending) < s.cap && pick() >= 0) queue(500);
    if (x.fx.rook) queue(800, true);
    renderTree(); paint();
    const b = $(`.inc-node[data-n="${id}"]`); if (b) { b.classList.remove('bought'); void b.offsetWidth; b.classList.add('bought'); }
  }
  function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  /** Prestige: pawns become kings, pawns and the normal upgrades reset, prestige upgrades stay */
  function prestige() {
    const g = kingsFor();
    if (g < 1) return;
    if (!window.confirm(`Prestige: your ${fmt(S.pawns)} pawns become ${g} king${g > 1 ? 's' : ''}. Pawns and the normal upgrades reset, prestige upgrades stay. Do it?`)) return;
    const keep = { root: 1 };
    NODES.forEach((x) => { if (x.pres && owns(x.id)) keep[x.id] = 1; });
    S.kings += g; S.prestiges++; S.pawns = 0; S.owned = keep; sel = '';
    save(); fresh(); renderTree(); paint();
    sfx('prestige');
    toast(`Prestige! +${g} king${g > 1 ? 's' : ''}`);
    const sc = $('#inc-scroll');   // show the king upgrades you can now buy, at the top of the tree
    if (sc && !owns('p1')) { sel = 'p1'; renderTree(); sc.scrollTop = Math.max(0, Y(byId.p1.at[1]) * zoom - sc.clientHeight / 2); }
  }

  /* ------------------------------------------------------------------ playing */
  /** can the king go from a to b: a straight line (row, column or diagonal) no longer than its reach */
  function reaches(a, b, s) {
    const dx = fi(b) - fi(a), dy = ri(b) - ri(a);
    if (!dx && !dy) return false;
    if (s.ortho && dx && dy) return false;   // straight only: no diagonals at all
    return Math.max(Math.abs(dx), Math.abs(dy)) <= s.reach && (!dx || !dy || Math.abs(dx) === Math.abs(dy));
  }
  function tap(sq) {
    if (!st) return;
    const s = stats();
    if (!reaches(st.king, sq, s)) return;
    if (st.cd > 0) { sfx('deny'); shake($('.inc-king')); return; }
    go(sq);
    const h = $('#inc-hint'); if (h && S.caught > 2) h.textContent = 'Upgrades are in the tree on the right: it starts at the bottom and grows upward.';
  }
  function go(sq) {
    const s = stats();
    const i = st.pawns.findIndex((p) => p.sq === sq);
    const kEl = $('.inc-king'), from = kEl ? kEl.getBoundingClientRect() : null;
    st.king = sq;
    if (i >= 0) {
      const p = st.pawns.splice(i, 1)[0];
      S.caught++;
      const gain = p.rk ? gainOf(s) * 3 : gainOf(s, p.sh ? 2 : 0);
      S.pawns += gain; save();
      queue(s.delay, p.rk);
      pop(sq, '+' + fmt(gain), p.sh || p.rk ? 'lucky' : '');
      sfx('capture', Math.min(8, st.combo = (st.T - (st.lastCap || -1e9) < 3000 ? (st.combo || 0) + 1 : 0))); st.lastCap = st.T;
      burst(sq);
      renderTree();
    }
    if (i < 0) sfx('move');
    st.ch--;   // a move used; when none are left the cooldown starts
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
  /** a waiting pawn appears (if the king stands there it takes another free square) */
  function spawnAt(sq, rk) {
    if (sq === st.king || st.pawns.some((p) => p.sq === sq)) { sq = pick(); if (sq < 0) return; }
    if (rk) { st.pawns.push({ sq, rk: true, next: st.T + 2500 }); sfx('spawnShooter'); return; }
    const sh = Math.random() < stats().shoot;
    st.pawns.push({ sq, sh, next: st.T + 5000 });
    sfx(sh ? 'spawnShooter' : 'spawn');
  }
  /** The Rook picks the king's row or column and flashes it; 0.7s later a rook sweeps across it from a random end */
  function sweep(s) {
    const row = Math.random() < 0.5, idx = row ? ri(st.king) : fi(st.king), dir = Math.random() < 0.5 ? 1 : -1;
    const w = $('#inc-shots'); if (!w) return;
    const lane = document.createElement('i'); lane.className = 'inc-lane';
    if (row) { lane.style.cssText = `left:0;width:100%;top:${(N - 1 - idx) / N * 100}%;height:${100 / N}%`; }
    else { lane.style.cssText = `top:0;height:100%;left:${idx / N * 100}%;width:${100 / N}%`; }
    const el = document.createElement('i'); el.className = 'inc-shot inc-sw'; el.setAttribute('style', pieceCss('rook')); el.style.display = 'none';
    w.appendChild(lane); w.appendChild(el);
    st.sweeps.push({ row, idx, dir, t: 0, pos: dir > 0 ? -0.5 : N + 0.5, loss: gainOf(s) * 3, hit: false, lane, el });
    sfx('warn');
  }
  /** moves the sweeping rooks: warning first, then a fast sweep that hurts the king if it is still on the lane */
  function moveSweeps(dt) {
    const kx = fi(st.king) + 0.5, ky = ri(st.king) + 0.5;
    for (let i = st.sweeps.length - 1; i >= 0; i--) {
      const h = st.sweeps[i];
      h.t += dt;
      if (h.t < 700) continue;                                   // still warning
      if (h.lane) { h.lane.remove(); h.lane = null; h.el.style.display = ''; sfx('fire'); }
      h.pos += h.dir * 10 * dt / 1000;                            // squares per second
      const along = h.row ? kx : ky, on = h.row ? ri(st.king) === h.idx : fi(st.king) === h.idx;
      if (!h.hit && on && Math.abs(h.pos - along) < 0.6) {
        h.hit = true;
        const loss = Math.min(S.pawns, h.loss);
        S.pawns -= loss; save();
        pop(st.king, '-' + fmt(loss), 'bad'); sfx('hurt'); hurtFx(); renderTree(); paint();
      }
      if (h.pos < -0.7 || h.pos > N + 0.7) { h.el.remove(); st.sweeps.splice(i, 1); continue; }
      const x = h.row ? h.pos : h.idx + 0.5, y = h.row ? h.idx + 0.5 : h.pos;
      h.el.style.left = (x / N * 100) + '%'; h.el.style.top = ((N - y) / N * 100) + '%';
    }
  }
  /** a Shooter fires a bouncy pawn from its square in a random diagonal-ish direction; it vanishes after 3 bounces */
  function fire(p, s) {
    const a = (20 + Math.random() * 50) * Math.PI / 180, qd = Math.floor(Math.random() * 4);
    const vx = Math.cos(a) * (qd & 1 ? -1 : 1) * 3.2, vy = Math.sin(a) * (qd & 2 ? -1 : 1) * 3.2;   // squares per second
    const el = document.createElement('i'); el.className = 'inc-shot'; el.setAttribute('style', pieceCss('pawn'));
    const w = $('#inc-shots'); if (w) w.appendChild(el);
    sfx('fire');
    st.shots.push({ x: fi(p.sq) + 0.5, y: ri(p.sq) + 0.5, vx, vy, b: 0, loss: gainOf(s, 2) / 2, el });
  }
  /** moves the bouncy pawns, bounces them off the walls and checks for the king */
  function moveShots(dt) {
    const k = { x: fi(st.king) + 0.5, y: ri(st.king) + 0.5 };
    for (let i = st.shots.length - 1; i >= 0; i--) {
      const h = st.shots[i];
      h.x += h.vx * dt / 1000; h.y += h.vy * dt / 1000;
      let hit = false;
      if (h.x < 0.35) { h.x = 0.35; h.vx = Math.abs(h.vx); hit = true; } else if (h.x > N - 0.35) { h.x = N - 0.35; h.vx = -Math.abs(h.vx); hit = true; }
      if (h.y < 0.35) { h.y = 0.35; h.vy = Math.abs(h.vy); hit = true; } else if (h.y > N - 0.35) { h.y = N - 0.35; h.vy = -Math.abs(h.vy); hit = true; }
      if (hit) { h.b++; sfx('bounce'); }
      let gone = h.b >= 3;
      if (Math.abs(h.x - k.x) < 0.5 && Math.abs(h.y - k.y) < 0.5) {   // it hit the king
        const loss = Math.min(S.pawns, h.loss);
        S.pawns -= loss; save();
        pop(st.king, '-' + (Math.round(loss * 10) / 10), 'bad'); sfx('hurt');
        hurtFx(); renderTree(); paint(); gone = true;
      }
      if (gone) { h.el.remove(); st.shots.splice(i, 1); continue; }
      h.el.style.left = (h.x / N * 100) + '%'; h.el.style.top = ((N - h.y) / N * 100) + '%';
    }
  }

  /** draws the board pieces, the cooldown bar and the numbers */
  function paint() {
    const bd = $('#inc-board');
    if (!bd || !st) return;
    const s = stats();
    bd.querySelectorAll('.square').forEach((c) => {
      const q = +c.dataset.s;
      const isK = q === st.king, p = st.pawns.find((x) => x.sq === q);
      const want = isK ? 'king' : p ? (p.rk ? 'rook' : p.sh ? 'shooter' : 'pawn') : '';
      let pc = c.querySelector('.inc-pc');
      if (pc && pc.dataset.k !== want) { pc.remove(); pc = null; }
      if (want && !pc) {
        pc = document.createElement('i'); pc.className = 'inc-pc ' + (want === 'king' ? 'inc-king' : 'inc-ep' + (want === 'shooter' ? ' inc-sh' : want === 'rook' ? ' inc-rk' : '')); pc.dataset.k = want;
        pc.setAttribute('style', pieceCss(want === 'shooter' ? 'bishop' : want));
        if (want === 'king') pc.innerHTML = '<u class="inc-fill"></u><em class="inc-t"></em>';
        c.appendChild(pc);
      }
      c.classList.toggle('inc-go', st.cd <= 0 && reaches(st.king, q, s));
      // the square the next pawn will appear on shows a fill that grows from the middle
      const waiting = st.pending.some((x) => x.sq === q);
      let sp = c.querySelector('.inc-sp');
      if (waiting && !sp) { sp = document.createElement('u'); sp.className = 'inc-sp'; sp.dataset.s = q; c.insertBefore(sp, c.firstChild); }
      else if (!waiting && sp) sp.remove();
    });
    const pt = fmt(S.pawns), pe = $('#inc-pawns');
    if (pe.textContent !== pt) { pe.textContent = pt; const bx = pe.parentElement; bx.classList.remove('inc-bump'); void bx.offsetWidth; bx.classList.add('inc-bump'); }
    const ch = $('#inc-streak');
    if (ch) { const on = s.moves > 1; ch.classList.toggle('hidden', !on); if (on) ch.textContent = 'Moves ' + (st.cd > 0 ? 0 : st.ch) + '/' + s.moves; }
    bar();
  }
  function bar() {
    st.pending.forEach((x) => {
      const e = $(`#inc-board .inc-sp[data-s="${x.sq}"]`);
      if (e) { const p = Math.max(0.08, Math.min(1, (st.T - x.start) / Math.max(1, x.at - x.start))) * 100; e.style.width = p + '%'; e.style.height = p + '%'; }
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
      for (let i = st.pending.length - 1; i >= 0; i--) {
        if (st.pending[i].at <= st.T) { const q = st.pending.splice(i, 1)[0]; spawnAt(q.sq, q.rk); changed = true; }
      }
      st.pawns.forEach((p) => { if (p.sh && st.T >= p.next) { p.next += 5000; fire(p, stats()); } });
      st.pawns.forEach((p) => { if (p.rk && st.T >= p.next) { p.next += 2500; sweep(stats()); } });
      if (st.shots.length) moveShots(dt);
      if (st.sweeps.length) moveSweeps(dt);
      if (changed) paint(); else bar();
    }
    raf = requestAnimationFrame(tick);
  }

  let lastAfford = '';
  setInterval(() => { const a = NODES.map((x) => (canBuy(x) ? 1 : 0)).join(''); if (a !== lastAfford) { lastAfford = a; if (built && $('#incremental.active')) renderTree(); } }, 400);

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

  LP.incremental = { open };
})();
