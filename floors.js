/* Floors of Fate (WIP): the core. Walking, camera, drawing the player, and switching between the Lobby and a floor. */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const VIEW = 9;
  let built = false, cv, ctx, raf = 0, W = 0, H = 0, T = 0, ox = 0, oy = 0, dpr = 1, last = 0;
  const p = { x: 7, y: 13, fx: 7, fy: 13, t0: 0, from: null };   // tile position, drawn position, tween
  const cam = { x: 7, y: 13 };                                    // camera centre in tile units
  let held = null, nextRep = 0, bump = 0, bumpDir = null;
  const STEP = 130, MOVE_CD = 200;             // a step takes 130ms to slide, and you can move again every 0.2s
  const JUMP_MS = 400, COYOTE = 100, BUF = 100;  // jump lasts 0.4s; 0.1s of coyote time after walking off an edge; 0.1s of jump buffering
  let air = null, jbuf = 0, voidT = 0;           // air = the jump in progress, jbuf = when jump was last pressed too early, voidT = when you stepped onto thin air
  const mir = () => !!(LP.floorsUI && LP.floorsUI.mirror && LP.floorsUI.mirror());   // Glassed! (Magic Mirror): 10% quicker moves, 20% longer jumps
  const moveCd = () => MOVE_CD * (mir() ? .9 : 1);
  let scene = null;                            // null = the Lobby, otherwise a floor
  const cur = () => scene || LP.floorsLobby;
  let fall = -1, fallDone = null, gone = false;   // falling into the void
  const STICK = 1.5;                           // the Pointer's stick is this many tiles long (hand on top of that)
  let aim = -Math.PI / 2, poke = -1e9, ring = null;
  let picking = false, kind = 'k', sheet = null, sheetUrl = '', sheetPx = false;
  const CELL = { p: 0, b: 1, q: 2, k: 3, n: 4, r: 5 };
  const GLYPH = { p: '\u265F', b: '\u265D', q: '\u265B', k: '\u265A', n: '\u265E', r: '\u265C' };
  const NAMES = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
  const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0] };

  /* keyboard: several arrow keys held together make a diagonal */
  const keysDown = new Set();
  const kk = (k) => (k.length === 1 ? k.toLowerCase() : k);
  const fromKeys = () => { let x = 0, y = 0; keysDown.forEach((k) => { x += KEYS[k][0]; y += KEYS[k][1]; }); return x || y ? [Math.sign(x), Math.sign(y)] : null; };

  const imgs = {};
  const img = (src) => imgs[src] || (imgs[src] = Object.assign(new Image(), { src }));
  LP.floorsImg = img;
  ['floors-sun.png', 'floors-poster.png', 'floors-pointer.png', 'floors-coin-spin.png', 'floors-clock.png', 'floors-host.png', 'floors-wood.png', 'floors-metal.png', 'floors-logo.png', 'floors-teddy.png', 'floors-wheel.png', 'floors-wheel-pointer.png', 'floors-dpad.png', 'floors-turret.png', 'mr.png'].forEach(img);

  function build() {
    if (built) return;
    built = true;
    const pg = document.getElementById('floors');
    pg.innerHTML = `<canvas id="fl-cv" aria-label="Floors of Fate (WIP): you can see 9 by 9 tiles at a time"></canvas>
      <button type="button" id="fl-logo" class="fl-logo" aria-label="Floors of Fate (WIP). Back to the main menu"><img src="logo.png" alt=""><i>WIP</i></button>
      <div class="fl-pick hidden" id="fl-pick" role="dialog" aria-label="Pick your piece"></div>
      <div class="fl-pad" aria-hidden="false">
        <img class="fl-art" src="floors-dpad.png" alt=""><i class="fl-mid" id="fl-mid"></i>
        <button type="button" data-d="-1,-1" class="b ul" aria-label="Up left"></button>
        <button type="button" data-d="0,-1" class="b u" aria-label="Up"></button>
        <button type="button" data-d="1,-1" class="b ur" aria-label="Up right"></button>
        <button type="button" data-d="-1,0" class="b l" aria-label="Left"></button>
        <button type="button" data-d="1,0" class="b r" aria-label="Right"></button>
        <button type="button" data-d="-1,1" class="b dl" aria-label="Down left"></button>
        <button type="button" data-d="0,1" class="b d" aria-label="Down"></button>
        <button type="button" data-d="1,1" class="b dr" aria-label="Down right"></button>
      </div>
      <button type="button" class="fl-jump" id="fl-jump" aria-label="Jump"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3l9 10h-5.500v8h-7v-8H3z"/></svg></button>`;
    if (LP.floorsUI) LP.floorsUI.mount(pg, { piece: () => pickPiece(), menu: () => close(), busy: () => picking });
    if (LP.floorsGame) LP.floorsGame.mount(pg);
    cv = pg.querySelector('#fl-cv');
    ctx = cv.getContext('2d');
    pg.querySelector('#fl-logo').addEventListener('click', close);
    pg.querySelectorAll('.fl-pad button[data-d]').forEach((b) => {
      const d = b.dataset.d.split(',').map(Number);
      const down = (e) => { e.preventDefault(); if (blocked()) return; held = d; step(d[0], d[1]); nextRep = performance.now() + 220; };
      const up = () => { if (held === d) held = null; };
      b.addEventListener('pointerdown', down);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, up));
    });
    pg.querySelector('#fl-jump').addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
    // swipe anywhere on the floor
    let sx = 0, sy = 0, sid = null;
    cv.addEventListener('pointerdown', (e) => { sid = e.pointerId; sx = e.clientX; sy = e.clientY; });
    cv.addEventListener('pointerup', (e) => {
      if (e.pointerId !== sid || blocked()) return; sid = null;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) { point(e); return; }
      Math.abs(dx) > Math.abs(dy) ? step(dx > 0 ? 1 : -1, 0) : step(0, dy > 0 ? 1 : -1);
    });
    document.addEventListener('keydown', (e) => {
      if (!active() || blocked()) return;
      if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) jump(); return; }
      const k = kk(e.key), d = KEYS[k];
      if (!d) return;
      e.preventDefault();
      keysDown.add(k);
      const nd = fromKeys();
      if (nd && (!held || held[0] !== nd[0] || held[1] !== nd[1])) { held = nd; step(nd[0], nd[1]); nextRep = performance.now() + 220; }
    });
    document.addEventListener('keyup', (e) => { const k = kk(e.key); if (KEYS[k]) { keysDown.delete(k); held = fromKeys(); } });
    window.addEventListener('resize', size);
    window.addEventListener('blur', () => { held = null; keysDown.clear(); });
  }


  const blocked = () => picking || fall >= 0 || gone || !!(LP.floorsUI && LP.floorsUI.blocked()) || !!(LP.floorsGame && LP.floorsGame.busy());
  const active = () => !!document.querySelector('#floors.active');

  /** with the Pointer equipped, tapping the floor aims it at that tile for a moment; the floor can react to taps too */
  function point(e) {
    const r = cv.getBoundingClientRect();
    const left = cam.x - VIEW / 2 + .5, top = cam.y - VIEW / 2 + .5;
    const bx = Math.floor(left + (e.clientX - r.left - ox) / T), by = Math.floor(top + (e.clientY - r.top - oy) / T);
    if (LP.floorsUI && LP.floorsUI.use && LP.floorsUI.use()) return;   // a food or a Magic Mirror in your hand gets used instead
    const s = cur();
    if (s.onTap) s.onTap(bx, by);
    if (!LP.floorsUI || LP.floorsUI.equipped() !== 'pointer') return;
    const dx = bx - p.fx, dy = by - p.fy;
    if (dx || dy) aim = Math.atan2(dy, dx);
    poke = performance.now(); ring = { x: bx, y: by, t: poke };
  }

  const grounded = () => { const s = scene; return !s || !s.ground || s.ground(p.x, p.y); };
  function dropNow(now) { if (fall >= 0 || gone) return; fall = now; held = null; fallDone = () => LP.floorsGame && LP.floorsGame.die((scene && scene.cause) || 'fall'); }
  function startJump(now) { const m = mir(); air = { t0: now, dur: JUMP_MS * (m ? 1.2 : 1), h: m ? 1.2 : 1 }; voidT = 0; jbuf = 0; }
  function jump() {
    const now = performance.now();
    if (!active() || blocked()) return;
    if (air) { jbuf = now; return; }                                   // pressed a little before landing: buffered
    if (grounded() || (voidT && now - voidT <= COYOTE)) startJump(now); // on the ground, or just stepped off an edge
  }

  /** try to move one tile; the scene decides what is walkable */
  function step(dx, dy) {
    const now = performance.now();
    if (now - p.t0 < moveCd() - 6) return false;
    const nx = p.x + dx, ny = p.y + dy, s = cur();
    if (!s.walkable(nx, ny)) { if (s.bump) s.bump(nx, ny); bump = now; bumpDir = [dx, dy]; return false; }
    aim = Math.atan2(dy, dx);
    p.from = { x: p.fx, y: p.fy }; p.x = nx; p.y = ny; p.t0 = now;
    if (s.onStep) s.onStep(nx, ny);
    return true;
  }
  LP.floorsState = () => ({ x: p.x, y: p.y, cx: cam.x, cy: cam.y, tile: T, view: VIEW, scene: scene ? 'floor' : 'lobby' });
  LP.floorsStep = step;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!active()) { raf = 0; cancelAnimationFrame(raf); return; }
    const dt = Math.min(.25, (now - (last || now)) / 1000); last = now;
    if (held && now >= nextRep && !blocked()) { step(held[0], held[1]); nextRep = now + moveCd(); }
    // ease the drawn player and the camera
    const k = Math.min(1, (now - p.t0) / STEP), e = 1 - Math.pow(1 - k, 3);
    if (p.from) { p.fx = p.from.x + (p.x - p.from.x) * e; p.fy = p.from.y + (p.y - p.from.y) * e; if (k >= 1) p.from = null; }
    const ct = scene && scene.camTarget && scene.camTarget(now);   // a floor can pan the camera (the wheel does while it spins)
    cam.x += ((ct ? ct[0] : p.fx) - cam.x) * .14; cam.y += ((ct ? ct[1] : p.fy) - cam.y) * .14;
    // jumping: landing on thin air drops you, but only after the jump ends (0.1s coyote time if you simply walked off)
    let landed = false;
    if (air && now - air.t0 >= air.dur) { air = null; landed = true; }
    if (scene && !air && fall < 0 && !gone) {
      if (!grounded()) { if (landed || (voidT && now - voidT >= COYOTE)) dropNow(now); else if (!voidT) voidT = now; } else voidT = 0;
    } else if (air) voidT = 0;
    if (landed && jbuf && now - jbuf <= BUF && fall < 0 && !gone && grounded()) startJump(now);
    if (fall >= 0 && now - fall > 900) { fall = -1; gone = true; const cb = fallDone; fallDone = null; if (cb) cb(); }
    if (LP.floorsGame) LP.floorsGame.tick(now, dt);
    draw(now);
  }

  function size() {
    if (!cv) return;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    T = Math.floor(Math.min(W, H) / VIEW);            // one tile: 9 of them fill the short side
    ox = Math.floor((W - T * VIEW) / 2); oy = Math.floor((H - T * VIEW) / 2);
  }

  /* ---- the skin you have equipped (the picture set of player 1); neon and other non-picture sets fall back to the plain glyph */
  function loadSkin() {
    let v = '';
    try { v = getComputedStyle(document.documentElement).getPropertyValue('--sheet').trim(); } catch (e) { /* ignore */ }
    const m = /url\(["']?([^"')]+)["']?\)/.exec(v);
    const u = m ? m[1] : '';
    if (u === sheetUrl) return;
    sheetUrl = u; sheet = null; sheetPx = /pixel/i.test(u);
    if (!u) return;
    const im = new Image();
    im.onload = () => { if (sheetUrl === u) { sheet = im; syncPiece(); } };
    im.src = u;
  }


  const syncPiece = () => { if (LP.floorsUI) LP.floorsUI.setPiece(kind, sheetUrl, sheetPx, CELL[kind], GLYPH[kind]); };

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0c0c0e'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, T * VIEW, T * VIEW); ctx.clip();
    const left = cam.x - VIEW / 2 + .5, top = cam.y - VIEW / 2 + .5;   // board coordinate of the view's top-left corner
    const sx = (bx) => ox + (bx - left) * T, sy = (by) => oy + (by - top) * T;
    const R = (x, y, w, h) => ctx.fillRect(Math.round(sx(x)), Math.round(sy(y)), Math.ceil(w * T), Math.ceil(h * T));
    const env = { ctx, T, W, H, ox, oy, VIEW, now, left, top, sx, sy, R, p, cam, img };
    const s = cur();
    s.draw(env);
    actors(env);
    if (s.drawFg) s.drawFg(env);
    ctx.restore();
  }

  let mc = null;
  /** draws the piece (your skin, or the plain glyph) centred on 0,0 */
  function paintPiece(c) {
    if (sheet) {
      const cw = sheet.naturalWidth / 12, sz = T * .92;
      c.imageSmoothingEnabled = !sheetPx;
      c.drawImage(sheet, CELL[kind] * cw, 0, cw, sheet.naturalHeight, -sz / 2, -sz / 2 - T * .04, sz, sz);
    } else {
      c.font = Math.round(T * .82) + "px 'Segoe UI Symbol','Noto Sans Symbols 2','DejaVu Sans','Apple Symbols',sans-serif";
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = Math.max(2, T * .06); c.strokeStyle = '#1c1c1c'; c.lineJoin = 'round';
      c.strokeText(GLYPH[kind] + '\uFE0E', 0, 0); c.fillStyle = '#fff'; c.fillText(GLYPH[kind] + '\uFE0E', 0, 0);
    }
  }

  /** the Pointer, the held Clock and the player, wearing the skin you equipped */
  function actors(env) {
    const { now, sx, sy } = env;
    const eq = LP.floorsUI ? LP.floorsUI.equipped() : null;
    if (gone) return;
    let fs = 1, fy = 0, jy = 0;
    if (air) jy = Math.sin(Math.min(1, (now - air.t0) / air.dur) * Math.PI) * T * .55 * air.h;
    if (fall >= 0) { const f = Math.min(1, (now - fall) / 900); fs = 1 - f * .85; fy = f * f * T * 1.6; }
    // the Pointer: a stick (1.5 tiles) with a hand on the end, held out toward where you last moved or tapped
    if (ring && now - ring.t > 1500) ring = null;
    if (ring) {
      ctx.globalAlpha = Math.min(1, (1500 - (now - ring.t)) / 500);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, T * .05); ctx.beginPath();
      ctx.arc(sx(ring.x + .5), sy(ring.y + .5), T * (.22 + .06 * Math.sin((now - ring.t) / 110)), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    const hand = img('floors-pointer.png');
    if (hand.naturalWidth && eq === 'pointer' && fall < 0) {
      const tot = T * STICK / .594, w = tot * hand.naturalWidth / hand.naturalHeight;
      const k = 1 + .1 * Math.sin(Math.min(1, (now - poke) / 260) * Math.PI) * (now - poke < 260 ? 1 : 0);
      ctx.save(); ctx.translate(sx(p.fx) + T / 2, sy(p.fy) + T / 2 - jy); ctx.rotate(aim + Math.PI / 2);
      ctx.drawImage(hand, -w / 2, -tot * k, w, tot * k); ctx.restore();
    }
    // the player
    let px = sx(p.fx) + T / 2, py = sy(p.fy) + T / 2 + fy;
    if (bumpDir && now - bump < 140) { const b = Math.sin((now - bump) / 140 * Math.PI) * T * .12; px += bumpDir[0] * b; py += bumpDir[1] * b; }
    const mirror = mir();
    if (fall < 0) { ctx.fillStyle = `rgba(0,0,0,${(mirror ? .12 : .35) * (1 - jy / (T * .9))})`; ctx.beginPath(); ctx.ellipse(px, py + T * .36, T * .26 * (1 - jy / (T * 2)), T * .08, 0, 0, 7); ctx.fill(); }
    py -= jy;
    ctx.save(); ctx.translate(px, py); ctx.scale(fs, fs); ctx.rotate(fall >= 0 ? (now - fall) / 260 : 0);
    if (mirror) {
      // Magic Mirror: a white copy of the piece that is 80% see-through
      const ms = Math.ceil(T * 1.4);
      if (!mc || mc.width !== Math.round(ms * dpr)) { mc = document.createElement('canvas'); mc.width = mc.height = Math.round(ms * dpr); }
      const m = mc.getContext('2d'); m.setTransform(dpr, 0, 0, dpr, 0, 0); m.clearRect(0, 0, ms, ms);
      m.save(); m.translate(ms / 2, ms / 2); paintPiece(m); m.restore();
      m.globalCompositeOperation = 'source-atop'; m.fillStyle = '#fff'; m.fillRect(0, 0, ms, ms); m.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = .2; ctx.drawImage(mc, -ms / 2, -ms / 2, ms, ms); ctx.globalAlpha = 1;
    } else paintPiece(ctx);
    ctx.restore();
    // the Clock: held in front of the piece
    if (eq === 'clock' && fall < 0) {
      const cx = px + T * .34, cy = py + T * .16, r = T * .2, d = new Date();
      ctx.fillStyle = '#161616'; ctx.beginPath(); ctx.arc(cx, cy, r + T * .03, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4efe3'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineCap = 'round';
      const h = (a, l, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(a) * r * l, cy - Math.cos(a) * r * l); ctx.stroke(); };
      h((d.getHours() % 12 + d.getMinutes() / 60) * Math.PI / 6, .5, Math.max(1.5, T * .03)); h(d.getMinutes() * Math.PI / 30, .8, Math.max(1, T * .02));
    }
  }

  /** asked every time the mode opens: which piece do you want to be? (looks only, you always move like a king) */
  function pickPiece() {
    const el = document.getElementById('fl-pick');
    picking = true; held = null;
    loadSkin();
    const bg = sheetUrl ? `background-image:url(${sheetUrl});background-size:1200% 100%;${sheetPx ? 'image-rendering:pixelated;' : ''}` : '';
    el.innerHTML = `<div class="fl-pk"><h2>Pick your piece</h2><p>Just for looks. You always walk like a king.</p><div class="fl-pcs">` +
      ['p', 'n', 'b', 'r', 'q', 'k'].map((k) => `<button type="button" data-k="${k}" class="fl-pc${k === kind ? ' on' : ''}" aria-label="${NAMES[k]}"><i style="${sheetUrl ? bg + 'background-position:' + (CELL[k] / 11 * 100) + '% 50%' : ''}">${sheetUrl ? '' : GLYPH[k] + '︎'}</i><span>${NAMES[k]}</span></button>`).join('') + '</div></div>';
    el.classList.remove('hidden');
    el.querySelectorAll('.fl-pc').forEach((b) => b.addEventListener('click', () => { kind = b.dataset.k; picking = false; el.classList.add('hidden'); syncPiece(); }));
  }


  /** put the player on a tile (no walking animation) */
  function place(x, y) {
    air = null; jbuf = 0; voidT = 0;
    p.x = p.fx = x; p.y = p.fy = y; p.from = null; p.t0 = 0; held = null; bumpDir = null; fall = -1; gone = false;
    cam.x = x; cam.y = y;
  }
  function setScene(s) { scene = s; }

  function open() {
    build();
    LP.showPage('floors');
    size();
    // every visit starts at the bottom of the lobby
    scene = null;
    if (LP.floorsGame) LP.floorsGame.reset();
    place(LP.floorsLobby.spawn[0], LP.floorsLobby.spawn[1]);
    if (LP.floorsUI) LP.floorsUI.reset();
    pickPiece();
    last = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function close() {
    held = null;
    LP.showPage('menu');
  }

  LP.floorsCore = {
    p, place, setScene, img, jump, airborne: () => !!air,
    fall: (cb) => { if (fall < 0 && !gone) { fall = performance.now(); fallDone = cb; held = null; } },
    get scene() { return scene; },
  };
  LP.floors = { open, close };
})();
