/* Floors of Fate (WIP): the Lobby scene. A 15x15 room with an elevator set into the north wall. */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const N = 15;
  // the elevator is beyond the floor: its door is the gap at the wall line
  const inElev = (x, y) => x >= 6 && x <= 8 && y >= -3 && y <= -2;
  const walkable = (x, y) => (x >= 0 && y >= 0 && x < N && y < N) || inElev(x, y) || (x === 7 && y === -1);
  const rnd = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const WALL = '#d9ccaa', WALL2 = '#cdbf9b', WOOD = '#4a2a18', WOOD2 = '#6b4128';

  /** things on the north wall around the elevator: direction lamp, clock, floor number, and the mode notice */
  function wallDecor(env) {
    const { ctx, T, R, sx, sy } = env;
    const box = (x, y, w, h, fill, line) => { ctx.fillStyle = line; R(x - .08, y - .08, w + .16, h + .16); ctx.fillStyle = fill; R(x, y, w, h); };
    const txt = (s, x, y, px, col, font) => { ctx.font = `${font || 'bold'} ${Math.round(T * px)}px 'Lato', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, sx(x), sy(y)); };
    // flat drop shadows behind everything that hangs on the wall (light comes from the top left)
    ctx.fillStyle = 'rgba(40,24,8,.3)';
    R(4.78 + .14, -5.35 + .12, .2, 5.35); R(10.02 + .14, -5.35 + .12, .2, 5.35); R(4.78, -5.55 + .12, 5.44 + .14, .2);
    R(6.12 + .16, -7.13 + .16, 2.76, 1.11); R(2.85 + .14, -3.95 + .16, 1.8, 1.8 * 434 / 359); R(10.37 + .16, -2.63 + .16, 1.46, 1.01);
    ctx.beginPath(); ctx.arc(sx(11.1) + T * .16, sy(-4.2) + T * .18, T * .67, 0, 7); ctx.fill();
    // wooden frame down both sides of the elevator, like the real doorway
    ctx.fillStyle = WOOD; R(4.78, -5.35, .2, 5.35); R(10.02, -5.35, .2, 5.35); R(4.78, -5.55, 5.44, .2);
    ctx.fillStyle = WOOD2; R(4.78, -5.35, .05, 5.35); R(10.02, -5.35, .05, 5.35);
    // up / down lamp above the door: it always shows UP
    box(6.2, -7.05, 2.6, .95, '#2a2520', '#6b4128');
    ctx.fillStyle = '#fff3a6'; ctx.beginPath(); ctx.moveTo(sx(6.6), sy(-6.3)); ctx.lineTo(sx(7.1), sy(-6.3)); ctx.lineTo(sx(6.85), sy(-6.85)); ctx.closePath(); ctx.fill();
    ctx.shadowColor = '#ffe27a'; ctx.shadowBlur = T * .25; ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#5a4a1c'; ctx.beginPath(); ctx.moveTo(sx(7.9), sy(-6.85)); ctx.lineTo(sx(8.4), sy(-6.85)); ctx.lineTo(sx(8.15), sy(-6.3)); ctx.closePath(); ctx.fill();
    // the mode poster, left of the elevator
    const po = LP.floorsImg('floors-poster.png');
    if (po.naturalWidth) { const pw = 1.8, ph = pw * po.naturalHeight / po.naturalWidth; ctx.drawImage(po, sx(2.85), sy(-3.95), pw * T, ph * T); }
    // clock, right of the elevator: it shows your real time
    const cx = sx(11.1), cy = sy(-4.2), r = T * .6, d = new Date();
    ctx.fillStyle = '#161616'; ctx.beginPath(); ctx.arc(cx, cy, r + T * .07, 0, 7); ctx.fill();
    ctx.fillStyle = '#f4efe3'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#222'; ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, l = i % 3 ? .09 : .15; ctx.lineWidth = Math.max(1, T * (i % 3 ? .02 : .035)); ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * r * .9, cy - Math.cos(a) * r * .9); ctx.lineTo(cx + Math.sin(a) * r * (.9 - l * 1.4), cy - Math.cos(a) * r * (.9 - l * 1.4)); ctx.stroke(); }
    const hand = (ang, len, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(ang) * r * len, cy - Math.cos(ang) * r * len); ctx.stroke(); };
    const s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = d.getHours() % 12 + m / 60;
    hand(h * Math.PI / 6, .5, Math.max(2, T * .05), '#111'); hand(m * Math.PI / 30, .78, Math.max(2, T * .035), '#111'); hand(s * Math.PI / 30, .85, Math.max(1, T * .015), '#c0392b');
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(cx, cy, T * .035, 0, 7); ctx.fill();
    // floor number plaque
    box(10.45, -2.55, 1.3, .85, '#16130f', '#4a2a18');
    ctx.strokeStyle = '#c9a85a'; ctx.lineWidth = Math.max(1, T * .02); ctx.strokeRect(sx(10.53), sy(-2.47), T * 1.14, T * .69);
    txt(String((LP.floorsRun || {}).entered || 0), 11.1, -2.12, .5, '#f3e6c8', 'bold');
  }

  function draw(env) {
    const { ctx, T, ox, oy, VIEW, R, sx, sy, left, top, now } = env;
    // the wall seen from above is just one flat colour
    ctx.fillStyle = WALL; ctx.fillRect(ox, oy, T * VIEW, T * VIEW);
    // the wall gets darker the further it is from the floor
    const fade = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const g = ctx.createLinearGradient(sx(x0), sy(y0), sx(x1), sy(y1));
      g.addColorStop(0, 'rgba(70,45,20,0)'); g.addColorStop(.35, 'rgba(70,45,20,.28)'); g.addColorStop(1, 'rgba(38,22,8,.78)');
      ctx.fillStyle = g; R(rx, ry, rw, rh);
    };
    fade(0, 0, 0, -9, -20, -20, 55, 20); fade(0, N, 0, N + 9, -20, N, 55, 20); fade(0, 0, -9, 0, -20, -20, 20, 55); fade(N, 0, N + 9, 0, N, -20, 20, 55);
    ctx.fillStyle = 'rgba(0,0,0,.06)';                                           // faint wall panels
    for (let i = -20; i < 36; i += 2) { R(i, -20, .04, 20); R(i, N, .04, 20); R(-20, i, 20, .04); R(N, i, 20, .04); }
    wallDecor(env);
    // the floor: the wood tile, one per step
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(N - 1, Math.ceil(left + VIEW));
    const y0 = Math.max(0, Math.floor(top)), y1 = Math.min(N - 1, Math.ceil(top + VIEW));
    const wood = LP.floorsImg('floors-wood.png'); ctx.imageSmoothingQuality = 'high';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (wood.naturalWidth) ctx.drawImage(wood, sx(x), sy(y), Math.ceil(T), Math.ceil(T));
      else { ctx.fillStyle = '#4a2a17'; R(x, y, 1, 1); }
    }
    // dark wood trim along the foot of the wall (broken by the elevator door) and a soft shadow on the floor
    ctx.fillStyle = '#2b180d';
    R(-.25, -.25, 7.15, .25); R(8.1, -.25, N - 7.85, .25); R(-.25, N, N + .5, .25); R(-.25, 0, .25, N); R(N, 0, .25, N);
    ctx.fillStyle = '#6b4128'; R(-.25, N, N + .5, .04); R(-.25, 0, .04, N); R(N + .21, 0, .04, N);
    const sh = (x0, y0, x1, y1, rx, ry, rw, rh) => { const g = ctx.createLinearGradient(sx(x0), sy(y0), sx(x1), sy(y1)); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; R(rx, ry, rw, rh); };
    sh(0, 0, 0, .7, 0, 0, N, .7); sh(0, N, 0, N - .7, 0, N - .7, N, .7); sh(0, 0, .7, 0, 0, 0, .7, N); sh(N, 0, N - .7, 0, N - .7, 0, .7, N);
    // the red carpet with an orange border, from the door to the elevator
    ctx.fillStyle = '#e08a2a'; R(6.98, -.65, 1.04, 15.65);
    ctx.fillStyle = '#9d1c1c'; R(7.06, -.65, .88, 15.65);
    // the elevator, built from tiles seen from above: metal floor with the logo in the middle, grey rim (open at the front)
    const E = { x: 5, y: -5, s: 5 };
    const metal = LP.floorsImg('floors-metal.png');
    for (let i = 0; i < E.s; i++) for (let j = 0; j < E.s; j++) {
      if (metal.naturalWidth) ctx.drawImage(metal, sx(E.x + i), sy(E.y + j), Math.ceil(T), Math.ceil(T)); else { ctx.fillStyle = '#16171a'; R(E.x + i, E.y + j, 1, 1); }
    }
    const logo = LP.floorsImg('floors-logo.png');
    if (logo.naturalWidth) { const lw = 2.7, lh = lw * logo.naturalHeight / logo.naturalWidth; ctx.drawImage(logo, sx(E.x + E.s / 2 - lw / 2), sy(E.y + E.s / 2 - lh / 2), lw * T, lh * T); }
    ctx.fillStyle = 'rgba(0,0,0,.28)'; R(E.x + .65, E.y + .65, E.s - .65, .22); R(E.x + .65, E.y + .65, .2, E.s - .65);   // rim shadow on the metal
    ctx.fillStyle = '#717171'; R(E.x, E.y, E.s, .65); R(E.x, E.y, .65, E.s); R(E.x + E.s - .65, E.y, .65, E.s);
    R(E.x, E.y + E.s - .65, 1.9, .65); R(E.x + E.s - 1.9, E.y + E.s - .65, 1.9, .65);          // the door is the gap in the front rim, facing the lobby
    if (LP.floorsGame) LP.floorsGame.drawDoors(env);
  }

  LP.floorsLobby = {
    spawn: [7, 13], walkable, inElev, draw,
    onStep: (x, y) => { if (LP.floorsGame) LP.floorsGame.onLobbyStep(x, y); },
  };
})();
