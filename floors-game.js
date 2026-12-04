/* Floors of Fate (WIP): the run. Elevator doors and buttons, starting a floor, the 50 second timer, HP and the death screen. */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const ROUND = 50;                            // seconds a floor lasts
  const DOOR_MS = 700;
  const run = (LP.floorsRun = { entered: 0, done: 0 });
  let root = null, floor = null, nextFloor = null, roundEnd = 0, roundActive = false, roundStart = 0, armed = true, busyFlag = false, menuOpen = false, dead = false, selOpen = false, statsOpen = false;
  const doors = { from: 1, to: 1, t0: 0 };
  const UI = () => LP.floorsUI, Core = () => LP.floorsCore;
  const $ = (s) => root.querySelector(s);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const TITLES = ['Chickened!', 'U died Lol', 'Oof!', 'Ouch!', 'Ded.', 'Skill issue?', 'That went badly', 'Whoops!'];
  const WHY = {
    angry: ['Mr was angry', 'Mr did not like that'],
    poke: ['Poked Mr 3 bik too hard', 'Mr has feelings, you know'],
    fire: ['Got a little too warm', 'Hot stuff. Very hot stuff', 'The floor was lava (and fire)'],
    teddy: ['Hugged to death by Red Teddies', 'A Red Teddy bounced you out'],
    pit: ['Fell through the floor', 'The floor was unstable. You were not'],
    fall: ['Fell off the map', 'USER was falling, falling, falling... ok you get it.'],
  };
  const EXIT = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#fff" d="M8 5h20v5H13v28h15v5H8z"/><circle fill="#fff" cx="33" cy="12" r="3.6"/><path fill="#fff" d="M25 25l5-7c1-1.4 3-1.6 4.300-.4l3.700 3.400 4 1.200-1 3.600-5.500-1.400-1.800-1.700-1.600 3.400 4.200 4.200V40h-3.800v-6l-4.200-3.500-3.200 6.500-3.500-1.700z"/></svg>';

  function mount(pg) {
    if (root) return;
    root = pg;
    pg.insertAdjacentHTML('beforeend', `
      <div class="fg-ov hidden" id="fg-elev" role="dialog" aria-label="Elevator buttons">
        <div class="fg-top"><div class="fg-coins"><i class="fc"></i><b id="fg-c">0</b></div><button type="button" class="fg-close" id="fg-x"><span>^</span>Close<span>^</span></button></div>
        <h1 class="fg-title">elevator buttons</h1>
        <div class="fg-grid">
          <div class="fg-cell"><button type="button" class="fg-b fg-floor" id="fg-bfloor" aria-label="Floor Selector"><i></i></button><span>Floor Selector</span></div>
          <div class="fg-cell"><button type="button" class="fg-b fg-event" id="fg-bevent" aria-label="Event Selector, locked"><img src="floors-lock.png" alt=""></button><span>Event Selector</span></div>
          <div class="fg-cell"><button type="button" class="fg-b fg-face" id="fg-bface" aria-label="Smiley button"><i></i></button></div>
          <div class="fg-cell"><button type="button" class="fg-b fg-lobby" id="fg-blobby" aria-label="Return to Lobby">${EXIT}</button><span>Return to Lobby</span></div>
        </div>
        <button type="button" class="fg-go" id="fg-start">Start floor</button>
      </div>
      <div class="fu-ov fg-sel hidden" id="fg-sel" role="dialog" aria-label="Floor Selector"><div class="fu-panel fu-shop">
        <div class="fu-head"><div class="fu-coins"><i class="fc fg-ci"></i><b id="fg-sc">0</b></div><div class="fu-title">Floor Selector</div></div>
        <div class="fu-body"><div class="fu-load"><h2>WIP</h2><p>floor selector</p></div><div class="fu-right"><div class="fu-img fg-next"><span>Random floor is next</span></div></div></div>
        <button type="button" class="fu-close" id="fg-sx"><span>&#9650;</span>Close<span>&#9650;</span></button></div></div>
      <div class="fg-death hidden" id="fg-death" role="dialog" aria-label="You died">
        <div class="dt-title" id="dt-title">Chickened!</div><p class="dt-why" id="dt-why"></p>
        <div class="dt-panel"><span>You survived...</span><b id="dt-n">0</b><span id="dt-f">Floors</span></div>
        <div class="dt-btns"><button type="button" id="dt-stats">View Stats</button><button type="button" id="dt-res">Res Pawn</button></div>
        <p class="dt-note">Your items and coins have been saved automatically.</p>
      </div>
      <div class="fu-ov fg-sel hidden" id="fg-stats" role="dialog" aria-label="Stats"><div class="fu-panel fu-small"><div class="fu-head"><div class="fu-title l">Stats</div></div><div class="fg-statl" id="fg-sl"></div>
        <button type="button" class="fu-close" id="fg-stx"><span>&#9650;</span>Close<span>&#9650;</span></button></div></div>
      <div class="fg-banner hidden" id="fg-banner">Floor complete!</div>
      <div class="fg-fade" id="fg-fade"></div>`);
    $('#fg-x').addEventListener('click', closeMenu);
    $('#fg-bfloor').addEventListener('click', () => { $('#fg-sc').textContent = UI().coins().toLocaleString('en-US'); selOpen = true; $('#fg-sel').classList.remove('hidden'); });
    $('#fg-sx').addEventListener('click', () => { selOpen = false; $('#fg-sel').classList.add('hidden'); });
    $('#fg-bevent').addEventListener('click', (e) => { const b = e.currentTarget; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); });
    $('#fg-bface').addEventListener('click', roll);
    $('#fg-blobby').addEventListener('click', toLobby);
    $('#fg-start').addEventListener('click', startRound);
    $('#dt-res').addEventListener('click', respawn);
    $('#dt-stats').addEventListener('click', showStats);
    $('#fg-stx').addEventListener('click', () => { statsOpen = false; $('#fg-stats').classList.add('hidden'); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !document.querySelector('#floors.active')) return;
      if (selOpen) { selOpen = false; $('#fg-sel').classList.add('hidden'); } else if (statsOpen) { statsOpen = false; $('#fg-stats').classList.add('hidden'); } else if (menuOpen) closeMenu();
    });
  }

  const busy = () => busyFlag || menuOpen || dead;

  function reset() {
    run.entered = 0; run.done = 0; roundActive = false; armed = true; busyFlag = false; menuOpen = false; dead = false; selOpen = false; statsOpen = false;
    doors.from = doors.to = 1; doors.t0 = 0;
    if (root) { ['#fg-elev', '#fg-sel', '#fg-death', '#fg-stats', '#fg-banner'].forEach((s) => $(s).classList.add('hidden')); $('#fg-fade').classList.remove('on'); }
  }

  /* ---- doors ---- */
  const doorR = (now) => doors.from + (doors.to - doors.from) * Math.min(1, (now - doors.t0) / DOOR_MS);
  function moveDoors(to) { doors.from = doorR(performance.now()); doors.to = to; doors.t0 = performance.now(); }
  function drawDoors(env) {
    const r = doorR(env.now);
    if (r > .999) return;
    const { ctx, R } = env, half = .6 * (1 - r);
    ctx.fillStyle = '#9097a0'; R(6.9, -.65, half, .65); R(8.1 - half, -.65, half, .65);
    ctx.fillStyle = '#5d636b'; R(6.9 + half - .05, -.65, .05, .65); R(8.1 - half, -.65, .05, .65);
  }

  /* walking into the elevator closes the doors and brings up the buttons */
  function onLobbyStep(x, y) {
    const inside = LP.floorsLobby.inElev(x, y);
    if (!inside) { if (y >= 0) armed = true; return; }
    if (!armed || roundActive) return;
    armed = false; busyFlag = true;
    setTimeout(() => { moveDoors(0); setTimeout(() => { busyFlag = false; openMenu(); }, DOOR_MS + 150); }, 250);
  }

  /* ---- elevator buttons ---- */
  function roll() {
    const b = $('#fg-bface'), c = Math.floor(Math.random() * 35);
    b.style.backgroundColor = `hsl(${Math.floor(Math.random() * 360)} ${70 + Math.floor(Math.random() * 25)}% ${48 + Math.floor(Math.random() * 14)}%)`;
    b.firstElementChild.style.backgroundPosition = `${(c % 7) / 6 * 100}% ${Math.floor(c / 7) / 4 * 100}%`;
  }
  function openMenu() {
    menuOpen = true; roll();
    $('#fg-c').textContent = UI().coins().toLocaleString('en-US');
    $('#fg-start').textContent = 'Start floor ' + (run.entered + 1);
    $('#fg-blobby').disabled = roundActive; $('#fg-blobby').classList.toggle('off', roundActive);
    $('#fg-elev').classList.remove('hidden');
  }
  function hideMenu() { menuOpen = false; $('#fg-elev').classList.add('hidden'); }
  function closeMenu() { hideMenu(); moveDoors(1); }
  function toLobby() {
    if (roundActive) return;
    hideMenu(); moveDoors(1);
    const s = LP.floorsLobby.spawn; Core().place(s[0], s[1]); armed = true;
  }

  /* ---- a floor ---- */
  function fade(mid) {
    const f = $('#fg-fade'); busyFlag = true; f.classList.add('on');
    setTimeout(() => { mid(); f.classList.remove('on'); setTimeout(() => { busyFlag = false; }, 450); }, 480);
  }
  function startRound() {
    hideMenu(); UI().closeAll();
    fade(() => {
      const all = [LP.floorsFloor, LP.floorsWheel].filter(Boolean);
      floor = nextFloor || pick(all); nextFloor = null;
      run.entered += 1; roundActive = true; roundStart = performance.now(); roundEnd = roundStart + (floor.duration || ROUND) * 1000;
      floor.reset(); Core().setScene(floor);
      const s = floor.spawn; Core().place(s[0], s[1]);
    });
  }
  function complete() {
    if (!roundActive) return;
    roundActive = false; run.done += 1; UI().stat('floorsTotal', 1); UI().stat('best', run.done, true);
    UI().setTimer(null); UI().closeAll();
    const bn = $('#fg-banner'); bn.classList.remove('hidden'); busyFlag = true;
    setTimeout(() => {
      bn.classList.add('hidden');
      fade(() => {
        Core().setScene(null); Core().place(7, -3); doors.from = doors.to = 0; armed = false;
        openMenu();
      });
    }, 1400);
  }

  function damage(n, cause) {
    if (dead) return;
    if (UI().damage(n) <= 0) die(cause);
  }
  function die(cause) {
    if (dead) return;
    dead = true; roundActive = false; UI().setTimer(null); UI().closeAll(); UI().clearFx();
    UI().stat('deaths', 1); UI().stat('best', run.done, true);
    $('#dt-title').textContent = pick(TITLES);
    $('#dt-why').textContent = pick(WHY[cause] || ['You died']);
    $('#dt-n').textContent = run.done; $('#dt-f').textContent = run.done === 1 ? 'Floor' : 'Floors';
    $('#fg-death').classList.remove('hidden');
  }
  function respawn() {
    $('#fg-death').classList.add('hidden');
    fade(() => {
      run.entered = 0; run.done = 0; UI().resetHp(); Core().setScene(null);
      const s = LP.floorsLobby.spawn; Core().place(s[0], s[1]);
      doors.from = doors.to = 1; armed = true; dead = false;
    });
  }
  function showStats() {
    const s = UI().stats();
    $('#fg-sl').innerHTML = [['Floors survived this run', run.done], ['Best run (floors)', s.best], ['Floors cleared in total', s.floorsTotal], ['Times died', s.deaths], ['Coins collected', s.coinsTotal]]
      .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    statsOpen = true; $('#fg-stats').classList.remove('hidden');
  }

  function tick(now, dt) {
    const u = UI(); if (!u) return;
    u.regen(dt);
    if (!roundActive) return;
    if (floor && floor.tick) floor.tick(now, dt);
    const left = (roundEnd - now) / 1000;
    u.setTimer(u.equipped() === 'clock' ? left : null);
    if (left <= 0) complete();
  }

  /* a floor can change how long is left (the Wheel of Fate does once it knows what it landed on); setNext picks the next floor instead of a random one */
  const setRemaining = (sec) => { roundEnd = performance.now() + sec * 1000; };
  LP.floorsGame = { mount, busy, reset, drawDoors, onLobbyStep, tick, damage, die, setRemaining, setNext: (f) => { nextFloor = f; }, active: () => roundActive };
})();
