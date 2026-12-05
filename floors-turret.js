/* Floors of Fate (WIP): the Turret map. A grassy field with hills. You start inside an elevator; a gatling turret at the far end shoots into it.
   Sequence: shake + banging, doors open, "Think fast, chucklenuts!", about a second later 5s of gunfire (10 damage a bullet, bullets are instant lines
   that spread out), maybe a short pause and one 40 damage shot, then the doors close. Hills block bullets, so they are cover. */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const FW = 21, FH = 17;                               // grass is x 0..20, y 0..16
  const EX = 9, EY = 17, EW = 3, EH = 4;                // the elevator under the grass: x 9..11, y 17..20 (doors on its top side)
  const GX = 10.5, GY = 2.5;                            // the turret
  const HILLS = [[5, 5.5, 1.6], [15.5, 6, 1.8], [7.5, 10.5, 1.3], [13.2, 11.5, 1.5], [2.5, 12.5, 1.5], [18, 13.5, 1.4], [5.5, 15.2, 1.1], [15.4, 16, 1.0], [3, 2.5, 1.2], [18, 2.5, 1.3]];
  const T_SHAKE = 1200, T_OPEN = 2200, OPEN_MS = 600, T_FIRE = 3300, FIRE_MS = 5000, LANE = .6, RATE = 8;                  // every bullet crosses the door line within 0.6 of the middle, so the two columns against the side walls are safe
  const LINE = 'Think fast, chucklenuts!';
  const DMG = 10, DMG_BIG = 40, HIT_R = .25, BANGS = [1300, 1600, 1900], PAUSE = 900;
  const G = () => LP.floorsGame, C = () => LP.floorsCore;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

  let t0 = 0, shots = [], nextShot = 0, special = null, fired = false, decided = false, closeAt = 1e9, bangDone = 0, lastChar = 0, flashT = -1e9, big = null, shakeUntil = 0;

  function reset() { t0 = performance.now(); shots = []; nextShot = 0; special = null; fired = false; decided = false; closeAt = 1e9; bangDone = 0; lastChar = 0; flashT = -1e9; big = null; shakeUntil = 0; }

  /* ---- sounds (respect the Sound / Volume settings). 'mr' is the same blip Mr's voice makes in the incremental mode ---- */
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
        g.gain.setValueAtTime(.0001, t + at); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v * vol), t + at + .008); g.gain.exponentialRampToValueAtTime(.0001, t + at + d);
        o.connect(g); g.connect(ac.destination); o.start(t + at); o.stop(t + at + d + .02);
      };
      const noise = (d, f, v, at, type) => {
        const n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
        const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; fl.type = type || 'bandpass'; fl.frequency.value = f;
        g.gain.setValueAtTime(.0001, t + at); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v * vol), t + at + .01); g.gain.exponentialRampToValueAtTime(.0001, t + at + d);
        s.connect(fl); fl.connect(g); g.connect(ac.destination); s.start(t + at);
      };
      if (name === 'mr') tone(880, 760, .02, 'square', .16, 0);
      else if (name === 'bang') { tone(130, 45, .22, 'sine', .8, 0); noise(.18, 260, .6, 0, 'lowpass'); }
      else if (name === 'gun') { noise(.06, 1500, .32, 0); tone(240, 90, .06, 'square', .12, 0); }
      else if (name === 'charge') tone(300, 1200, PAUSE / 1000, 'sawtooth', .12, 0);
      else if (name === 'boom') { noise(.35, 900, .9, 0); tone(200, 50, .35, 'sawtooth', .5, 0); }
      else if (name === 'door') { noise(.5, 500, .18, 0, 'lowpass'); tone(110, 90, .5, 'triangle', .15, 0); }
    } catch (e) { /* sound is optional */ }
  }

  /* ---- doors ---- */
  const lerp01 = (a, b, t) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const openFrac = (el) => Math.min(lerp01(T_OPEN, T_OPEN + OPEN_MS, el), 1 - lerp01(closeAt, closeAt + OPEN_MS, el));
  
  /* ---- world ---- */
  const inHill = (x, y, pad) => HILLS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + (pad || 0));
  const inElev = (x, y) => x >= EX && x < EX + EW && y >= EY && y < EY + EH;
  function walkable(x, y) {
    if (inElev(x, y)) return true;
    if (x < 0 || x >= FW || y < 0 || y >= FH) return false;
    if (inHill(x + .5, y + .5, -.05)) return false;
    if (Math.hypot(x + .5 - GX, y + .5 - GY) < 1.3) return false;
    if (y >= FH - 1 && x >= EX && x < EX + EW) return false;   // you can't leave the elevator during the round
    return true;
  }
  const ground = (x, y) => inElev(x, y) || (x >= 0 && x < FW && y >= 0 && y < FH);

  /* the bullets stop at hills and at the elevator's walls and doors */
  function wallSegs(el) {
    const half = EW / 2 * (1 - openFrac(el)), m = .65, y = EY + .2;
    return [[EX - m, y, EX + half, y], [EX + EW - half, y, EX + EW + m, y], [EX - m, y, EX - m, EY + EH + m], [EX + EW + m, y, EX + EW + m, EY + EH + m]];
  }
  /** length of a ray from (ox, oy) in direction (dx, dy) until it hits something (max 60 tiles) */
  function rayLen(ox, oy, dx, dy, el) {
    let best = 60;
    HILLS.forEach(([cx, cy, r]) => {
      const fx = ox - cx, fy = oy - cy, b = fx * dx + fy * dy, c = fx * fx + fy * fy - r * r, d = b * b - c;
      if (d >= 0) { const t = -b - Math.sqrt(d); if (t > 0 && t < best) best = t; }
    });
    wallSegs(el).forEach(([x1, y1, x2, y2]) => {
      const sx_ = x2 - x1, sy_ = y2 - y1, den = dx * sy_ - dy * sx_;
      if (Math.abs(den) < 1e-9) return;
      const t = ((x1 - ox) * sy_ - (y1 - oy) * sx_) / den, u = ((x1 - ox) * dy - (y1 - oy) * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
    });
    return best;
  }
  const muzzle = (a) => [GX + Math.cos(a) * 1.15, GY + Math.sin(a) * 1.15];
  function shoot(a, now, dmg, r) {
    const el = now - t0, [mx, my] = muzzle(a), dx = Math.cos(a), dy = Math.sin(a), len = rayLen(mx, my, dx, dy, el);
    shots.push({ a, mx, my, len, t: now, big: dmg > DMG });
    const p = C().p, px = p.fx + .5 - mx, py = p.fy + .5 - my, along = px * dx + py * dy;
    if (along > 0 && along < len && Math.abs(px * dy - py * dx) < r) G().damage(dmg, 'turret');
  }

  function tick(now) {
    const el = now - t0;
    while (bangDone < BANGS.length && el >= BANGS[bangDone]) { sfx('bang'); shakeUntil = now + 220; bangDone++; }
    if (!fired && el >= T_OPEN) { fired = true; lastChar = 0; sfx('door'); }
    if (fired) {   // the voice types out as the doors open
      const n = Math.min(LINE.length, Math.floor((el - T_OPEN) / 50));
      if (n > lastChar) { if (n % 2 === 0) sfx('mr'); lastChar = n; }
    }
    shots = shots.filter((s) => now - s.t < 110);
    if (el >= T_FIRE && el < T_FIRE + FIRE_MS && now >= nextShot) {
      nextShot = now + 1000 / RATE; flashT = now; sfx('gun');
      shoot(Math.atan2(EY - GY, GX + rnd(-LANE, LANE) - GX), now, DMG, HIT_R);
    }
    if (!decided && el >= T_FIRE + FIRE_MS) {      // a small chance of a pause, then one big shot at wherever you were standing when it began
      decided = true;
      if (Math.random() < .3) {
        const p = C().p, [mx, my] = muzzle(Math.PI / 2);
        const tx = inElev(Math.round(p.x), Math.round(p.y)) ? Math.max(GX - LANE, Math.min(GX + LANE, p.fx + .5)) : p.fx + .5;   // inside the elevator it can't reach the wall-huggers either
        special = { aim: Math.atan2(p.fy + .5 - my, tx - mx), at: now + PAUSE, begun: now }; sfx('charge');
        closeAt = el + PAUSE + 700; G().setRemaining((closeAt + OPEN_MS) / 1000 - el / 1000 + 1.8);
      } else { closeAt = el + 600; G().setRemaining((closeAt + OPEN_MS) / 1000 - el / 1000 + 1.5); }
    }
    if (special && now >= special.at) { shoot(special.aim, now, DMG_BIG, .3); sfx('boom'); flashT = now; shakeUntil = now + 300; big = special; special = null; }
  }

  /* the camera shakes a little before the doors open (and when the big shot goes off) */
  function camTarget(now) {
    const el = now - t0, p = C().p;
    const warn = el >= T_SHAKE && el < T_OPEN, k = warn ? .05 : (now < shakeUntil ? .04 : 0);
    return [p.fx + rnd(-k, k), p.fy + rnd(-k, k)];
  }

  /* ---- drawing ---- */
  function draw(env) {
    const { ctx, T, ox, oy, VIEW, R, sx, sy, left, top, now } = env, el = now - t0;
    ctx.fillStyle = '#1c3416'; ctx.fillRect(ox, oy, T * VIEW, T * VIEW);
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(FW - 1, Math.ceil(left + VIEW)), y0 = Math.max(0, Math.floor(top)), y1 = Math.min(FH - 1, Math.ceil(top + VIEW));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      ctx.fillStyle = (x + y) & 1 ? '#74ad45' : '#7bb54a'; ctx.fillRect(sx(x), sy(y), Math.ceil(T), Math.ceil(T));
      const h = hash(x, y);                                        // little tufts of darker grass
      if (h > .55) { ctx.fillStyle = '#5f9638'; R(x + h * .5, y + hash(y, x) * .6 + .1, .12, .2); R(x + h * .5 + .18, y + hash(y, x) * .6 + .17, .1, .16); }
    }
    ctx.fillStyle = 'rgba(0,0,0,.25)'; R(0, FH, FW, .14);          // the front edge of the field
    // the elevator at the bottom (its doors face the gun)
    if (LP.floorsElevBox) LP.floorsElevBox(env, EX, EY, EW, EH, 'N', openFrac(el));
    // hills: flat rounded lumps that block bullets
    HILLS.forEach(([cx, cy, r]) => {
      const X = sx(cx), Y = sy(cy), rr = r * T;
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(X + rr * .12, Y + rr * .16, rr * 1.02, rr * .98, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a9a36'; ctx.beginPath(); ctx.arc(X, Y, rr, 0, 7); ctx.fill();
      ctx.fillStyle = '#69ab40'; ctx.beginPath(); ctx.arc(X - rr * .06, Y - rr * .08, rr * .78, 0, 7); ctx.fill();
      ctx.fillStyle = '#79bd4d'; ctx.beginPath(); ctx.arc(X - rr * .14, Y - rr * .18, rr * .5, 0, 7); ctx.fill();
    });
    // the turret, turned toward the elevator (or toward you while it lines up the big shot)
    const spun = special ? special.aim : Math.PI / 2, gun = LP.floorsImg('floors-turret.png'), gs = T * 2.6;
    const rec = now - flashT < 60 ? .03 : 0;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(sx(GX) + T * .15, sy(GY) + T * .25, T * 1.3, T * 1.15, 0, 0, 7); ctx.fill();
    if (gun.naturalWidth) {
      ctx.save(); ctx.translate(sx(GX) + rnd(-rec, rec) * T, sy(GY) + rnd(-rec, rec) * T); ctx.rotate(spun - Math.PI / 2);
      ctx.drawImage(gun, -gs / 2, -gs * gun.naturalHeight / gun.naturalWidth / 2, gs, gs * gun.naturalHeight / gun.naturalWidth); ctx.restore();
    } else { ctx.fillStyle = '#7a6f6f'; ctx.beginPath(); ctx.arc(sx(GX), sy(GY), T * 1.1, 0, 7); ctx.fill(); }
  }

  function drawFg(env) {
    const { ctx, T, ox, oy, VIEW, sx, sy, now } = env, el = now - t0;
    // bullets: thin yellow lines that fade fast
    shots.forEach((s) => {
      const age = (now - s.t) / (s.big ? 220 : 110); if (age >= 1) return;
      ctx.globalAlpha = 1 - age; ctx.strokeStyle = s.big ? '#fff2b0' : '#ffc83a'; ctx.lineWidth = Math.max(1.5, T * (s.big ? .14 : .045)); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx(s.mx), sy(s.my)); ctx.lineTo(sx(s.mx + Math.cos(s.a) * s.len), sy(s.my + Math.sin(s.a) * s.len)); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    const a = special ? special.aim : Math.PI / 2, [mx, my] = muzzle(a);
    if (now - flashT < 70) { ctx.fillStyle = '#ffb23a'; ctx.beginPath(); ctx.arc(sx(mx), sy(my), T * .3, 0, 7); ctx.fill(); ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(sx(mx), sy(my), T * .15, 0, 7); ctx.fill(); }
    if (special) { const k = (now - special.begun) / PAUSE; ctx.fillStyle = `rgba(255,70,40,${.35 + .5 * k})`; ctx.beginPath(); ctx.arc(sx(mx), sy(my), T * (.15 + .2 * k), 0, 7); ctx.fill(); }   // the muzzle glows while it lines up
    // the voice, as text at the bottom of the screen
    if (el >= T_OPEN && el < T_OPEN + 3600) {
      const n = Math.min(LINE.length, Math.floor((el - T_OPEN) / 50)), fade = Math.min(1, (T_OPEN + 3600 - el) / 400);
      ctx.globalAlpha = fade; ctx.font = `800 ${Math.round(T * .42)}px 'Lato', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const full = ctx.measureText(LINE).width, cx = ox + T * VIEW / 2, cy = oy + T * VIEW - T * 2.3;
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(cx - full / 2 - T * .25, cy - T * .3, full + T * .5, T * .6);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(LINE.slice(0, n), cx - full / 2, cy); ctx.globalAlpha = 1;
    }
  }

  LP.floorsTurret = { name: 'Turret', duration: 12, cause: 'turret', spawn: [10, 19], entry: 'elevator', walkable, ground, camTarget, draw, drawFg, tick, reset };
})();
