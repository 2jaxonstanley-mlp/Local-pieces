/**
 * One play popup for every game mode: Local / Online / Bot.
 *  - LP.play.popup({ title, sub, zero, local(), online(), bot(n) })  shows it. Bot asks "0 or 1 player" only when zero is true
 *    (modes that can have two computers play each other), otherwise it goes straight to choosing the computer. bot(n) gets 1 or 0.
 *  - Secret Queen, Immortal Snail, Gamblite, Guess Who, Chess Royale and Air Hockey open it from their Variants cards.
 *  - The old single "Custom" card is replaced by one card per Custom gamemode (Chess960, 3-Check, King of the Hill, Atomic, Horde,
 *    Racing Kings, Custom position). Their Online goes straight to Create / Join / Open games for that gamemode.
 *  - Online for Secret Queen, Immortal Snail, Gamblite, Guess Who, Chess Royale and Air Hockey is not built yet and says so.
 */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** The Local / Online / Bot popup. */
  function popup(o) {
    const again = () => popup(o);
    LP.openSheet(`<h2>${esc(o.title)}${o.sub ? `<span class="sub">${esc(o.sub)}</span>` : ''}</h2>
      <div class="stack">
        <button class="btn big m2-pl m2-pl-local" id="pp-local"><b>Local</b><small>Two players on this device.</small></button>
        <button class="btn big m2-pl m2-pl-online" id="pp-online"><b>Online</b><small>Create, join or find a game against a real player.</small></button>
        <button class="btn big m2-pl m2-pl-bot" id="pp-bot"><b>Bot</b><small>Play the computer${o.zero ? ' or watch two computers' : ''}.</small></button>
        <button class="btn" id="pp-x">Cancel</button>
      </div>`, true);
    $('#pp-x').onclick = LP.closeSheet;
    $('#pp-local').onclick = () => o.local();
    $('#pp-online').onclick = () => o.online(again);
    $('#pp-bot').onclick = () => {
      if (!o.zero) { o.bot(1); return; }
      LP.openSheet(`<h2>Bot<span class="sub">How many players?</span></h2>
        <div class="stack">
          <button class="btn big" id="pb-1"><b>1 player</b><small>You against the computer.</small></button>
          <button class="btn big" id="pb-0"><b>0 players</b><small>Pick two computers and watch them play.</small></button>
          <div class="row"><button class="btn" id="pb-b">Back</button><button class="btn" id="pb-x">Cancel</button></div>
        </div>`, true);
      $('#pb-1').onclick = () => o.bot(1);
      $('#pb-0').onclick = () => o.bot(0);
      $('#pb-b').onclick = again;
      $('#pb-x').onclick = LP.closeSheet;
    };
  }
  /** Online is not built for this gamemode yet. */
  function soon(name, back) {
    LP.openSheet(`<h2>${esc(name)} online<span class="sub">Coming soon</span></h2>
      <p class="note">Playing ${esc(name)} against a real player online is not ready yet. Chess960, 3-Check, King of the Hill, Atomic, Horde, Racing Kings, Custom position, Secret Queen, Immortal Snail, Gamblite and Chess Royale already work online.</p>
      <div class="row"><button class="btn" id="so-b">Back</button><button class="btn primary" id="so-x">OK</button></div>`, true);
    $('#so-b').onclick = back;
    $('#so-x').onclick = LP.closeSheet;
  }

  /* ---------------------------------------------------------------- the chess variants with their own cards */
  const CHESS = { secret: 'Secret Queen', snail: 'Immortal Snail', gamble: 'Gamblite', guess: 'Guess Who', royale: 'Chess Royale' };
  function openChess(m) {
    const card = $('.mode[data-mode="' + m + '"] .mode-desc');
    popup({
      title: CHESS[m], sub: card ? card.textContent : '', zero: true,
      local: () => LP.variantPlay('local', m),
      bot: (n) => LP.variantPlay(n === 0 ? 'zero' : 'bot', m),
      online: (back) => (m === 'guess' ? soon(CHESS[m], back) : LP.onlineVariant(m)),
    });
  }
  function openHockey() {
    popup({
      title: 'Air Hockey', sub: 'Queens against queens, with a puck. First to 7.', zero: true,
      local: () => LP.hockeyStart(2),
      bot: (n) => LP.hockeyStart(n),
      online: (back) => soon('Air Hockey', back),
    });
  }
  /** A Custom gamemode: settings (if it has any) first, then the game starts. */
  /** Hex King: its rules, then straight into a game against Stockfish. */
  function openHex() {
    LP.openSheet(`<h2>Hex King<span class="sub">One jumping king against a whole army. You play White against Stockfish.</span></h2>
      <div class="hex-rules">
        <div class="hr"><i>\u2654</i><p><b>One king, a whole army against it</b>The Hex King replaces your king and nothing else. Black has all 16 pieces. If the Hex King is checkmated, you lose.</p></div>
        <div class="hr"><i>\u2B21</i><p><b>Jumping moves</b>Up to 2 squares in any straight or diagonal direction, over anything.</p></div>
        <div class="hr"><i>\u265B</i><p><b>Queen Leap</b>Press the button on the left, then move like a queen for one turn. Then it rests for 3 of your turns.</p></div>
        <div class="hr"><i>\u265E</i><p><b>Hex Summon</b>Every 3 captures by the Hex King summons an ally beside him: Knight (3), Bishop (6), Rook (9), Queen (12). Allies jump too.</p></div>
        <p class="hex-note">Stockfish sees the Hex King as an ordinary king, so it will not see your jumps coming.</p>
      </div>
      <div class="stack"><button class="btn big primary" id="hex-go">Play vs Stockfish</button><button class="btn" id="hex-x">Cancel</button></div>`, true);
    const go = document.getElementById('hex-go'), x = document.getElementById('hex-x');
    if (go) go.onclick = () => LP.customPlay('bot', 'hex', null);
    if (x) x.onclick = () => LP.closeSheet();
  }
  function openVariant(vm) {
    if (vm === 'hex') { openHex(); return; }
    const v = window.Chess.VARIANTS.find((x) => x[0] === vm);
    const again = () => openVariant(vm);
    const asParams = (go) => LP.variantParams(vm, go, again);
    popup({
      title: v[1], sub: v[2], zero: false,
      local: () => asParams((a, b) => { LP.closeSheet(); LP.customPlay('local', a, b); }),
      bot: () => asParams((a, b) => { LP.customPlay('bot', a, b); }),
      online: () => LP.onlineVariant(vm),
    });
  }

  /* ---------------------------------------------------------------- wire the cards */
  const ACCENT = { c960: '#e28fd6', '3check': '#f0a35e', koth: '#6fcf97', atomic: '#ef6a5a', horde: '#c9b458', racing: '#5ab0ff', fen: '#a8b0c0', hex: '#b36bff' };
  const HEX_IC = '<svg class="mi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2.5l8 4.5v10l-8 4.5-8-4.5V7z"/><path d="M12 7v3m-2-1.5h4M9.5 16h5l.7-4h-6.4z"/></svg>';
  function cards() {
    const old = $('.mode[data-mode="custom"]');
    if (old && !old.dataset.split && window.Chess && window.Chess.VARIANTS) {
      old.dataset.split = '1';
      const ic = $('.mode-ic', old);
      window.Chess.VARIANTS.forEach((v) => {
        const b = document.createElement('button');
        b.className = 'mode'; b.type = 'button'; b.dataset.mode = 'v-' + v[0]; b.dataset.vm = v[0];
        b.style.setProperty('--accent', ACCENT[v[0]] || '#e28fd6');
        b.innerHTML = `<span class="mode-ic" aria-hidden="true">${v[0] === 'hex' ? HEX_IC : ic ? ic.innerHTML : ''}</span><span class="mode-text"><span class="mode-name">${esc(v[1])}</span><span class="mode-desc">${esc(v[2])}</span></span><span class="mode-go" aria-hidden="true">&rsaquo;</span>`;
        old.parentNode.insertBefore(b, old);
      });
      old.style.display = 'none';   // kept (hidden) because Continue Playing and History borrow its icon
    }
  }
  cards();

  /* ---------------------------------------------------------------- Variants: three drop-downs */
  const GKEY = 'localPieces.variantGroups';
  let open = {};
  try { open = JSON.parse(localStorage.getItem(GKEY)) || {}; } catch (e) { open = {}; }
  const GROUPS = [
    { id: 'rules', name: 'Chess rules', sub: 'Chess960, 3-Check, Atomic and more', pick: (b) => !!b.dataset.vm && b.dataset.vm !== 'hex' },
    { id: 'special', name: 'Special modes', sub: 'Secret Queen, Snail, Gamblite, Guess Who, Royale', pick: (b) => ['secret', 'snail', 'gamble', 'guess', 'royale'].includes(b.dataset.mode) },
    { id: 'notchess', name: 'Not so chess', sub: 'Air Hockey, Chess Incremental and Floors of Fate', pick: (b) => ['hockey', 'incremental', 'floors'].includes(b.dataset.mode) },
    { id: 'armies', name: 'Custom armies', sub: 'Hex King and more armies against a bot', pick: (b) => b.dataset.vm === 'hex' },
  ];
  function groups() {
    const pane = $('.m2-pane[data-pane="variants"]');
    const grid = pane && $('.modes', pane);
    if (!grid || grid.dataset.grouped) return;
    grid.dataset.grouped = '1';
    const cardsAll = [...grid.querySelectorAll('.mode')];
    GROUPS.forEach((g) => {
      const box = document.createElement('section');
      box.className = 'm2-grp' + (open[g.id] ? ' open' : '');
      box.innerHTML = `<button type="button" class="m2-gh" aria-expanded="${open[g.id] ? 'true' : 'false'}"><span><b>${esc(g.name)}</b><small>${esc(g.sub)}</small></span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="m2-gb"><div class="modes m2-grid"></div></div>`;
      const body = $('.modes', box);
      const mine = cardsAll.filter((b) => g.pick(b));
      mine.forEach((b) => body.appendChild(b));
      if (g.empty) body.innerHTML = `<p class="m2-empty">${esc(g.empty)}</p>`;
      $('.m2-gh', box).onclick = () => {
        const on = !box.classList.contains('open');
        box.classList.toggle('open', on); $('.m2-gh', box).setAttribute('aria-expanded', on ? 'true' : 'false');
        open[g.id] = on; try { localStorage.setItem(GKEY, JSON.stringify(open)); } catch (e) { /* ignore */ }
      };
      grid.appendChild(box);
    });
  }
  groups();

  // captured before the cards' own click handlers so the popup replaces the old flows
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.mode');
    if (!b) return;
    const m = b.dataset.mode;
    if (CHESS[m]) { e.stopPropagation(); e.preventDefault(); if (LP.guard) LP.guard(() => openChess(m)); else openChess(m); }
    else if (m === 'incremental') { e.stopPropagation(); e.preventDefault(); if (LP.guard) LP.guard(() => LP.incremental.open()); else LP.incremental.open(); }
    else if (m === 'floors') { e.stopPropagation(); e.preventDefault(); LP.floors.open(); }
    else if (m === 'hockey') { e.stopPropagation(); e.preventDefault(); openHockey(); }
    else if (b.dataset.vm) { e.stopPropagation(); e.preventDefault(); openVariant(b.dataset.vm); }
    else if (m === 'custom') { e.stopPropagation(); e.preventDefault(); }
  }, true);

  LP.play = { popup, soon };
})();
