/**
 * Chess Incremental (Variants > Not so chess). One white king on an 8x8 board, enemy pawns that never move.
 * The king moves with a cooldown; capturing a pawn pays pawns, pawns buy upgrades in a branching tree.
 *   up:   income (pawns per capture, lucky and golden pawns, bounty, savings) and spawning (pawns at once, spawn delay, magnet)
 *   down: the king (cooldown, reach, adrenaline, momentum, autopilot)
 * Extras: milestones (+10% income each), Coronation (a reset that gives crowns, +25% income each), a streak counter, pan/zoom on the tree.
 * Landscape only. Saved in localStorage 'localPieces.incremental':
 *   { pawns, owned: { nodeId: 1 }, caught, run (pawns earned since the last Coronation), crowns, crowned, auto }.
 * The king always wears the Retro set and the enemy pawns the Kirikun set, whatever skin is equipped.
 * LP.incremental.open() shows the page.
 */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const KEY = 'localPieces.incremental';
  const BASE = { value: 1, cap: 1, delay: 4000, cd: 3000, luck: 0, gold: 0, reach: 1, magnet: 0, refund: 0, mom: 0, bounty: 0, interest: 0, auto: 0 };
  const LOW = { delay: 1, cd: 1, bounty: 1 };   // for these keys the lowest value wins, for the rest the highest
  const MILES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];   // captures; each gives +10% pawns
  const CROWN_AT = 2000;   // pawns earned in a run before a Coronation is possible

  /* ------------------------------------------------------------------ the upgrade tree
     at = [column, row]; from = the node it hangs from (you must own that first).
     Rows above the king (negative) are the money branches, rows below are the king branch. */
  const NODES = [
    { id: 'root', n: 'The King', d: 'Where it all starts', cost: 0, at: [0, 0], from: null, fx: {} },
    // ---- income (top)
    { id: 'v1', n: 'Double Pawns', d: '2 pawns per capture', cost: 5, at: [1, -3], from: 'root', fx: { value: 2 } },
    { id: 'v2', n: 'Triple Pawns', d: '3 pawns per capture', cost: 35, at: [2, -3], from: 'v1', fx: { value: 3 } },
    { id: 'v3', n: 'Pawn Hoard', d: '5 pawns per capture', cost: 180, at: [3, -3], from: 'v2', fx: { value: 5 } },
    { id: 'v4', n: 'Pawn Empire', d: '8 pawns per capture', cost: 900, at: [4, -3], from: 'v3', fx: { value: 8 } },
    { id: 'v5', n: 'Pawn Dynasty', d: '13 pawns per capture', cost: 5000, at: [5, -3], from: 'v4', fx: { value: 13 } },
    { id: 'sv', n: 'Savings', d: 'Each capture also pays 2% of your pawns', cost: 90, at: [2, -4], from: 'v1', fx: { interest: 0.02 } },
    { id: 'lk', n: 'Lucky Pawn', d: '15% of pawns are worth 5x', cost: 140, at: [3, -4], from: 'v2', fx: { luck: 0.15 } },
    { id: 'jp', n: 'Jackpot', d: '30% of pawns are worth 5x', cost: 1200, at: [4, -4], from: 'lk', fx: { luck: 0.3 } },
    { id: 'bo', n: 'Bounty', d: 'Every 10th capture is worth 10x', cost: 2500, at: [5, -4], from: 'jp', fx: { bounty: 10 } },
    // ---- spawning (top, closer to the king)
    { id: 'c2', n: 'Two Pawns', d: '2 enemy pawns at once', cost: 12, at: [1, -1], from: 'root', fx: { cap: 2 } },
    { id: 'c3', n: 'Three Pawns', d: '3 enemy pawns at once', cost: 70, at: [2, -1], from: 'c2', fx: { cap: 3 } },
    { id: 'c4', n: 'Four Pawns', d: '4 enemy pawns at once', cost: 350, at: [3, -1], from: 'c3', fx: { cap: 4 } },
    { id: 'c6', n: 'Pawn Swarm', d: '6 enemy pawns at once', cost: 1800, at: [4, -1], from: 'c4', fx: { cap: 6 } },
    { id: 'c8', n: 'Pawn Plague', d: '8 enemy pawns at once', cost: 9000, at: [5, -1], from: 'c6', fx: { cap: 8 } },
    { id: 'mg', n: 'Pawn Magnet', d: 'Pawns appear within 2 squares of your king', cost: 220, at: [3, 0], from: 'c3', fx: { magnet: 2 } },
    { id: 'd1', n: 'Quick Spawn', d: 'Next pawn after 3s', cost: 10, at: [2, -2], from: 'c2', fx: { delay: 3000 } },
    { id: 'd2', n: 'Quicker Spawn', d: 'Next pawn after 2.2s', cost: 55, at: [3, -2], from: 'd1', fx: { delay: 2200 } },
    { id: 'd3', n: 'Rapid Spawn', d: 'Next pawn after 1.5s', cost: 260, at: [4, -2], from: 'd2', fx: { delay: 1500 } },
    { id: 'd4', n: 'Instant-ish', d: 'Next pawn after 0.8s', cost: 1100, at: [5, -2], from: 'd3', fx: { delay: 800 } },
    { id: 'gd', n: 'Golden Pawn', d: '8% of pawns are golden: worth 10x', cost: 1600, at: [6, -2], from: 'd4', fx: { gold: 0.08 } },
    // ---- the king (bottom)
    { id: 'k1', n: 'Quick King', d: 'King cooldown 2.5s', cost: 8, at: [1, 2], from: 'root', fx: { cd: 2500 } },
    { id: 'k2', n: 'Swift King', d: 'King cooldown 2s', cost: 45, at: [2, 2], from: 'k1', fx: { cd: 2000 } },
    { id: 'k3', n: 'Fleet King', d: 'King cooldown 1.5s', cost: 200, at: [3, 2], from: 'k2', fx: { cd: 1500 } },
    { id: 'k4', n: 'Lightning King', d: 'King cooldown 1s', cost: 800, at: [4, 2], from: 'k3', fx: { cd: 1000 } },
    { id: 'k5', n: 'Blink King', d: 'King cooldown 0.6s', cost: 3500, at: [5, 2], from: 'k4', fx: { cd: 600 } },
    { id: 'ls', n: 'Long Stride', d: 'The king can also move 2 squares in a straight line', cost: 100, at: [3, 3], from: 'k2', fx: { reach: 2 } },
    { id: 'rr', n: 'Royal Reach', d: 'Up to 3 squares in a straight line', cost: 700, at: [4, 3], from: 'ls', fx: { reach: 3 } },
    { id: 'rs', n: 'Royal Sprint', d: 'Up to 5 squares in a straight line', cost: 4000, at: [5, 3], from: 'rr', fx: { reach: 5 } },
    { id: 'ad', n: 'Adrenaline', d: 'A capture refunds 40% of the cooldown', cost: 500, at: [3, 4], from: 'ls', fx: { refund: 0.4 } },
    { id: 'mo', n: 'Momentum', d: 'Each capture in a row: cooldown -5% (up to -40%)', cost: 1500, at: [4, 4], from: 'ad', fx: { mom: 0.05 } },
    { id: 'ap', n: 'Autopilot', d: 'The king moves by itself (switch it on or off above)', cost: 8000, at: [5, 4], from: 'mo', fx: { auto: 1 } },
  ];
  const byId = {}; NODES.forEach((x) => { byId[x.id] = x; });

  /* ------------------------------------------------------------------ saved state */
  const fresh0 = () => ({ pawns: 0, owned: { root: 1 }, caught: 0, run: 0, crowns: 0, crowned: 0, auto: 1 });
  let S = fresh0();
  try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.owned) S = Object.assign(S, x); } catch (e) { /* ignore */ }
  S.owned.root = 1;
  Object.keys(S.owned).forEach((k) => { if (!byId[k]) delete S.owned[k]; });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
  function stats() {
    const o = Object.assign({}, BASE);
    NODES.forEach((x) => {
      if (!S.owned[x.id]) return;
      Object.keys(x.fx).forEach((k) => {
        const v = x.fx[k];
        if (LOW[k]) o[k] = o[k] ? Math.min(o[k], v) : v;
        else o[k] = Math.max(o[k], v);
      });
    });
    return o;
  }
  const miles = () => MILES.filter((m) => S.caught >= m).length;
  const mult = () => (1 + 0.1 * miles()) * (1 + 0.25 * S.crowns);
  const crownsFor = () => Math.floor(Math.sqrt(S.run / 1000));
  const fmt = (n) => {
    n = Math.floor(n);
    if (n < 10000) return String(n);
    const u = ['k', 'M', 'B', 'T']; let i = -1, v = n;
    while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, '') + u[i];
  };
  const secs = (ms) => (ms / 1000).toFixed(1).replace(/\.0$/, '') + 's';

  /* ------------------------------------------------------------------ pieces: always the Retro king and the Kirikun pawns */
  const SHEETS = { king: 'pk-retro-hd.png', pawn: 'pk-kirikun-hd.png' };
  const pieceCss = (kind) => (kind === 'king' ? `background-image:url(${SHEETS.king});background-position:${(3 / 11) * 100}% 50%` : `background-image:url(${SHEETS.pawn});background-position:${(6 / 11) * 100}% 50%`);

  /* ------------------------------------------------------------------ the game */
  let st = null;   // { king, pawns: [{sq, g}], pending: [time], cd, cdMax, T, last, streak, lastCap }
  let raf = 0, built = false, sel = "", zoom = 0.72;

  const sqIdx = (f, r) => r * 8 + f;
  function fresh() {
    const s = stats();
    st = { king: sqIdx(4, 0), pawns: [], pending: [], cd: 0, cdMax: s.cd, T: 0, last: 0, streak: 0, lastCap: 0 };
    for (let i = 0; i < s.cap; i++) st.pending.push(i * 400);
  }
  const cdNow = () => { const s = stats(); return Math.max(150, s.cd * (1 - Math.min(0.4, s.mom * st.streak))); };

  function build() {
    if (built) return;
    built = true;
    const pg = $('#incremental');
    pg.innerHTML = `
      <header class="game-header">
        <button id="inc-back" class="text-btn" aria-label="Back to menu">&larr; Menu</button>
        <span class="mode-title">Chess Incremental</span>
        <span class="inc-cur"><span class="inc-crown hidden" id="inc-crown" title="Crowns: +25% pawns each">&#9819; <b id="inc-crowns">0</b></span><span title="Pawns"><i class="inc-pawn" style="${pieceCss('pawn')}"></i><b id="inc-pawns">0</b></span></span>
      </header>
      <div class="inc-main">
        <div class="inc-left">
          <div class="inc-boardwrap">
            <div class="inc-board" id="inc-board" aria-label="Board"></div>
            <span class="inc-chip hidden" id="inc-streak"></span>
          </div>
          <p class="inc-hint" id="inc-hint">Tap a square next to your king to move. Capture pawns to earn pawns.</p>
        </div>
        <aside class="inc-tree" aria-label="Upgrade tree">
          <div class="inc-tree-head">
            <b>Upgrades</b>
            <span class="inc-btns">
              <button type="button" class="inc-tb" id="inc-auto" hidden>Auto: on</button>
              <button type="button" class="inc-tb" id="inc-zm" aria-label="Zoom out">&minus;</button>
              <button type="button" class="inc-tb" id="inc-zp" aria-label="Zoom in">+</button>
              <button type="button" class="inc-tb" id="inc-crownbtn">Coronation</button>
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
    let h = '';
    for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) h += `<div class="square ${(r + f) % 2 ? 'light' : 'dark'}" data-s="${sqIdx(f, r)}"></div>`;
    bd.innerHTML = h;
    bd.addEventListener('click', (e) => { const q = e.target.closest('.square'); if (q) tap(+q.dataset.s); });
    $('#inc-back').addEventListener('click', close);
    $('#inc-reset').addEventListener('click', () => {
      if (!window.confirm('Reset Chess Incremental? You lose everything: pawns, upgrades, crowns and milestones.')) return;
      S = fresh0(); save(); sel = ''; fresh(); renderTree(); paint();
    });
    $('#inc-crownbtn').addEventListener('click', coronate);
    $('#inc-auto').addEventListener('click', () => { S.auto = S.auto ? 0 : 1; save(); head(); });
    $('#inc-zm').addEventListener('click', () => setZoom(zoom - 0.15));
    $('#inc-zp').addEventListener('click', () => setZoom(zoom + 0.15));
    buildTree();
    panning();
  }

  /* ------------------------------------------------------------------ the tree: connected nodes, branching up and down from the king */
  const CW = 156, RH = 104, PAD = 80;
  const X = (c) => PAD + c * CW;
  let minR = 0, maxR = 0;
  const Y = (r) => PAD + (r - minR) * RH;
  function buildTree() {
    const cv = $('#inc-canvas');
    minR = Math.min(...NODES.map((x) => x.at[1])); maxR = Math.max(...NODES.map((x) => x.at[1]));
    const maxC = Math.max(...NODES.map((x) => x.at[0]));
    const W = X(maxC) + PAD, H = Y(maxR) + PAD;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    let lines = '', nodes = '';
    NODES.forEach((x) => {
      if (x.from) {
        const p = byId[x.from], x0 = X(p.at[0]), y0 = Y(p.at[1]), x1 = X(x.at[0]), y1 = Y(x.at[1]), mx = (x0 + x1) / 2;
        lines += `<path data-l="${x.id}" d="M${x0} ${y0} C ${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}"/>`;
      }
      nodes += `<button type="button" class="inc-node${x.id === 'root' ? ' root' : ''}" data-n="${x.id}" style="left:${X(x.at[0])}px;top:${Y(x.at[1])}px"><span class="in-t"></span><span class="in-d"></span><span class="in-c"></span></button>`;
    });
    // labels for the branches
    const lab = (t, c, r) => `<span class="inc-lab" style="left:${X(c)}px;top:${Y(r) - 62}px">${t}</span>`;
    nodes += lab('MONEY', 3, -4) + lab('SPAWNING', 3.5, -2) + lab('KING', 3, 2);
    cv.innerHTML = `<svg class="inc-lines" width="${W}" height="${H}">${lines}</svg>${nodes}`;
    cv.addEventListener('click', (e) => {
      const b = e.target.closest('.inc-node');
      if (!b) return;
      const id = b.dataset.n;
      if (sel === id && canBuy(byId[id])) { buy(id); return; }   // tap the selected node again to buy it
      sel = id; renderTree();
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
  /** shows the king node at the left middle at the start */
  function home() {
    setZoom(zoom);
    const sc = $('#inc-scroll');
    if (!sc) return;
    sc.scrollLeft = 0; sc.scrollTop = Math.max(0, Y(0) * zoom - sc.clientHeight / 2);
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
  const canBuy = (x) => !!x && !S.owned[x.id] && !!S.owned[x.from] && S.pawns >= x.cost;
  function renderTree() {
    NODES.forEach((x) => {
      const b = $(`.inc-node[data-n="${x.id}"]`);
      if (!b) return;
      const own = !!S.owned[x.id], open = !!S.owned[x.from] || x.id === 'root';
      b.className = 'inc-node' + (x.id === 'root' ? ' root' : '') + ' ' + (own ? 'own' : open ? (S.pawns >= x.cost ? 'can' : 'open') : 'lock') + (sel === x.id ? ' sel' : '');
      $('.in-t', b).textContent = open || own ? x.n : '???';
      $('.in-d', b).textContent = open || own ? x.d : 'Unlock the one before it first';
      $('.in-c', b).innerHTML = own ? 'Owned' : open ? `<i class="inc-pawn" style="${pieceCss('pawn')}"></i>${fmt(x.cost)}` : '';
    });
    document.querySelectorAll('.inc-lines path').forEach((p) => {
      const x = byId[p.dataset.l];
      p.setAttribute('class', S.owned[x.id] ? 'own' : S.owned[x.from] ? 'open' : '');
    });
    info(); head();
  }
  function info() {
    const el = $('#inc-info');
    const x = byId[sel];
    if (!x) { el.innerHTML = '<span class="ii-m">Tap an upgrade to see what it does. Tap it again to buy it. Drag or pinch-scroll to look around, + and &minus; zoom.</span>'; return; }
    const own = !!S.owned[x.id], open = !!S.owned[x.from];
    let r;
    if (own) r = '<span class="ii-ok">Owned</span>';
    else if (!open) r = `<span class="ii-m">Needs <b>${byId[x.from].n}</b> first</span>`;
    else if (S.pawns >= x.cost) r = `<button type="button" class="inc-buy" id="inc-buy">Buy &middot; <i class="inc-pawn" style="${pieceCss('pawn')}"></i>${fmt(x.cost)}</button>`;
    else r = `<span class="ii-m">Need <b>${fmt(x.cost - S.pawns)}</b> more pawns (${fmt(x.cost)})</span>`;
    el.innerHTML = `<span class="ii-t"><b>${open || own ? x.n : '???'}</b> ${open || own ? x.d : ''}</span><span class="ii-r">${r}</span>`;
    const bb = $('#inc-buy'); if (bb) bb.onclick = () => buy(x.id);
  }
  function head() {
    const s = stats(), m = mult();
    $('#inc-stats').innerHTML = `<span><b>${fmt(Math.round(s.value * m))}</b>/capture</span><span><b>${s.cap}</b> pawn${s.cap > 1 ? 's' : ''}</span><span><b>${secs(s.delay)}</b> spawn</span><span><b>${secs(s.cd)}</b> king</span>${s.reach > 1 ? `<span>reach <b>${s.reach}</b></span>` : ''}<span>${S.caught} captured</span>`
      + (miles() < MILES.length ? `<span class="inc-ms" title="Each milestone gives +10% pawns"><i style="width:${Math.min(100, (S.caught - (MILES[miles() - 1] || 0)) / (MILES[miles()] - (MILES[miles() - 1] || 0)) * 100)}%"></i><em>${miles()}/${MILES.length} milestones · next at ${MILES[miles()]}</em></span>` : '<span>All milestones done</span>');
    const ab = $('#inc-auto'); ab.hidden = !S.owned.ap; ab.textContent = 'Auto: ' + (S.auto ? 'on' : 'off');
    const cb = $('#inc-crownbtn'), g = crownsFor();
    cb.disabled = S.run < CROWN_AT; cb.textContent = S.run < CROWN_AT ? `Coronation ${fmt(S.run)}/${fmt(CROWN_AT)}` : `Coronation +${g}`;
    cb.classList.toggle('go', S.run >= CROWN_AT);
    $('#inc-crowns').textContent = S.crowns; $('#inc-crown').classList.toggle('hidden', !S.crowns);
  }
  function buy(id) {
    const x = byId[id];
    if (!canBuy(x)) { shake($(`.inc-node[data-n="${id}"]`)); return; }
    S.pawns -= x.cost; S.owned[id] = 1; save();
    const s = stats();
    if (x.fx.cd) st.cdMax = s.cd;
    if (x.fx.cap) while (st.pawns.length + st.pending.length < s.cap) st.pending.push(st.T + 500);
    renderTree(); paint();
    const b = $(`.inc-node[data-n="${id}"]`); if (b) { b.classList.remove('bought'); void b.offsetWidth; b.classList.add('bought'); }
  }
  function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  /** Coronation: start again with nothing, but keep crowns (+25% pawns each) and your milestones */
  function coronate() {
    const g = crownsFor();
    if (S.run < CROWN_AT || g < 1) return;
    if (!window.confirm(`Coronation: you lose your pawns and upgrades, and get ${g} crown${g > 1 ? 's' : ''} (+${g * 25}% pawns, for good). Do it?`)) return;
    S.crowns += g; S.crowned++; S.pawns = 0; S.run = 0; S.owned = { root: 1 }; sel = '';
    save(); fresh(); renderTree(); paint();
  }

  /* ------------------------------------------------------------------ playing */
  /** can the king go from a to b: a straight line (row, column or diagonal) no longer than its reach */
  function reaches(a, b, reach) {
    const dx = (b & 7) - (a & 7), dy = (b >> 3) - (a >> 3);
    if (!dx && !dy) return false;
    return Math.max(Math.abs(dx), Math.abs(dy)) <= reach && (!dx || !dy || Math.abs(dx) === Math.abs(dy));
  }
  function tap(sq) {
    if (!st) return;
    const s = stats();
    if (!reaches(st.king, sq, s.reach)) return;
    if (st.cd > 0) { shake($('.inc-king')); return; }
    go(sq);
    const h = $('#inc-hint'); if (h && S.caught > 2) h.textContent = 'Longer reach, faster cooldowns and more pawns are in the tree on the right.';
  }
  function go(sq) {
    const s = stats();
    const i = st.pawns.findIndex((p) => p.sq === sq);
    st.king = sq;
    let refund = 0;
    if (i >= 0) {
      const p = st.pawns.splice(i, 1)[0];
      S.caught++;
      st.streak = st.T - st.lastCap < 8000 ? st.streak + 1 : 1; st.lastCap = st.T;
      const lucky = s.luck && Math.random() < s.luck, bounty = s.bounty && S.caught % s.bounty === 0;
      let gain = s.value * (lucky ? 5 : 1) * (p.g ? 10 : 1) * (bounty ? 10 : 1);
      gain = Math.max(1, Math.round(gain * mult() + (s.interest ? Math.min(S.pawns * s.interest, s.value * mult() * 20) : 0)));
      S.pawns += gain; S.run += gain; save();
      st.pending.push(st.T + s.delay);
      pop(sq, '+' + fmt(gain) + (bounty ? ' bounty!' : p.g ? ' golden!' : lucky ? ' lucky!' : ''), p.g || bounty ? 'gold' : lucky ? 'lucky' : '');
      burst(sq);
      if (MILES.includes(S.caught)) toast(`Milestone! ${S.caught} captured: +10% pawns`);
      refund = s.refund;
      renderTree();
    }
    st.cdMax = cdNow(); st.cd = st.cdMax * (1 - refund);
    paint();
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
  function burst(sq) {
    const cell = $(`#inc-board .square[data-s="${sq}"]`);
    if (!cell) return;
    for (let i = 0; i < 6; i++) {
      const e = document.createElement('i'); e.className = 'inc-spark';
      const a = (i / 6) * Math.PI * 2;
      e.style.setProperty('--dx', Math.cos(a) * 130 + '%'); e.style.setProperty('--dy', Math.sin(a) * 130 + '%');
      cell.appendChild(e); setTimeout(() => e.remove(), 520);
    }
  }
  function spawn() {
    const s = stats();
    let free = [];
    for (let q = 0; q < 64; q++) if (q !== st.king && !st.pawns.some((p) => p.sq === q)) free.push(q);
    if (s.magnet) { const near = free.filter((q) => Math.max(Math.abs((q & 7) - (st.king & 7)), Math.abs((q >> 3) - (st.king >> 3))) <= s.magnet); if (near.length) free = near; }
    if (!free.length) return;
    st.pawns.push({ sq: free[Math.floor(Math.random() * free.length)], g: !!(s.gold && Math.random() < s.gold) });
  }
  /** Autopilot: head for the nearest pawn */
  function autoStep() {
    if (!st.pawns.length) return;
    const s = stats();
    let best = null, bd = 1e9;
    for (let q = 0; q < 64; q++) {
      if (!reaches(st.king, q, s.reach)) continue;
      const hit = st.pawns.some((p) => p.sq === q);
      let d = 1e9;
      st.pawns.forEach((p) => { d = Math.min(d, Math.max(Math.abs((q & 7) - (p.sq & 7)), Math.abs((q >> 3) - (p.sq >> 3)))); });
      if (hit) d = -1;
      if (d < bd) { bd = d; best = q; }
    }
    if (best != null) go(best);
  }

  /** draws the board pieces, the cooldown bar and the numbers */
  function paint() {
    const bd = $('#inc-board');
    if (!bd) return;
    const s = stats();
    bd.querySelectorAll('.square').forEach((c) => {
      const q = +c.dataset.s;
      const isK = q === st.king, p = st.pawns.find((x) => x.sq === q);
      const want = isK ? 'king' : p ? (p.g ? 'gold' : 'pawn') : '';
      let pc = c.querySelector('.inc-pc');
      if (pc && pc.dataset.k !== want) { pc.remove(); pc = null; }
      if (want && !pc) {
        pc = document.createElement('i'); pc.className = 'inc-pc ' + (want === 'king' ? 'inc-king' : 'inc-ep' + (want === 'gold' ? ' gold' : '')); pc.dataset.k = want;
        pc.setAttribute('style', pieceCss(want === 'king' ? 'king' : 'pawn'));
        if (want === 'king') pc.innerHTML = '<u class="inc-fill"></u><em class="inc-t"></em>';
        c.appendChild(pc);
      }
      c.classList.toggle('inc-go', st.cd <= 0 && reaches(st.king, q, s.reach));
    });
    $('#inc-pawns').textContent = fmt(S.pawns);
    const ch = $('#inc-streak');
    if (ch) { const on = s.mom && st.streak > 1; ch.classList.toggle('hidden', !on); if (on) ch.textContent = 'Streak x' + st.streak; }
    bar();
  }
  function bar() {
    const k = $('.inc-king');
    if (!k) return;
    const f = $('.inc-fill', k), t = $('.inc-t', k), on = st.cd > 0;
    f.style.height = on ? Math.min(100, (1 - st.cd / st.cdMax) * 100) + '%' : '0%';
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
      if (st.streak && st.T - st.lastCap > 8000) { st.streak = 0; paint(); }
      if (st.cd > 0) {
        st.cd -= dt;
        if (st.cd <= 0) {   // the bar is full: it flashes once and the king can move
          st.cd = 0;
          const k = $('.inc-king'); if (k) { k.classList.remove('ready'); void k.offsetWidth; k.classList.add('ready'); }
          paint();
        }
      }
      let changed = false;
      for (let i = st.pending.length - 1; i >= 0; i--) {
        if (st.pending[i] <= st.T) { st.pending.splice(i, 1); spawn(); changed = true; }
      }
      if (st.cd <= 0 && S.owned.ap && S.auto && st.pawns.length) { autoStep(); changed = false; }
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
    renderTree(); paint();
    requestAnimationFrame(home);
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function close() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ignore */ }
    LP.showPage('menu');
  }

  LP.incremental = { open };
})();
