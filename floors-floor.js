/* Floors of Fate (WIP): Floor 1. A grey 9x13 baseplate in a black void with stars. Mr stands at the far end. */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const PW = 9, PL = 13;                       // plate: 9 wide, 13 long; the elevator you arrive in sticks out of the south end (x 3 to 5, y 13 to 16)
  let t0 = 0;
  const MR = { x: 4, y: 0 };
  const COINS = 5, COIN_VALUE = 2, MR_COINS = 5;
  const POKE_DAMAGE = 5, FLASH_DAMAGE = 15, POKE_REACH = 2.7;
  let coins = [], parts = [], talked = false, angry = false, said = [], shake = -1e9;
  const stars = [];
  for (let i = 0; i < 320; i++) { const n = (a) => { const v = Math.sin(i * a) * 43758.5453; return v - Math.floor(v); }; stars.push([n(12.9) * 40 - 15, n(78.2) * 45 - 16, .025 + n(3.7) * .05, n(9.1) * 6.28, .3 + n(5.3) * .7]); }
  const onPlate = (x, y) => x >= 0 && x < PW && y >= 0 && y < PL;
  const inElev = (x, y) => x >= 3 && x <= 5 && y >= PL && y <= PL + 3;
  const UI = () => LP.floorsUI, G = () => LP.floorsGame, C = () => LP.floorsCore;

  function reset() {
    talked = false; angry = false; said = []; shake = -1e9; parts = []; coins = []; t0 = performance.now();
    spawnCoins(COINS, [4, PL - 1]);
  }
  /* drops n coins on random free plate tiles (not Mr, not another coin, not the tile you stand on) */
  function spawnCoins(n, avoid) {
    const tiles = [];
    for (let y = 0; y < PL; y++) for (let x = 0; x < PW; x++) {
      if ((x === MR.x && y === MR.y) || (avoid && x === avoid[0] && y === avoid[1]) || coins.some((c) => c.x === x && c.y === y)) continue;
      tiles.push([x, y]);
    }
    for (let i = tiles.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
    tiles.slice(0, n).forEach(([x, y]) => coins.push({ x, y, ph: Math.random() * 24 }));
  }
  /* 5 half see-through circles fly out of a picked up coin */
  function burst(x, y) {
    const now = performance.now();
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, v = .9 + Math.random() * 1.1; parts.push({ x: x + .5, y: y + .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: .05 + Math.random() * .04, t0: now }); }
  }

  /* one step into the void is allowed so you can fall off the edge */
  const walkable = (x, y) => {
    if (inElev(x, y)) return true;
    if (y === PL - 1 && x >= 3 && x <= 5 && performance.now() - t0 < 1300) return false;   // the doors are still opening
    return x >= -1 && x <= PW && y >= -1 && y <= PL && !(x === MR.x && y === MR.y) && !(y === PL && x >= 2 && x <= 6);
  };

  function onStep(x, y) {
    if (!onPlate(x, y)) return;   // stepping off is allowed: the core drops you unless you jump back first
    const i = coins.findIndex((c) => c.x === x && c.y === y);
    if (i >= 0) { coins.splice(i, 1); burst(x, y); UI().addCoins(COIN_VALUE); }
  }

  const near = () => Math.hypot(C().p.x - MR.x, C().p.y - MR.y) <= 1.5;
  function bump(x, y) { if (x === MR.x && y === MR.y) talk(); }
  function onTap(bx, by) {
    if (bx !== MR.x || by !== MR.y) return;
    const u = UI(), c = C().p;
    if (u.equipped() === 'pointer') {
      if (Math.hypot(c.x - MR.x, c.y - MR.y) > POKE_REACH) { said.push({ s: 'Too far!', t: performance.now() }); return; }
      shake = performance.now(); said.push({ s: 'Ow!', t: shake });
      G().damage(POKE_DAMAGE, 'poke');
    } else if (near()) talk();
    else said.push({ s: 'Come closer', t: performance.now() });
  }

  function talk() {
    const u = UI();
    if (talked) { u.say('Mr', angry ? 'Leave me alone.' : 'We already talked. Enjoy the view!'); return; }
    u.talk('Mr', 'Oh. A visitor. You are a long way up. What brings you here?', [
      { t: 'Just enjoying the view.', fn: () => { talked = true; spawnCoins(MR_COINS, [C().p.x, C().p.y]); u.say('Mr', 'Ha! Nobody ever says that. Look around, I dropped some coins on the plate.'); } },
      { t: 'Mind your own business.', fn: () => { talked = true; angry = true; shake = performance.now(); u.say('Mr', 'EXCUSE ME?!'); u.flash(); G().damage(FLASH_DAMAGE, 'angry'); } },
    ]);
  }

  function draw(env) {
    const { ctx, T, ox, oy, VIEW, now, R, sx, sy, left, top } = env;
    ctx.fillStyle = '#04050b'; ctx.fillRect(ox, oy, T * VIEW, T * VIEW);
    // stars
    for (const [x, y, r, ph, b] of stars) {
      const a = b * (.65 + .35 * Math.sin(now / 700 + ph));
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.fillRect(Math.round(sx(x)), Math.round(sy(y)), Math.max(1, Math.round(r * T)), Math.max(1, Math.round(r * T)));
    }
    // the plate
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(PW - 1, Math.ceil(left + VIEW));
    const y0 = Math.max(0, Math.floor(top)), y1 = Math.min(PL - 1, Math.ceil(top + VIEW));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { ctx.fillStyle = (x + y) % 2 ? '#8b8e93' : '#7e8187'; R(x, y, 1, 1); }
    ctx.strokeStyle = '#4c4f54'; ctx.lineWidth = Math.max(2, T * .06); ctx.strokeRect(sx(0), sy(0), PW * T, PL * T);
    ctx.fillStyle = 'rgba(0,0,0,.4)'; R(0, PL, 3, .14); R(6, PL, 3, .14);
    // flat shade along the inside of the plate edge
    ctx.fillStyle = 'rgba(0,0,0,.14)'; R(0, 0, PW, .12); R(0, 0, .12, PL); R(PW - .12, 0, .12, PL);
    // the elevator you came in: its doors slide open when the floor starts
    if (LP.floorsElevBox) LP.floorsElevBox(env, 3, PL, 3, 4, 'N', Math.max(0, Math.min(1, (now - t0 - 450) / 800)));
    // coins
    const coin = env.img('floors-coin-spin.png');
    for (const c of coins) {
      const bob = Math.sin(now / 260 + c.x * 1.7 + c.y) * T * .04, cx = sx(c.x + .5), cy = sy(c.y + .5) + bob;
      ctx.fillStyle = 'rgba(0,0,0,.26)'; ctx.beginPath(); ctx.ellipse(cx, sy(c.y + .5) + T * .24, T * .16 * (1 - bob / T * 2), T * .055, 0, 0, 7); ctx.fill();   // ground shadow
      if (coin.naturalWidth) { const f = Math.floor(now / 65 + (c.ph || 0)) % 24, s = T * .5; ctx.drawImage(coin, (f % 6) * 128, Math.floor(f / 6) * 128, 128, 128, cx - s / 2, cy - s / 2, s, s); }
    }
    // pickup particles
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i], a = (now - q.t0) / 550; if (a >= 1) { parts.splice(i, 1); continue; }
      const e = 1 - (1 - a) * (1 - a);
      ctx.globalAlpha = .5 * (1 - a); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx(q.x + q.vx * e * .55), sy(q.y + q.vy * e * .55), q.r * T * (1 - a * .4) + 2, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    }
    // Mr
    const mr = env.img('mr.png'), sh = now - shake < 400 ? Math.sin(now / 25) * T * .05 : 0;
    const mx = sx(MR.x + .5) + sh, my = sy(MR.y + .5);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(mx, my + T * .42, T * .4, T * .12, 0, 0, 7); ctx.fill();   // Mr's ground shadow
    ctx.fillStyle = angry ? 'rgba(220,40,40,.55)' : 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(mx, my, T * .52, 0, 7); ctx.fill();
    if (mr.naturalWidth) { const s = T * .95; ctx.drawImage(mr, mx - s / 2, my - s / 2, s, s * mr.naturalHeight / mr.naturalWidth); }
    // little words that float up from Mr
    for (let i = said.length - 1; i >= 0; i--) {
      const a = now - said[i].t; if (a > 1100) { said.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - a / 1100; ctx.font = `800 ${Math.round(T * .3)}px 'Lato', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff'; ctx.strokeText(said[i].s, mx, my - T * (.7 + a / 1100 * .5)); ctx.fillText(said[i].s, mx, my - T * (.7 + a / 1100 * .5)); ctx.globalAlpha = 1;
    }
  }

  LP.floorsFloor = { name: 'Floor 1', duration: 50, cause: 'fall', spawn: [4, PL + 2], walkable, ground: (x, y) => onPlate(x, y) || inElev(x, y), onStep, bump, onTap, draw, reset };
})();
