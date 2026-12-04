/* Floors of Fate (WIP): the Wheel of Fate floor. A wood room of 6x6 big tiles (each is 2x2 steps), a stage with the Host and a spinning wheel.
   The wheel picks Death (fire), Coins, Fun (Red Teddies), Reroll or Special (the floor falls away). */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const SZ = 12, BIG = 6, STAGE = 4;             // room is 12x12 steps (6x6 big tiles); the stage sits above it, 4 steps tall
  const WX = 7.9, WY = -2.05, WR = 1.7;         // wheel centre (steps) and radius
  const SPIN_MS = 5200, SHOW_MS = 1900, SLICE = Math.PI / 6;
  const SL = ['R', 'C', 'C', 'D', 'F', 'S', 'D', 'R', 'D', 'C', 'F', 'D'];   // 12 slices: Death 4, Coins 3, Fun 2, Reroll 2, Special 1
  const OUT = {
    D: { name: 'Death', col: '#f00810', hint: 'Fire is coming! Watch the holes.' },
    C: { name: 'Coins', col: '#d8cc00', hint: 'Coin shower! Grab as many as you can.' },
    F: { name: 'Fun', col: '#1a86e0', hint: 'Red Teddies! Dodge the bouncing.' },
    R: { name: 'Reroll', col: '#d010d0', hint: 'Spinning again...' },
    S: { name: 'Special', col: '#30d810', hint: 'The floor is unstable!' },
  };
  const UI = () => LP.floorsUI, G = () => LP.floorsGame, C = () => LP.floorsCore;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickOf = (a) => a[Math.floor(Math.random() * a.length)];
  const bi = (x, y) => (y >> 1) * BIG + (x >> 1);

  let phase = 'wait', pt = 0, spinT0 = 0, R0 = 0, R1 = 0, rot = 0, lastSlice = -1, pick = 0, outKey = null, showT = 0, kind = '';
  let coins = [], parts = [], teddies = [], waves = [], drops = [], banner = null, burnUntil = 0, lastHit = 0, lastBoing = 0, lastFire = -1;

  /* ---- tiny synthesised sounds (respect the Sound / Volume settings) ---- */
  let ac = null;
  function sfx(name) {
    try {
      const pr = LP.prefs; if (pr && pr.get && pr.get('sound') === false) return;
      const vol = Math.max(0, Math.min(1, pr && pr.get ? pr.get('volume') : .6)) * .5;
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!ac) ac = new AC(); if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime;
      const tone = (f0, f1, d, type, v, at) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + at + d);
        g.gain.setValueAtTime(.0001, t + at); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v * vol), t + at + .01); g.gain.exponentialRampToValueAtTime(.0001, t + at + d);
        o.connect(g); g.connect(ac.destination); o.start(t + at); o.stop(t + at + d + .02);
      };
      const noise = (d, f, v, at, type) => {
        const n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
        const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; fl.type = type || 'bandpass'; fl.frequency.value = f;
        g.gain.setValueAtTime(.0001, t + at); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v * vol), t + at + .03); g.gain.exponentialRampToValueAtTime(.0001, t + at + d);
        s.connect(fl); fl.connect(g); g.connect(ac.destination); s.start(t + at);
      };
      if (name === 'tick') tone(1500, 1100, .03, 'square', .12, 0);
      else if (name === 'boing') { tone(180, 520, .09, 'sine', .35, 0); tone(520, 170, .2, 'sine', .3, .08); }
      else if (name === 'cheer') { noise(1.4, 2200, .25, 0); noise(1.2, 1300, .2, .15); for (let i = 0; i < 9; i++) tone(rnd(800, 1500), rnd(1500, 2400), .16, 'triangle', .12, rnd(0, 1.2)); }
      else if (name === 'whoosh') noise(.5, 500, .35, 0, 'lowpass');
      else if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .12, 'triangle', .25, i * .1));
      else if (name === 'doom') { tone(220, 110, .5, 'sawtooth', .25, 0); tone(165, 70, .6, 'sawtooth', .2, .2); }
      else if (name === 'special') [440, 554, 659].forEach((f, i) => tone(f, f * 1.5, .15, 'sine', .22, i * .09));
      else if (name === 'crumble') noise(.6, 220, .4, 0, 'lowpass');
    } catch (e) { /* sound is optional */ }
  }

  function reset() {
    const now = performance.now();
    phase = 'wait'; pt = now + 700; rot = 0; R0 = R1 = 0; lastSlice = -1; outKey = null; kind = '';
    coins = []; parts = []; teddies = []; waves = []; drops = []; banner = null; burnUntil = 0; lastHit = 0; lastFire = -1;
  }

  /* ---- the room ---- */
  const inRoom = (x, y) => x >= 0 && x < SZ && y >= 0 && y < SZ;
  const walkable = (x, y) => inRoom(x, y);                       // holes are walkable too: you just fall through them
  const dropped = (x, y, now) => { const d = drops.find((q) => q.i === bi(x, y)); return !!d && now >= d.at; };
  const ground = (x, y) => inRoom(x, y) && !dropped(x, y, performance.now());

  function onStep(x, y) {
    const i = coins.findIndex((c) => c.x === x && c.y === y);
    if (i >= 0) { coins.splice(i, 1); burst(x, y); UI().addCoins(2); }
  }
  function burst(x, y) {
    const now = performance.now();
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, v = .9 + Math.random() * 1.1; parts.push({ x: x + .5, y: y + .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: .05 + Math.random() * .04, t0: now }); }
  }

  /* ---- the wheel ---- */
  function startSpin(now) {
    phase = 'spin'; spinT0 = now; lastSlice = -1;
    pick = Math.floor(Math.random() * 12);                       // every slice is equally likely, so the odds are the slice counts
    if (LP.floorsWheel && LP.floorsWheel.force) pick = SL.indexOf(LP.floorsWheel.force);   // (set by the mod menu or tests to pick the result)
    const cur = ((R0 % 360) + 360) % 360;
    R1 = R0 + 360 * 4 + ((360 - (30 * pick + 15) - cur) % 360 + 360) % 360 + rnd(-10, 10);
  }
  const ease = (k) => 1 - Math.pow(1 - k, 4);

  function runOutcome(now) {
    const o = SL[pick]; outKey = o;
    banner = { text: OUT[o].name + '!', sub: OUT[o].hint, col: OUT[o].col, t: now, ms: 2600 };
    if (o === 'R') { phase = 'wait'; pt = now + 900; G().setRemaining(60); return; }
    phase = 'run'; kind = o;
    if (o === 'C') {
      sfx('cheer');
      const used = new Set();
      for (let c = 0; c < 6; c++) {
        const cx = Math.floor(rnd(1, SZ - 1)), cy = Math.floor(rnd(1, SZ - 1));
        for (let k = 0; k < 4; k++) { const x = Math.max(0, Math.min(SZ - 1, cx + Math.floor(rnd(-1, 2)))), y = Math.max(0, Math.min(SZ - 1, cy + Math.floor(rnd(-1, 2)))), key = x * 99 + y; if (!used.has(key)) { used.add(key); coins.push({ x, y, ph: Math.random() * 24 }); } }
      }
      G().setRemaining(24);
    } else if (o === 'F') {
      const p = C().p;
      for (let i = 0; i < 6; i++) {
        let x, y; do { x = rnd(.6, SZ - .6); y = rnd(.6, SZ - .6); } while (Math.hypot(x - p.x - .5, y - p.y - .5) < 3);
        const a = rnd(.35, 1.2) + Math.floor(Math.random() * 4) * Math.PI / 2;
        teddies.push({ x, y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3 });
      }
      G().setRemaining(24);
    } else if (o === 'S') {
      sfx('special');
      const idx = []; for (let i = 0; i < BIG * BIG; i++) idx.push(i);
      for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      const n = 16; drops = idx.slice(0, n).map((i, k) => ({ i, shake: now + 1300 + k * 1300, at: now + 1300 + k * 1300 + 1500 }));
      G().setRemaining((1300 + (n - 1) * 1300 + 1500) / 1000 + 4);
    } else if (o === 'D') {
      sfx('doom');
      const n = 8 + Math.floor(Math.random() * 3);              // 8 to 10 waves, each faster than the last
      let t = now + 1500, total = 0;
      for (let k = 0; k < n; k++) {
        const T = 3 * Math.pow(.86, k), m = Math.min(16, 10 + Math.floor(k * 1.2)), idx = [];
        for (let i = 0; i < BIG * BIG; i++) idx.push(i);
        for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
        waves.push({ w0: t, T: T * 1000, set: new Set(idx.slice(0, m)) });
        t += T * 2000 + 600;
      }
      total = t - now;
      G().setRemaining(total / 1000 + .5);
    }
  }

  /* while the wheel spins the camera looks at the stage, then goes back to you */
  const camTarget = (now) => (phase === 'spin' || phase === 'show' || (phase === 'wait' && !outKey && now > pt - 700) ? [6, -0.4] : null);

  function tick(now, dt) {
    if (phase === 'wait' && now >= pt) startSpin(now);
    if (phase === 'spin') {
      const k = Math.min(1, (now - spinT0) / SPIN_MS); rot = R0 + (R1 - R0) * ease(k);
      const sl = Math.floor(rot / 30); if (sl !== lastSlice) { lastSlice = sl; sfx('tick'); }
      if (k >= 1) { phase = 'show'; showT = now; R0 = R1; sfx(SL[pick] === 'D' ? 'doom' : 'win'); banner = { text: OUT[SL[pick]].name + '!', sub: '', col: OUT[SL[pick]].col, t: now, ms: SHOW_MS + 600 }; }
    }
    if (phase === 'show' && now - showT >= SHOW_MS) runOutcome(now);
    if (phase !== 'run') return;
    const p = C().p, air = C().airborne();
    if (kind === 'F') {
      const cx = p.fx + .5, cy = p.fy + .5;
      for (const b of teddies) {
        b.x += b.vx * dt; b.y += b.vy * dt; let hit = false;
        if (b.x < .4) { b.x = .4; b.vx = Math.abs(b.vx); hit = true; } else if (b.x > SZ - .4) { b.x = SZ - .4; b.vx = -Math.abs(b.vx); hit = true; }
        if (b.y < .4) { b.y = .4; b.vy = Math.abs(b.vy); hit = true; } else if (b.y > SZ - .4) { b.y = SZ - .4; b.vy = -Math.abs(b.vy); hit = true; }
        if (!air && Math.hypot(b.x - cx, b.y - cy) < .62) {
          const d = Math.hypot(b.x - cx, b.y - cy) || 1; b.vx = (b.x - cx) / d * 3; b.vy = (b.y - cy) / d * 3; hit = true;
          if (now - lastHit > 600) { lastHit = now; G().damage(5, 'teddy'); }
        }
        if (hit && now - lastBoing > 70) { lastBoing = now; sfx('boing'); }
      }
    } else if (kind === 'D') {
      const id = bi(p.x, p.y);
      for (let k = 0; k < waves.length; k++) {
        const w = waves[k], fs = w.w0 + w.T;
        if (now >= fs && now < fs + w.T) {
          if (lastFire !== k) { lastFire = k; sfx('whoosh'); }
          if (!air && w.set.has(id) && inRoom(p.x, p.y) && now - lastHit > 1000) { lastHit = now; burnUntil = now + 1000; G().damage(50, 'fire'); }
        }
      }
    }
  }

  /* ---- drawing (flat colours, dark outlines, no glows) ---- */
  const INK = '#1a1008';
  function draw(env) {
    const { ctx, T, sx, sy, R, now } = env;
    const rect = (x, y, w, h, c) => { ctx.fillStyle = c; R(x, y, w, h); };
    const wood = env.img('floors-wood.png');
    ctx.imageSmoothingQuality = 'high';
    const tile = (x, y, dark) => { if (wood.naturalWidth) { ctx.drawImage(wood, sx(x), sy(y), Math.ceil(T), Math.ceil(T)); if (dark) rect(x, y, 1, 1, `rgba(0,0,0,${dark})`); } else rect(x, y, 1, 1, '#4a2a17'); };
    rect(-14, -STAGE - 8, SZ + 28, SZ + STAGE + 30, '#0a0605');
    rect(-1, -STAGE - 1, SZ + 2, SZ + STAGE + 2, '#2d1c14');                      // walls
    rect(-1, -STAGE - 1, SZ + 2, .55, '#1d110c');
    // stage: the same wood, a bit darker, with a front edge
    for (let y = -STAGE; y < 0; y++) for (let x = 0; x < SZ; x++) tile(x, y, .38);
    rect(0, -.2, SZ, .2, '#241409'); rect(0, -.26, SZ, .06, '#7a5436');
    for (let x = .2; x < SZ; x += 1.9) rect(x, -.55, .12, .4, '#3a2416');
    // the room: 6x6 big tiles, each one made of 4 wood tiles with a hole in the middle
    const shaking = (i) => drops.find((q) => q.i === i && now >= q.shake && now < q.at);
    for (let by = 0; by < BIG; by++) for (let bx = 0; bx < BIG; bx++) {
      const i = by * BIG + bx, x = bx * 2, y = by * 2, d = drops.find((q) => q.i === i);
      if (d && now >= d.at) { rect(x, y, 2, 2, '#050404'); rect(x, y, 2, .1, '#1b1210'); rect(x, y, .1, 2, '#1b1210'); continue; }
      const sh = shaking(i) ? Math.sin(now / 28) * .045 : 0;
      ctx.save(); ctx.translate(sh * T, 0);
      for (let k = 0; k < 4; k++) tile(x + (k % 2), y + (k >> 1), 0);
      ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = Math.max(1, T * .02); ctx.strokeRect(sx(x), sy(y), T * 2, T * 2);                 // the big tile edge
      ctx.beginPath(); ctx.moveTo(sx(x + 1), sy(y)); ctx.lineTo(sx(x + 1), sy(y + 2)); ctx.moveTo(sx(x), sy(y + 1)); ctx.lineTo(sx(x + 2), sy(y + 1)); ctx.stroke();   // and the 4 small tiles inside
      if (shaking(i)) rect(x, y, 2, 2, 'rgba(255,230,160,.18)');
      ctx.fillStyle = '#3a2210'; ctx.beginPath(); ctx.arc(sx(x + 1), sy(y + 1), T * .27, 0, 7); ctx.fill();     // the hole
      ctx.fillStyle = '#0d0705'; ctx.beginPath(); ctx.arc(sx(x + 1), sy(y + 1), T * .21, 0, 7); ctx.fill();
      ctx.restore();
    }
    // fire waves: warning (flat red tile, red hole) then fire
    for (const w of waves) {
      const ph = now - w.w0; if (ph < 0 || ph > w.T * 2) continue;
      for (const i of w.set) {
        const x = (i % BIG) * 2, y = Math.floor(i / BIG) * 2;
        if (ph < w.T) {
          const on = Math.floor(ph / Math.max(120, 360 - 260 * (ph / w.T))) % 2;
          rect(x, y, 2, 2, on ? 'rgba(220,30,30,.42)' : 'rgba(220,30,30,.2)');
          ctx.fillStyle = on ? '#ff2a22' : '#a01515'; ctx.beginPath(); ctx.arc(sx(x + 1), sy(y + 1), T * .21, 0, 7); ctx.fill();
        } else { rect(x, y, 2, 2, 'rgba(235,100,20,.3)'); ctx.fillStyle = '#ffb02e'; ctx.beginPath(); ctx.arc(sx(x + 1), sy(y + 1), T * .21, 0, 7); ctx.fill(); }
      }
    }
    // flat shadows: the stage casts one onto the room, and the walls shade the floor edges
    rect(0, 0, SZ, .4, 'rgba(0,0,0,.24)'); rect(0, .4, SZ, .35, 'rgba(0,0,0,.11)');
    rect(0, 0, .22, SZ, 'rgba(0,0,0,.2)'); rect(SZ - .22, 0, .22, SZ, 'rgba(0,0,0,.2)'); rect(0, SZ - .22, SZ, .22, 'rgba(0,0,0,.2)');
    // the bottom wall and the red elevator door (flat, blinking)
    rect(-1, SZ, SZ + 2, 1.1, '#2d1c14'); rect(-1, SZ, SZ + 2, .08, '#1d110c');
    const blink = Math.floor(now / 420) % 2;
    rect(4.8, SZ - .1, 2.4, 1.05, '#34373d'); rect(5, SZ, 2, .95, blink ? '#d42a2a' : '#8e1a1a'); rect(5.97, SZ, .06, .95, '#1a0d0d'); rect(5, SZ, 2, .1, '#ff6a6a');
    ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = Math.max(2, T * .06); ctx.lineCap = 'square'; ctx.beginPath();
    ctx.moveTo(sx(5.6), sy(SZ + .3)); ctx.lineTo(sx(6.4), sy(SZ + .75)); ctx.moveTo(sx(6.4), sy(SZ + .3)); ctx.lineTo(sx(5.6), sy(SZ + .75)); ctx.stroke();
    // the wheel: your drawing, turned by the spin, with your pointer on top
    const cx = sx(WX), cy = sy(WY), r = WR * T, lw = Math.max(3, T * .05);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(cx, cy + r * 1.27, r * .5, r * .12, 0, 0, 7); ctx.fill();        // under the stand
    ctx.beginPath(); ctx.arc(cx + T * .14, cy + T * .2, r * 1.02, 0, 7); ctx.fill();                                                 // the wheel's drop shadow
    ctx.fillRect(cx - r * .09 + T * .14, cy + T * .2, r * .18, r * 1.25);
    ctx.fillStyle = '#3a2416'; ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.fillRect(cx - r * .09, cy, r * .18, r * 1.25); ctx.strokeRect(cx - r * .09, cy, r * .18, r * 1.25);
    const rr = rot * Math.PI / 180, wimg = env.img('floors-wheel.png'), pimg = env.img('floors-wheel-pointer.png');
    if (wimg.naturalWidth) { const ws = 2 * r * 1.06; ctx.save(); ctx.translate(cx, cy); ctx.rotate(rr); ctx.drawImage(wimg, -ws / 2, -ws / 2, ws, ws); ctx.restore(); }
    else { ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); }
    if (phase === 'show' || phase === 'run') {
      const a0 = -Math.PI / 2 + pick * SLICE + rr; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 1.8; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r * .94, a0, a0 + SLICE); ctx.closePath(); ctx.stroke();
    }
    if (pimg.naturalWidth) { const len = T * 1.0, hh = len * pimg.naturalHeight / pimg.naturalWidth; ctx.save(); ctx.translate(cx, cy - r * .9 - len / 2); ctx.rotate(Math.PI / 2); ctx.drawImage(pimg, -len / 2, -hh / 2, len, hh); ctx.restore(); }
    // the Host
    const host = env.img('floors-host.png');
    ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(sx(3.7), sy(-.5) - T * .02, T * .55, T * .14, 0, 0, 7); ctx.fill();   // the Host's shadow
    if (host.naturalWidth) { const h = T * 2.3, w = h * host.naturalWidth / host.naturalHeight, bob = Math.round(Math.sin(now / 420) * T * .03); ctx.drawImage(host, sx(3.7) - w / 2, sy(-.5) - h + bob, w, h); }
    // coins (no glow), Red Teddies, pickup particles
    const coin = env.img('floors-coin-spin.png');
    for (const c of coins) {
      const bob = Math.sin(now / 260 + c.x * 1.7 + c.y) * T * .04, px = sx(c.x + .5), py = sy(c.y + .5) + bob;
      ctx.fillStyle = 'rgba(0,0,0,.26)'; ctx.beginPath(); ctx.ellipse(px, sy(c.y + .5) + T * .24, T * .16, T * .055, 0, 0, 7); ctx.fill();
      if (coin.naturalWidth) { const f = Math.floor(now / 65 + c.ph) % 24, s = T * .5; ctx.drawImage(coin, (f % 6) * 128, Math.floor(f / 6) * 128, 128, 128, px - s / 2, py - s / 2, s, s); }
    }
    const ball = env.img('floors-teddy.png');
    for (const b of teddies) {
      const s = T * .72, x = sx(b.x), y = sy(b.y);
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y + s * .42, s * .36, s * .1, 0, 0, 7); ctx.fill();
      const pul = .75 + .25 * Math.sin(now / 160), gl = ctx.createRadialGradient(x, y, s * .2, x, y, s * 1.1);      // red glow
      gl.addColorStop(0, `rgba(255,40,40,${.75 * pul})`); gl.addColorStop(1, 'rgba(255,40,40,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, s * 1.1, 0, 7); ctx.fill();
      if (ball.naturalWidth) { ctx.drawImage(ball, x - s / 2, y - s / 2, s, s); }
      else { ctx.fillStyle = '#d42a2a'; ctx.beginPath(); ctx.arc(x, y, s / 2, 0, 7); ctx.fill(); }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i], a = (now - q.t0) / 550; if (a >= 1) { parts.splice(i, 1); continue; }
      const e = 1 - (1 - a) * (1 - a);
      ctx.globalAlpha = .5 * (1 - a); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx(q.x + q.vx * e * .55), sy(q.y + q.vy * e * .55), q.r * T * (1 - a * .4) + 2, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    }
  }

  /** flames over the player, burning, and a small plain notice after the wheel stops */
  function drawFg(env) {
    const { ctx, T, sx, sy, now, ox, oy, VIEW } = env;
    // fire: a bunch of circles that spawn at the hole and rise, going yellow > orange > red
    const circ = (x, y, rad, k) => { ctx.fillStyle = k < .34 ? '#ffd23c' : k < .68 ? '#ef8420' : '#c9301a'; ctx.beginPath(); ctx.arc(x, y, Math.max(1, rad), 0, 7); ctx.fill(); };
    const hash = (n) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
    for (const w of waves) {
      const ph = now - w.w0, fs = w.T; if (ph < fs || ph > fs * 2) continue;
      const f = (ph - fs) / fs, e = Math.min(1, f / .12, (1 - f) / .12);
      for (const i of w.set) {
        const hx = sx((i % BIG) * 2 + 1), hy = sy(Math.floor(i / BIG) * 2 + 1);
        for (let n = 0; n < 22; n++) {
          const life = 650 + hash(n) * 350, k = ((now + hash(n + 5) * life) % life) / life, sp = (hash(n + i) - .5) * 2;
          circ(hx + sp * T * (.3 + .35 * k), hy - k * T * (1 + hash(n + 9) * .8), T * (.17 - .11 * k) * (.6 + .4 * e), k);
        }
      }
    }
    if (now < burnUntil) { const px = sx(env.p.fx) + T / 2, py = sy(env.p.fy) + T / 2; for (let n = 0; n < 9; n++) { const k = ((now / 420) + n / 9) % 1; circ(px + (hash(n) - .5) * T * .6, py + T * .25 - k * T * .7, T * (.1 - .06 * k), k); } }
    if (banner && now - banner.t < banner.ms) {
      const a = now - banner.t, out = Math.min(1, (banner.ms - a) / 300), fs = Math.max(12, Math.round(T * .28));
      ctx.save(); ctx.globalAlpha = out; ctx.font = `700 ${fs}px 'Lato', system-ui, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      const name = banner.text, sub = banner.sub ? '  ' + banner.sub : '', w1 = ctx.measureText(name).width, w2 = ctx.measureText(sub).width, pad = fs * .7, bw = w1 + w2 + pad * 2, bx = ox + (T * VIEW - bw) / 2, by = oy + T * .9;
      ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(bx, by, bw, fs * 1.8);
      ctx.fillStyle = banner.col; ctx.fillText(name, bx + pad, by + fs * .9); ctx.fillStyle = '#fff'; ctx.fillText(sub, bx + pad + w1, by + fs * .9);
      ctx.restore();
    }
  }

  LP.floorsWheel = { name: 'Wheel of Fate', duration: 60, cause: 'pit', spawn: [5, SZ - 1], walkable, ground, onStep, camTarget, draw, drawFg, tick, reset };
})();
