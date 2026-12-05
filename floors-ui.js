/* Floors of Fate (WIP): the on-screen UI: shop, hotbar, health bar, bag and settings */
(() => {
  'use strict';
  const LP = (window.LP = window.LP || {});
  const KEY = 'localPieces.floors';
  const ITEMS = {
    clock: { id: 'clock', name: 'Clock', price: 300, by: 'Local Pieces', stack: false, img: 'floors-clock.png', desc: 'Shows how much time is left on a floor. Equip it and a timer appears at the top of the screen.' },
    cheez: { id: 'cheez', name: 'CheezBurger', price: 5, by: 'Local Pieces', stack: true, food: true, img: 'floors-cheez.png', desc: 'Can i haz cheezburger plz? Heals 5 health' },
    mirror: { id: 'mirror', name: 'Magic Mirror', price: 25, by: 'Local Pieces', stack: true, food: true, img: 'floors-mirror.png', desc: 'Become the mirror. Watch out for bowling balls!' },
    pointer: { id: 'pointer', name: 'Pointer', price: 500, by: 'Local Pieces', stack: false, img: 'floors-pointer.png', desc: 'Point at things with a fun finger! Equip it, then tap the floor to aim.' },
  };
  const COIN = '<i class="fc fu-coin" aria-hidden="true"></i>';
  const ICON = {
    cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2 3h3l.5 2H22l-2.2 8.2a2 2 0 0 1-1.9 1.5H8.2l.4 1.8H19v2H7l-2.6-11H2zM9 19.5a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zm8 0a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.7 7.7 0 0 0 0-2l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.5a.5.5 0 0 0-.6-.2l-2.5 1a7.4 7.4 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.5a.5.5 0 0 0 .1.6L4.6 11a7.700 7.700 0 0 0 0 2l-2.1 1.600a.5.5 0 0 0-.1.6l2 3.500c.1.2.4.3.6.2l2.500-1c.5.4 1.100.7 1.700 1l.4 2.600c0 .2.2.4.5.4h4c.3 0 .5-.2.5-.4l.4-2.600c.6-.3 1.200-.6 1.700-1l2.500 1c.2.1.5 0 .6-.2l2-3.500a.5.5 0 0 0-.1-.6zM12 15.500a3.500 3.500 0 1 1 0-7 3.500 3.500 0 0 1 0 7z"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 2h6l1 2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zm-.6 7v2h7.200V9zm0 4v2h4.600v-2z"/></svg>',
  };
  const DIAMONDS = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='28'%3E%3Cpath d='M10 0l10 14-10 14L0 14z' fill='%23684039'/%3E%3C/svg%3E\")";

  const ST0 = () => ({ best: 0, deaths: 0, coinsTotal: 0, floorsTotal: 0 });
  let st = { coins: 0, inv: [], stats: ST0(), compact: false };
  let hp = 100, hpMax = 100, talking = false, mirrorOn = false;
  let sel = -1, tab = 'std', cur = 'cheez', qty = 1, root = null, open = '';
  const $ = (s, r) => (r || root).querySelector(s);

  function load() {
    try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j.coins === 'number') st = { coins: j.coins, inv: (j.inv || []).filter((i) => ITEMS[i.id]), stats: Object.assign(ST0(), j.stats), compact: !!j.compact }; } catch (e) { /* ignore */ }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const owned = (id) => st.inv.find((i) => i.id === id);

  function mount(pg, hooks) {
    if (root) return;
    root = pg; load();
    pg.insertAdjacentHTML('beforeend', `
      <div class="fu-top"><button type="button" class="fu-rb" id="fu-cart" aria-label="Shop">${ICON.cart}</button><button type="button" class="fu-rb" id="fu-gear" aria-label="Settings">${ICON.gear}</button></div>
      <div class="fu-hud">
        <div class="fu-hp" id="fu-hp" role="img" aria-label="HP 100 of 100"><div class="fu-hpf"></div><span class="fu-hpt" id="fu-hpt">HP 100/100</span><i class="fu-hpp" id="fu-hpp"></i></div>
        <div class="fu-bcol">
          <div class="fu-fxp hidden" id="fu-fxp" role="dialog" aria-live="polite"></div>
          <div class="fu-fx hidden" id="fu-fx" aria-label="Active effects"></div>
          <div class="fu-bar"><div class="fu-slots" id="fu-slots"></div><button type="button" class="fu-bag" id="fu-bag" aria-label="Bag">${ICON.bag}</button></div>
        </div>
      </div>
      <div class="fu-timer hidden" id="fu-timer" aria-live="off"></div>
      <div class="fu-toasts" id="fu-toasts" aria-live="polite"></div>
      <div class="fu-talk hidden" id="fu-talk" role="dialog"></div>
      <div class="fu-flash" id="fu-flash"></div>
      <div class="fu-ov hidden" id="fu-shop" role="dialog" aria-label="Shop"></div>
      <div class="fu-ov hidden" id="fu-bagp" role="dialog" aria-label="Bag"></div>
      <div class="fu-ov hidden" id="fu-set" role="dialog" aria-label="Settings"></div>`);
    $('#fu-hp').style.setProperty('--dia', DIAMONDS);
    $('#fu-cart').addEventListener('click', () => show('shop'));
    $('#fu-gear').addEventListener('click', () => show('set'));
    $('#fu-bag').addEventListener('click', () => show('bagp'));
    document.addEventListener('keydown', (e) => {
      if (!document.querySelector('#floors.active')) return;
      if (e.key === 'Escape' && open) { show(''); return; }
      if (open || talking || (hooks.busy && hooks.busy())) return;
      if (/^[1-5]$/.test(e.key)) pickSlot(Number(e.key) - 1);
    });
    document.addEventListener('pointerdown', (e) => { if (fxOpen && !e.target.closest('.fu-ef, .fu-fxp')) closeFx(); });
    slots(); paintHp(); renderFx();
  }

  /* ---- effects bar: sits above the hotbar. Harmful effects (curses) have a green border. Tap one to read what it does. ---- */
  const FX = {
    glassed: {
      name: 'Glassed!', bad: true, img: 'floors-mirror.png', quote: 'Become lighter and faster, but more fragile. Watch out for bowling balls!',
      body: 'Moves <em>10%</em> quicker, jumps <em>20%</em> higher and longer, and damage received is <em>50%</em> higher.',
      stats: [['+20% Jump Height', 'g'], ['+10% Speed', 'g'], ['+50% Damage Received', 'r']],
    },
  };
  let fxOpen = '';
  const activeFx = () => (mirrorOn ? [{ id: 'glassed', n: 1 }] : []);   // n = how many of that effect are stacked (shown as 2x, 3x...)
  function closeFx() { fxOpen = ''; const p = $('#fu-fxp'); if (p) p.classList.add('hidden'); }
  function renderFx() {
    const box = $('#fu-fx'); if (!box) return;
    const a = activeFx();
    if (fxOpen && !a.some((x) => x.id === fxOpen)) closeFx();
    box.className = 'fu-fx' + (st.compact ? ' sm' : '') + (a.length ? '' : ' hidden');
    box.innerHTML = a.map(({ id, n }) => { const f = FX[id]; return `<button type="button" class="fu-ef${f.bad ? ' bad' : ''}" data-id="${id}" aria-label="${f.name}${n > 1 ? ' x' + n : ''}"><img src="${f.img}" alt="">${n > 1 ? `<em>${n}x</em>` : ''}${st.compact ? '' : `<span>${f.name}</span>`}</button>`; }).join('');
    box.querySelectorAll('.fu-ef').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.id, p = $('#fu-fxp');
      if (fxOpen === id) { closeFx(); return; }
      fxOpen = id; const f = FX[id], n = (activeFx().find((x) => x.id === id) || {}).n || 1;
      p.className = 'fu-fxp' + (f.bad ? ' bad' : '');
      p.innerHTML = `<div class="fx-h"><span class="fx-i"><img src="${f.img}" alt="">${n > 1 ? `<em>${n}x</em>` : ''}</span><div><b>${f.name}</b><i>${f.quote}</i></div></div><p class="fx-d">${f.body}</p><div class="fx-s">${f.stats.map(([t, c]) => `<span class="${c}">${t}</span>`).join('')}</div>`;
    }));
  }
  const setFx = (on) => { mirrorOn = on; renderFx(); };

  /* ---- health bar: the top half of the piece you picked rides the end of it ---- */
  function setPiece(kind, url, px, cell, glyph) {
    const el = $('#fu-hpp');
    if (!el) return;
    const mid = document.getElementById('fl-mid');
    if (mid) { mid.style.cssText = url ? `background-image:url(${url});background-size:1200% 100%;background-position:${cell / 11 * 100}% 50%;${px ? 'image-rendering:pixelated;' : ''}` : ''; mid.textContent = url ? '' : glyph + '︎'; }
    el.style.cssText = url ? `background-image:url(${url});background-size:1200% 200%;background-position:${cell / 11 * 100}% 0%;${px ? 'image-rendering:pixelated;' : ''}` : '';
    el.textContent = url ? '' : glyph + '︎';
  }

  /* ---- health: no regen above 50, and 1 HP a second while under 50 ---- */
  function paintHp() {
    const t = $('#fu-hpt'), b = $('#fu-hp'); if (!t) return;
    const n = Math.floor(hp + 1e-6);
    t.textContent = 'HP ' + n + '/' + hpMax;
    b.setAttribute('aria-label', 'HP ' + n + ' of ' + hpMax);
    b.style.setProperty('--f', Math.max(0, Math.min(1, hp / hpMax)));
  }
  const damage = (n) => { hp = Math.max(0, hp - Math.round(n * (mirrorOn ? 1.5 : 1))); paintHp(); return hp; };   // Magic Mirror: 50% more damage
  const heal = (n) => { hp = Math.min(hpMax, hp + n); paintHp(); return hp; };
  const regen = (dt) => { if (hp > 0 && hp < 50) { hp = Math.min(50, hp + dt); paintHp(); } };
  const resetHp = () => { hp = hpMax; paintHp(); };

  /* ---- little pop-ups, flash, timer, talking ---- */
  function toast(n, label) {
    const box = $('#fu-toasts'); if (!box) return;
    const d = document.createElement('div'); d.className = 'fu-toast';
    d.innerHTML = label ? `<b>${label}</b>` : `<i class="fc"></i><b>+${n}</b>`;
    box.appendChild(d); setTimeout(() => d.remove(), 1700);
  }
  function addCoins(n) { st.coins += n; st.stats.coinsTotal += n; save(); toast(n); if (open === 'shop') renderShop(); return st.coins; }
  function flash() { const f = $('#fu-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
  function setTimer(sec) {
    const t = $('#fu-timer'); if (!t) return;
    if (sec == null) { t.classList.add('hidden'); return; }
    const c = Math.max(0, Math.ceil(sec)); t.textContent = Math.floor(c / 60) + ' : ' + String(c % 60).padStart(2, '0'); t.classList.remove('hidden');
  }
  function talk(name, line, choices) {
    const el = $('#fu-talk'); talking = true;
    el.innerHTML = `<b class="fu-tn">${name}</b><p>${line}</p><div class="fu-tc">${choices.map((c, i) => `<button type="button" data-i="${i}">${c.t}</button>`).join('')}</div>`;
    el.classList.remove('hidden');
    el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { el.classList.add('hidden'); talking = false; const c = choices[Number(b.dataset.i)]; if (c.fn) c.fn(); }));
  }
  const say = (name, line) => talk(name, line, [{ t: 'OK' }]);
  const stat = (k, n, max) => { st.stats[k] = max ? Math.max(st.stats[k], n) : st.stats[k] + n; save(); };

  /* ---- hotbar ---- */
  function slots() {
    const bar = $('#fu-slots');
    let h = '';
    for (let i = 0; i < 5; i++) {
      const it = st.inv[i], d = it && ITEMS[it.id];
      h += `<button type="button" class="fu-sl${i === sel ? ' on' : ''}" data-i="${i}" aria-label="Slot ${i + 1}${d ? ': ' + d.name : ''}"><b>${i + 1}</b>${d ? `<img src="${d.img}" alt="${d.name}">` : ''}${it && it.n > 1 ? `<em>x${it.n}</em>` : ''}</button>`;
    }
    bar.innerHTML = h;
    bar.querySelectorAll('.fu-sl').forEach((b) => b.addEventListener('click', () => pickSlot(Number(b.dataset.i))));
  }
  function pickSlot(i) {
    sel = (sel === i || !st.inv[i]) ? -1 : i;
    slots();
  }
  const equipped = () => (sel >= 0 && st.inv[sel] ? st.inv[sel].id : null);

  /* ---- using an item: with a CheezBurger or a Magic Mirror equipped, tap the floor to use it (it is used up) ---- */
  function use() {
    const id = equipped(), d = id && ITEMS[id];
    if (!d || !d.food) return false;
    if (id === 'cheez') {
      if (hp >= hpMax) { toast(0, 'HP is already full'); return true; }
      heal(5); toast(0, '+5 HP');
    } else if (id === 'mirror') {
      if (mirrorOn) { toast(0, 'You already are the mirror'); return true; }
      setFx(true); toast(0, 'You became the mirror');
    }
    const it = st.inv[sel]; it.n -= 1;
    if (it.n <= 0) { st.inv.splice(sel, 1); sel = -1; }
    save(); slots();
    return true;
  }

  /* ---- overlays ---- */
  function show(which) {
    open = which;
    ['shop', 'bagp', 'set'].forEach((k) => $('#fu-' + k).classList.toggle('hidden', k !== which));
    if (which === 'shop') renderShop();
    if (which === 'bagp') renderBag();
    if (which === 'set') renderSet();
  }
  const closeBtn = '<button type="button" class="fu-close" data-x="1"><span>&#9650;</span>Close<span>&#9650;</span></button>';
  const wireClose = (el) => el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => show('')));

  function renderShop() {
    const el = $('#fu-shop'), it = ITEMS[cur], have = !!owned(cur) && !it.stack;
    const std = tab === 'std';
    el.innerHTML = `<div class="fu-panel fu-shop">
      <div class="fu-head"><div class="fu-coins">${COIN}<b>${fmt(st.coins)}</b></div><div class="fu-title">${std ? it.name : 'VIP'}</div></div>
      <div class="fu-body">
        <div class="fu-left">
          <div class="fu-tabs"><button type="button" class="${std ? 'on' : ''}" data-t="std">Standard</button><button type="button" class="vip ${std ? '' : 'on'}" data-t="vip">VIP</button></div>
          ${std ? `<div class="fu-grid">${Object.values(ITEMS).sort((a, b) => a.price - b.price).map((d) => `<button type="button" class="fu-card${d.id === cur ? ' on' : ''}" data-id="${d.id}" aria-label="${d.name}"><img src="${d.img}" alt=""><span>${COIN}${fmt(d.price)}</span></button>`).join('')}</div>` : '<div class="fu-load"><h2>Loading shop...</h2><p>VIP isn’t created yet. It will give discounts later.</p></div>'}
        </div>
        ${std ? `<div class="fu-right">
          <div class="fu-img"><img src="${it.img}" alt=""><span class="fu-pr">${COIN}${fmt(it.price)}</span></div>
          <div class="fu-by">By <b>${it.by}</b></div>
          <p class="fu-desc">${it.desc}</p>
          ${it.stack ? `<div class="fu-qty"><button type="button" data-q="-1" aria-label="Less">&lsaquo;</button><output>${qty}</output><button type="button" data-q="1" aria-label="More">&rsaquo;</button></div>` : ''}
          <button type="button" class="fu-buy" id="fu-buy"${have ? ' disabled' : ''}>${have ? 'Owned' : 'Purchase'}</button>
        </div>` : ''}
      </div>${closeBtn}</div>`;
    wireClose(el);
    el.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.t; renderShop(); }));
    el.querySelectorAll('.fu-card').forEach((b) => b.addEventListener('click', () => { cur = b.dataset.id; qty = 1; renderShop(); }));
    el.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { qty = Math.max(1, Math.min(99, qty + Number(b.dataset.q))); renderShop(); }));
    const buy = $('#fu-buy', el);
    if (buy) buy.addEventListener('click', () => purchase(buy));
  }
  function purchase(btn) {
    const it = ITEMS[cur], n = it.stack ? qty : 1, cost = it.price * n;
    if (st.coins < cost) { btn.textContent = 'Not enough coins'; btn.classList.add('bad'); setTimeout(() => { btn.classList.remove('bad'); btn.textContent = 'Purchase'; }, 1200); return; }
    st.coins -= cost;
    const o = owned(cur);
    if (o) o.n += n; else st.inv.push({ id: cur, n });
    save(); slots(); renderShop();
    const b2 = $('#fu-buy'); if (b2 && it.stack) { b2.textContent = 'Purchased!'; setTimeout(() => { b2.textContent = 'Purchase'; }, 1000); }
  }

  function renderBag() {
    const el = $('#fu-bagp');
    el.innerHTML = `<div class="fu-panel fu-small"><div class="fu-head"><div class="fu-title l">Bag</div></div>
      <div class="fu-bagl">${st.inv.length ? st.inv.map((i) => `<button type="button" class="fu-card" data-id="${i.id}" aria-label="Equip ${ITEMS[i.id].name}"><img src="${ITEMS[i.id].img}" alt=""><span>${ITEMS[i.id].name}${i.n > 1 ? ' x' + i.n : ''}</span></button>`).join('') : '<p class="fu-empty">Nothing yet. Buy items in the shop (the cart).</p>'}</div>${closeBtn}</div>`;
    wireClose(el);
    el.querySelectorAll('.fu-card').forEach((b) => b.addEventListener('click', () => {
      const k = st.inv.findIndex((i) => i.id === b.dataset.id);
      const [x] = st.inv.splice(k, 1); st.inv.unshift(x); sel = 0; save(); slots(); show('');
    }));
  }

  function renderSet() {
    const el = $('#fu-set');
    el.innerHTML = `<div class="fu-panel fu-small"><div class="fu-head"><div class="fu-title l">Settings</div></div>
      <div class="fu-setl"><button type="button" class="fu-buy" data-a="piece">Change piece</button><button type="button" class="fu-buy" data-a="compact">Compact effects: ${st.compact ? 'On' : 'Off'}</button><button type="button" class="fu-buy" data-a="menu">Back to main menu</button></div>${closeBtn}</div>`;
    wireClose(el);
    $('[data-a=compact]', el).addEventListener('click', () => { st.compact = !st.compact; save(); renderFx(); renderSet(); });
    el.querySelectorAll('[data-a]:not([data-a=compact])').forEach((b) => b.addEventListener('click', () => { show(''); if (hooks_ && hooks_[b.dataset.a]) hooks_[b.dataset.a](); }));
  }
  let hooks_ = null;

  LP.floorsUI = {
    mount: (pg, hooks) => { hooks_ = hooks; mount(pg, hooks); },
    setPiece, equipped, blocked: () => !!open || talking,
    damage, heal, regen, resetHp, use, mirror: () => mirrorOn, clearFx: () => setFx(false), hp: () => hp, toast, addCoins, flash, setTimer, talk, say, stat, stats: () => Object.assign({}, st.stats), coins: () => st.coins,
    closeAll: () => { show(''); $('#fu-talk').classList.add('hidden'); talking = false; },
    give: (n) => { st.coins += n; save(); if (open === 'shop') renderShop(); return st.coins; },
    reset: () => { show(''); $('#fu-talk').classList.add('hidden'); talking = false; sel = -1; setFx(false); slots(); resetHp(); setTimer(null); },
    state: () => ({ coins: st.coins, inv: st.inv.slice(), sel }),
  };
})();
