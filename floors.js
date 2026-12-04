/* Floors of Fate (WIP): step one is a 15x15 baseplate you walk around on, seeing 9x9 at a time */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const N = 15, VIEW = 9;
  let built = false, cv, ctx, raf = 0, W = 0, H = 0, T = 0, ox = 0, oy = 0, dpr = 1;
  const p = { x: 7, y: 7, fx: 7, fy: 7, t0: 0, from: null };   // tile position, drawn position, tween
  const cam = { x: 7, y: 7 };                                    // camera centre in tile units
  let held = null, nextRep = 0, bump = 0, bumpDir = null;
  const STEP = 130, REPEAT = 150;

  const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0] };

  function build() {
    if (built) return;
    built = true;
    const pg = document.getElementById('floors');
    pg.innerHTML = `<canvas id="fl-cv" aria-label="Floors of Fate (WIP): 15 by 15 floor, you can see 9 by 9"></canvas>
      <button type="button" id="fl-logo" class="fl-logo" aria-label="Floors of Fate (WIP). Back to the main menu"><span>FLOORS</span><span>OF</span><span>FATE</span><i>WIP</i></button>
      <div class="fl-pad" aria-hidden="false">
        <button type="button" data-d="0,-1" class="u" aria-label="Up">&#9650;</button>
        <button type="button" data-d="-1,0" class="l" aria-label="Left">&#9664;</button>
        <button type="button" data-d="1,0" class="r" aria-label="Right">&#9654;</button>
        <button type="button" data-d="0,1" class="d" aria-label="Down">&#9660;</button>
      </div>`;
    cv = pg.querySelector('#fl-cv');
    ctx = cv.getContext('2d');
    pg.querySelector('#fl-logo').addEventListener('click', close);
    pg.querySelectorAll('.fl-pad button').forEach((b) => {
      const d = b.dataset.d.split(',').map(Number);
      const down = (e) => { e.preventDefault(); held = d; step(d[0], d[1]); nextRep = performance.now() + 220; };
      const up = () => { if (held === d) held = null; };
      b.addEventListener('pointerdown', down);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, up));
    });
    // swipe anywhere on the floor
    let sx = 0, sy = 0, sid = null;
    cv.addEventListener('pointerdown', (e) => { sid = e.pointerId; sx = e.clientX; sy = e.clientY; });
    cv.addEventListener('pointerup', (e) => {
      if (e.pointerId !== sid) return; sid = null;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      Math.abs(dx) > Math.abs(dy) ? step(dx > 0 ? 1 : -1, 0) : step(0, dy > 0 ? 1 : -1);
    });
    document.addEventListener('keydown', (e) => {
      if (!active()) return;
      const d = KEYS[e.key];
      if (!d) return;
      e.preventDefault();
      if (held !== d) { held = d; step(d[0], d[1]); nextRep = performance.now() + 220; }
    });
    document.addEventListener('keyup', (e) => { if (KEYS[e.key] && held === KEYS[e.key]) held = null; });
    window.addEventListener('resize', size);
    window.addEventListener('blur', () => { held = null; });
  }

  const active = () => !!document.querySelector('#floors.active');

  function size() {
    if (!cv) return;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    T = Math.floor(Math.min(W, H) / VIEW);            // one tile: 9 of them fill the short side
    ox = Math.floor((W - T * VIEW) / 2); oy = Math.floor((H - T * VIEW) / 2);
  }

  /** try to move one tile; the board edge stops you */
  function step(dx, dy) {
    const now = performance.now();
    if (now - p.t0 < STEP * .6) return false;
    const nx = p.x + dx, ny = p.y + dy;
    if (nx < 0 || ny < 0 || nx >= N || ny >= N) { bump = now; bumpDir = [dx, dy]; return false; }
    p.from = { x: p.fx, y: p.fy }; p.x = nx; p.y = ny; p.t0 = now;
    return true;
  }
  LP.floorsState = () => ({ x: p.x, y: p.y, cx: cam.x, cy: cam.y, tile: T, n: N, view: VIEW });
  LP.floorsStep = step;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!active()) { raf = 0; cancelAnimationFrame(raf); return; }
    if (held && now >= nextRep) { step(held[0], held[1]); nextRep = now + REPEAT; }
    // ease the drawn player and the camera
    const k = Math.min(1, (now - p.t0) / STEP), e = 1 - Math.pow(1 - k, 3);
    if (p.from) { p.fx = p.from.x + (p.x - p.from.x) * e; p.fy = p.from.y + (p.y - p.from.y) * e; if (k >= 1) p.from = null; }
    cam.x += (p.fx - cam.x) * .25; cam.y += (p.fy - cam.y) * .25;
    draw(now);
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0c0c0e'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, T * VIEW, T * VIEW); ctx.clip();
    // light blue sky where there is no floor
    const g = ctx.createLinearGradient(0, oy, 0, oy + T * VIEW);
    g.addColorStop(0, '#a9defa'); g.addColorStop(1, '#7cc4f0');
    ctx.fillStyle = g; ctx.fillRect(ox, oy, T * VIEW, T * VIEW);
    // soft clouds drifting by
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    for (let i = 0; i < 5; i++) {
      const cx = ((now / 60 * (.6 + i * .2) + i * 230) % (T * VIEW + 160)) - 80 + ox;
      const cy = oy + T * (1 + i * 1.7) % (T * VIEW);
      ctx.beginPath(); ctx.ellipse(cx, cy, T * .7, T * .2, 0, 0, 7); ctx.ellipse(cx + T * .4, cy - T * .12, T * .4, T * .18, 0, 0, 7); ctx.fill();
    }
    const left = cam.x - VIEW / 2 + .5, top = cam.y - VIEW / 2 + .5;   // board coordinate of the view's top-left corner
    const sx = (bx) => ox + (bx - left) * T, sy = (by) => oy + (by - top) * T;
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(N - 1, Math.ceil(left + VIEW));
    const y0 = Math.max(0, Math.floor(top)), y1 = Math.min(N - 1, Math.ceil(top + VIEW));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#7a9a5b' : '#ecebd0';
      ctx.fillRect(Math.round(sx(x)), Math.round(sy(y)), Math.ceil(T), Math.ceil(T));
    }
    // a thin lip along the edge of the floor
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = Math.max(2, T * .05);
    ctx.strokeRect(sx(0), sy(0), N * T, N * T);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(sx(0), sy(N), N * T, T * .12);
    // the player: a white king
    let px = sx(p.fx) + T / 2, py = sy(p.fy) + T / 2;
    if (bumpDir && now - bump < 140) { const b = Math.sin((now - bump) / 140 * Math.PI) * T * .12; px += bumpDir[0] * b; py += bumpDir[1] * b; }
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(px, py + T * .36, T * .26, T * .08, 0, 0, 7); ctx.fill();
    ctx.font = Math.round(T * .82) + "px 'Segoe UI Symbol','Noto Sans Symbols 2','DejaVu Sans','Apple Symbols',sans-serif";
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, T * .06); ctx.strokeStyle = '#1c1c1c'; ctx.lineJoin = 'round';
    ctx.strokeText('♚︎', px, py); ctx.fillStyle = '#fff'; ctx.fillText('♚︎', px, py);
    ctx.restore();
  }

  function open() {
    build();
    LP.showPage('floors');
    size();
    cam.x = p.fx; cam.y = p.fy;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function close() {
    held = null;
    LP.showPage('menu');
  }

  LP.floors = { open, close };
})();
