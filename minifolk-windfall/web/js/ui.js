// Minifolk Windfall — everything on top of the picture: the bars, the panels, and fingers on the hill.
'use strict';

const $ = id => document.getElementById(id);
const UI = { inGame: false, panel: null, ptr: null, coins: 0, last: {}, banner: false, saveT: 0 };
const SET_KEY = 'minifolk-windfall-settings';
let SET = { sfx: true, music: true };
function loadSettings() { try { Object.assign(SET, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch (e) { } AUDIO.on.sfx = SET.sfx; AUDIO.on.music = SET.music; AUDIO.apply(); }
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch (e) { } AUDIO.on.sfx = SET.sfx; AUDIO.on.music = SET.music; AUDIO.apply(); }

function fmt(n) { n = Math.floor(n); if (n < 10000) return n.toLocaleString('en'); if (n < 1e6) return (n / 1e3).toFixed(n < 1e5 ? 1 : 0) + 'K'; if (n < 1e9) return (n / 1e6).toFixed(n < 1e8 ? 2 : 1) + 'M'; return (n / 1e9).toFixed(2) + 'B'; }
function ico(name, cls) { return `<img class="ico ${cls || ''}" src="${PROD[name] ? produceURL(name) : uiURL(name)}" alt="">`; }

// ---------------------------------------------------------------- the bars
function buildHud() {
  $('coinIco').src = uiURL('coin'); $('luckIco').src = uiURL('luck'); $('bellIco').src = uiURL('bell');
  $('menuBtn').innerHTML = ico('gear'); $('shedBtn').innerHTML = ico('shed') + '<span>Shed</span><i class="badge hidden" id="shedBadge">!</i>'; $('hillsBtn').innerHTML = ico('hills') + '<span>Hills</span>';
  buildHill();
}
// whatever changes with the hill
function buildHill() {
  const hill = G.hill, hs = G.hs;
  $('goal').innerHTML = `<div class="gt"><b>${hill.idx + 1}</b> ${hill.name}${hs.tier ? ` <span class="tier">${ico('star', 'sm')}${hs.tier}</span>` : ''}</div><div class="reqs">` +
    hill.goal.map((q, i) => `<div class="req">${ico(hill.baskets[q.b].want, 'sm')}<div class="bar"><i id="gbar${i}"></i></div><span id="gtxt${i}"></span></div>`).join('') + '</div>';
  const types = TOOL_ORDER.filter(t => toolAllow(hill, t) > 0);
  $('slots').innerHTML = types.map(t => `<button class="btn tool slot" data-t="${t}">${ico(t)}<span>${TOOL[t].short || TOOL[t].name}</span><i class="badge" id="slot-${t}"></i></button>`).join('');
  for (const el of $('slots').children) el.addEventListener('pointerdown', slotDown);
  UI.last = {}; FX.sel = null; FX.p.length = 0;
  refit();
}
function refit() {
  if (!V.cv) return;
  const land = window.innerWidth > window.innerHeight * 1.08; document.body.classList.toggle('land', land);
  const tb = $('topbar').getBoundingClientRect(), bar = $('toolbar').getBoundingClientRect(), safe = $('safe').getBoundingClientRect(), w = window.innerWidth, h = window.innerHeight;
  const ins = land ? { l: tb.right + 8, r: w - bar.left + 8, t: safe.top + 6, b: h - safe.bottom + 6 } : { l: safe.left + 2, r: w - safe.right + 2, t: tb.bottom + 6, b: h - bar.top + 8 };
  resizeView(ins);
}
function setText(id, v) { if (UI.last[id] !== v) { UI.last[id] = v; $(id).textContent = v; } }
function setWidth(id, f) { const v = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; if (UI.last[id] !== v) { UI.last[id] = v; $(id).style.width = v; } }
function updateHud(dt) {
  const hill = G.hill, hs = G.hs;
  UI.coins += (S.coins - UI.coins) * Math.min(1, dt * 10); if (Math.abs(S.coins - UI.coins) < 0.6) UI.coins = S.coins;
  setText('coins', fmt(Math.round(UI.coins))); setText('luck', String(luck()));
  setWidth('bellBar', G.wf ? 1 : S.bell / RULES.bellNeed);
  for (let i = 0; i < hill.goal.length; i++) { const need = goalNeed(hill, hs, i), got = Math.min(need, hs.got[i]); setText('gtxt' + i, got + '/' + need); setWidth('gbar' + i, got / need); }
  for (const el of $('slots').children) { const t = el.dataset.t, left = toolAllow(hill, t) - toolCount(t), key = 'slot-' + t; if (UI.last[key] !== left) { UI.last[key] = left; $(key).textContent = left; el.classList.toggle('empty', left <= 0); } }
  let can = false; for (const k of UPG_ORDER) if (canBuy(k)) can = true;
  if (UI.last.can !== can) { UI.last.can = can; $('shedBadge').classList.toggle('hidden', !can); }
  if (UI.panel === 'shed') refreshShed();
  // a finger held on the bough keeps shaking
  if (UI.ptr && UI.ptr.mode === 'aim') tapBough(UI.ptr.x);
}

// ---------------------------------------------------------------- notes
function toast(html, ms, cls) {
  const el = document.createElement('div'); el.className = 'toast ' + (cls || ''); el.innerHTML = html; $('toasts').appendChild(el);
  const kill = () => { if (!el.parentNode) return; el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  el.addEventListener('pointerdown', kill); setTimeout(kill, ms || 4000);
  while ($('toasts').children.length > 2) $('toasts').firstChild.remove();
}
function hillHello() {
  const hill = G.hill;
  if (!S.seen[hill.id]) { S.seen[hill.id] = 1; toast(`<b>${hill.name}</b><br>${hill.tip}`, 10000, 'tip'); }
}
function showBanner(e) {
  const hill = G.hill, next = HILLS[hill.idx + 1], el = $('banner');
  let h = `<div class="bt">${e.last && e.first ? 'The Harvest Fair is won!' : 'Order filled!'}</div><div class="bs">${ico('coin', 'sm')} +${fmt(e.reward)}</div>`;
  if (e.first && next) h += `<div class="bn">The way to <b>${next.name}</b> is open.</div><div class="row"><button class="btn green" data-act="go" data-arg="${next.idx}">Go there</button><button class="btn" data-act="stay">Stay a while</button></div>`;
  else h += `<div class="bn">${e.last && e.first ? 'Every cook on the hill is fed. The orders only get bigger from here.' : 'The cooks want more: a bigger order is up.'}</div><div class="row"><button class="btn green" data-act="stay">Carry on</button></div>`;
  el.innerHTML = h; el.classList.remove('hidden'); UI.banner = true;
  if (!e.first || !next) setTimeout(() => { if (UI.banner) hideBanner(); }, 5000);
}
function hideBanner() { $('banner').classList.add('hidden'); UI.banner = false; }

// ---------------------------------------------------------------- panels
function openPanel(name) { UI.panel = name; $('panel').classList.remove('hidden'); renderPanel(); sndTick(true); }
function closePanel() { UI.panel = null; $('panel').classList.add('hidden'); }
function renderPanel() {
  const p = UI.panel; let title = '', h = '';
  if (p === 'shed') {
    title = ico('shed') + ' The Shed';
    h = UPG_ORDER.map(k => { const u = UPG[k]; return `<div class="rowc"><div class="ri">${ico(u.icon, 'lg')}</div><div class="rt"><b>${u.name}</b> <span class="lv" id="lv-${k}"></span><br><span class="sm">${u.desc}</span></div><button class="btn gold buy" id="buy-${k}" data-act="buy" data-arg="${k}"></button></div>`; }).join('');
    h += `<div class="foot" id="shedFoot"></div>`;
  } else if (p === 'hills') {
    title = ico('hills') + ' The Hills';
    h = HILLS.map((hl, i) => {
      const open = hillOpen(i), hs = S.hills[hl.id], here = i === G.hill.idx;
      if (!open) return `<div class="rowc dim"><div class="ri">${ico('lock', 'lg')}</div><div class="rt"><b>${i + 1}. ${hl.name}</b><br><span class="sm">Fill the order on ${HILLS[i - 1].name} to open the way.</span></div></div>`;
      const wants = hl.goal.map(q => ico(hl.baskets[q.b].want, 'sm')).join(''), mix = hl.mix.map(m => ico(m[0], 'sm')).join('');
      return `<div class="rowc${here ? ' here' : ''}"><div class="rt"><b>${i + 1}. ${hl.name}</b> ${hs && hs.tier ? `<span class="lv">${ico('star', 'sm')}${hs.tier}</span>` : ''} ${S.clovers[hl.id] ? ico('luck', 'sm') : ''}<br><span class="sm">${hl.blurb}</span><br><span class="sm">Grows ${mix} &nbsp; Order ${wants}</span></div>` +
        (here ? `<span class="tag">You are here</span>` : `<button class="btn green" data-act="go" data-arg="${i}">Go</button>`) + `</div>`;
    }).join('');
  } else if (p === 'menu') {
    title = ico('gear') + ' Minifolk Windfall';
    h = `<div class="grid2"><button class="btn ${SET.sfx ? 'on' : ''}" data-act="sfx">Sound: ${SET.sfx ? 'On' : 'Off'}</button><button class="btn ${SET.music ? 'on' : ''}" data-act="music">Music: ${SET.music ? 'On' : 'Off'}</button>` +
      `<button class="btn" data-act="panel" data-arg="how">How to play</button><button class="btn" data-act="panel" data-arg="almanac">${ico('book', 'sm')} Almanac</button>` +
      `<button class="btn" data-act="clear">Pick up all tools</button><button class="btn red" data-act="wipe">Start over</button></div>` +
      `<div class="stats"><div>${ico('apple', 'sm')} Fruit shaken down <b>${fmt(S.stats.fruit)}</b></div><div>${ico('star', 'sm')} Golden ones <b>${fmt(S.stats.gold)}</b></div><div>${ico('bell', 'sm')} Windfalls <b>${fmt(S.stats.windfalls)}</b></div><div>${ico('coin', 'sm')} Coins earned <b>${fmt(S.stats.earned)}</b></div><div>${ico('luck', 'sm')} Luck <b>${luck()}</b>: ${Math.round(goldChance(luck()) * 100)}% of fruit come off golden</div></div>` +
      `<div class="foot">v${VERSION} · the physics runs ${Math.round(1 / PHYS.H)} steps a second in real units</div>`;
  } else if (p === 'how') {
    title = 'How to play';
    h = `<div class="how"><p><b>Shake.</b> Tap the bough to drop a fruit where you tap; hold to keep shaking. The Minifolk up the tree shake on their own. Drag one along the bough to move it.</p>` +
      `<p><b>Build.</b> Drag a tool out of the toolbox onto the hill. Tap it to pick it out, drag it to move it, pull the green knob to turn it, and press the red knob (or drag it back to the toolbox) to put it away.</p>` +
      `<p><b>Sort.</b> Each cook's basket wants one kind and pays three times over for it. Fill the order shown at the top to open the next hill. The fruit behaves as the real thing would: heavy, light, bouncy, soft, floating or sinking. That is what you sort it by.</p>` +
      `<p><b>Luck.</b> ${ico('luck', 'sm')} Luck makes more fruit come off the tree golden: worth five times as much and counted twice. Find the four-leaf clover hidden on each hill, or buy a charm in the Shed. Fruit that brushes a clover rings the ${ico('bell', 'sm')} Windfall Bell; when it is full the whole tree lets go at once.</p>` +
      `<p><b>Nothing is lost.</b> There is no way to fail a hill, only quicker and slower ways to fill the order.</p></div><button class="btn wide" data-act="panel" data-arg="menu">Back</button>`;
  } else if (p === 'almanac') {
    title = ico('book') + ' Almanac';
    const seen = {}; for (let i = 0; i <= S.best; i++) for (const m of HILLS[i].mix) seen[m[0]] = 1;
    const grown = {}; for (const hl of HILLS) for (const m of hl.mix) grown[m[0]] = 1;
    const hid = Object.keys(grown).filter(k => !seen[k]).length;
    h = Object.keys(PROD).filter(k => seen[k]).map(k => {
      const P = PROD[k];
      const bounce = P.e < 0.2 ? 'thuds' : P.e < 0.4 ? 'dull bounce' : P.e < 0.55 ? 'springy' : 'lively';
      return `<div class="rowc"><div class="ri">${ico(k, 'lg')}</div><div class="rt"><b>${P.name}</b> <span class="lv">${ico('coin', 'sm')}${P.val}</span><br><span class="sm">${P.note}</span><br><span class="facts">${Math.round(P.m * 1000)} g · ${Math.round(P.r * 2000)} mm · ${P.rho < 998 ? 'floats' : 'sinks'} · ${bounce}</span></div></div>`;
    }).join('') + (hid ? `<div class="rowc dim"><div class="ri">${ico('lock', 'lg')}</div><div class="rt"><b>${hid} more</b><br><span class="sm">grow on hills you have not reached.</span></div></div>` : '') + `<button class="btn wide" data-act="panel" data-arg="menu">Back</button>`;
  }
  $('panelTitle').innerHTML = title; $('panelBody').innerHTML = h; $('panelBody').scrollTop = 0;
  if (p === 'shed') { UI.last.shed = null; refreshShed(); }
}
function refreshShed() {
  const key = S.coins + '|' + UPG_ORDER.map(upLvl).join(); if (UI.last.shed === key) return; UI.last.shed = key;
  for (const k of UPG_ORDER) {
    const u = UPG[k], l = upLvl(k), b = $('buy-' + k); if (!b) return;
    $('lv-' + k).textContent = l ? 'level ' + l : '';
    if (l >= u.max) { b.innerHTML = 'Done'; b.classList.add('dis'); } else { b.innerHTML = ico('coin', 'sm') + fmt(upCost(k)); b.classList.toggle('dis', !canBuy(k)); }
  }
  $('shedFoot').innerHTML = `Shakers drop a fruit every <b>${shakeInterval().toFixed(1)} s</b> · fruit sells for <b>×${valueMult().toFixed(1)}</b> · Luck <b>${luck()}</b> · a Windfall is <b>${windfallSize()}</b> fruit`;
}
function act(a, arg) {
  switch (a) {
    case 'buy': if (buy(arg)) { refreshShed(); if (arg === 'kit') buildHill(); saveGame(); } break;
    case 'go': hideBanner(); closePanel(); travel(+arg); break;
    case 'stay': hideBanner(); break;
    case 'panel': UI.panel = arg; renderPanel(); sndTick(true); break;
    case 'sfx': SET.sfx = !SET.sfx; saveSettings(); renderPanel(); sndTick(true); break;
    case 'music': SET.music = !SET.music; saveSettings(); renderPanel(); break;
    case 'clear': toolsClear(); FX.sel = null; closePanel(); toast('All the tools are back in the box.'); saveGame(); break;
    case 'wipe': if (UI.wipeArmed) { wipeSave(); location.reload(); } else { UI.wipeArmed = true; toast('Press <b>Start over</b> again to give up every coin, charm and clover.', 5000, 'warn'); setTimeout(() => { UI.wipeArmed = false; }, 5000); } break;
    case 'close': closePanel(); break;
  }
}
function travel(i) {
  if (!hillOpen(i)) return;
  saveGame(); enterHill(i); buildHill(); saveGame(); sndTick(true);
  setTimeout(hillHello, 600);
}

// ---------------------------------------------------------------- what the game says happened
const HIT_COL = { wood: '#e8cfa0', stone: '#d8d8e0', cap: '#fbf3df', moss: '#8cc84a', ice: '#e8f8ff', wicker: '#e8cfa0', fruit: '#fff6dc', leaf: '#8cc84a' };
function onGameEvent(e) {
  switch (e.t) {
    case 'hit': sndHit(e.m, e.kind, e.v); if (e.v > 1.3) fxBurst(e.x, e.y, Math.min(5, 1 + Math.floor(e.v)), HIT_COL[e.m] || '#fff', 0.2 + e.v * 0.05, 'dot', 0.005); if (e.kind === 'tomato' && e.v > 1.6) fxBurst(e.x, e.y, 4, '#e8392e', 0.3, 'dot', 0.006); break;
    case 'drop': sndDrop(); for (let i = 0; i < 2; i++) fxAdd({ x: e.x + (Math.random() - 0.5) * 0.05, y: BOARD.boughY, vx: (Math.random() - 0.5) * 0.2, vy: 0.05, max: 1.6, type: 'leaf', col: i ? '#5aa335' : '#8cc84a', size: 0.012, g: 0.25, drag: 1, rot: Math.random() * 6, vr: 4, wind: 0.6 }); break;
    case 'coin': {
      sndCoin(e.right, e.gold, e.wrong);
      fxText(e.x, BOARD.rim - 0.03, '+' + fmt(e.n), e.wrong ? '#d8c8b0' : e.gold ? '#ffe48a' : e.right ? '#b8f08a' : '#fff6dc', e.gold || e.dip >= 5);
      if (e.dip > 1) fxText(e.x, BOARD.rim - 0.1, '×' + e.dip, '#b8f08a', e.dip >= 5);
      if (e.gold || e.dip >= 5) fxBurst(e.x, BOARD.rim, 8, ['#fff3a8', '#f2c23a'], 0.5, 'star', 0.012);
      break;
    }
    case 'clover': sndClover(S.bell); fxAdd({ x: e.x, y: e.y, max: 0.5, type: 'ring', col: '#fff3a8', size: 0.03 }); fxBurst(e.x, e.y, 4, ['#8cc84a', '#fff3a8'], 0.3, 'star', 0.008); break;
    case 'windfall': sndWindfall(); FX.flash = 1; fxText(BOARD.w / 2, 0.42, 'Windfall!', '#ffe48a', true); for (let i = 0; i < 26; i++) fxAdd({ x: Math.random() * BOARD.w, y: 0.05 + Math.random() * 0.1, vx: (Math.random() - 0.5) * 0.4, vy: 0.1, max: 2.2, type: 'leaf', col: i % 2 ? '#5aa335' : '#8cc84a', size: 0.014, g: 0.3, drag: 1, rot: Math.random() * 6, vr: 5, wind: 0.6 }); break;
    case 'four': sndFour(); FX.flash = 1; fxText(e.x, e.y - 0.07, 'Luck +1', '#b8f08a', true); fxBurst(e.x, e.y, 18, ['#8cc84a', '#fff3a8', '#f2c23a'], 0.7, 'star', 0.014); toast(`${ico('luck')} <b>A four-leaf clover!</b> Luck is now ${luck()}, for good.`, 5000); saveGame(); break;
    case 'stuck': sndPoof(); fxBurst(e.x, e.y, 7, '#fbf3df', 0.25, 'dot', 0.012); break;
    case 'splash': sndSplash(e.v); for (let i = 0; i < 6; i++) fxAdd({ x: e.x + (Math.random() - 0.5) * 0.04, y: e.y, vx: (Math.random() - 0.5) * 0.9, vy: -0.5 - Math.random() * e.v * 0.3, max: 0.5, col: '#dff1fb', size: 0.006, g: 4 }); break;
    case 'done': sndDone(); for (let i = 0; i < 60; i++) fxAdd({ x: Math.random() * BOARD.w, y: 0.2 + Math.random() * 0.2, vx: (Math.random() - 0.5) * 0.8, vy: -0.4 - Math.random() * 0.6, max: 2.6, type: 'conf', col: ['#d8463a', '#f2c23a', '#4f7fb8', '#5aa335', '#fbf3df'][i % 5], size: 0.012, g: 1.1, drag: 0.8, rot: Math.random() * 6, vr: 9 }); showBanner(e); buildHill(); saveGame(); break;
    case 'buy': sndBuy(); break;
  }
}

// ---------------------------------------------------------------- fingers on the hill
const TURN_STEP = Math.PI / 36;
function segDist(px, py, x1, y1, x2, y2) { const ex = x2 - x1, ey = y2 - y1, l2 = ex * ex + ey * ey; let t = l2 > 0 ? ((px - x1) * ex + (py - y1) * ey) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - x1 - ex * t, py - y1 - ey * t); }
function toolAt(x, y) {
  let best = null, bd = Math.max(0.035, 18 / V.s);
  for (const p of G.tools) {
    const T = TOOL[p.t]; let d;
    if (T.kind === 'bar' || T.kind === 'seesaw') { const c = Math.cos(p.rotor ? p.rotor.a : p.a || 0) * T.len / 2, s = Math.sin(p.rotor ? p.rotor.a : p.a || 0) * T.len / 2; d = segDist(x, y, p.x - c, p.y - s, p.x + c, p.y + s) - T.r; }
    else d = Math.hypot(x - p.x, y - p.y) - (T.kind === 'pin' ? T.len : T.r);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function overToolbar(e) { const r = $('toolbar').getBoundingClientRect(); return e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4; }
function canvasDown(e) {
  AUDIO.unlock(); if (!UI.inGame || UI.ptr) return; e.preventDefault();
  const w = toWorld(e.clientX, e.clientY), x = w[0], y = w[1], touch = e.pointerType !== 'mouse', kr = Math.max(0.04, 20 / V.s);
  if (UI.banner) hideBanner();
  if (FX.sel) {
    const k = turnKnob(FX.sel), b = binKnob(FX.sel);
    if (k && Math.hypot(x - k[0], y - k[1]) < kr) { UI.ptr = { id: e.pointerId, mode: 'turn', p: FX.sel }; return; }
    if (Math.hypot(x - b[0], y - b[1]) < kr) { toolRemove(FX.sel); FX.sel = null; sndTick(false); return; }
  }
  const p = toolAt(x, y);
  if (p) { FX.sel = p; UI.ptr = { id: e.pointerId, mode: 'tool', p, ox: x - p.x, oy: y - p.y, sx: e.clientX, sy: e.clientY, moved: false, touch, lift: 0 }; return; }
  if (y < BOARD.top - 0.015 && y > -0.1 && x > -0.05 && x < BOARD.w + 0.05) {
    for (const s of G.shakers) if (Math.abs(x - s.x - 0.054) < kr * 1.1 && y < 0.15) { UI.ptr = { id: e.pointerId, mode: 'shaker', s, sx: e.clientX, moved: false, off: x - s.x }; return; }
    UI.ptr = { id: e.pointerId, mode: 'aim', x }; tapBough(x); return;
  }
  FX.sel = null;
}
function slotDown(e) {
  AUDIO.unlock(); if (!UI.inGame || UI.ptr) return; e.preventDefault();
  const t = e.currentTarget.dataset.t; if (toolCount(t) >= toolAllow(G.hill, t)) { sndTick(false); return; }
  UI.ptr = { id: e.pointerId, mode: 'new', type: t, p: null, ox: 0, oy: 0, sx: e.clientX, sy: e.clientY, moved: false, touch: e.pointerType !== 'mouse', lift: 0 };
}
function ptrMove(e) {
  const q = UI.ptr; if (!q || q.id !== e.pointerId) return;
  const w = toWorld(e.clientX, e.clientY), x = w[0], y = w[1];
  if (q.mode === 'tool' || q.mode === 'new') {
    if (!q.moved && Math.hypot(e.clientX - q.sx, e.clientY - q.sy) < 7) return;
    q.moved = true; if (q.touch) q.lift = Math.min(0.07, q.lift + 0.012);
    if (!q.p) { if (overToolbar(e)) return; q.p = toolPlace(q.type, x, y - q.lift, TOOL[q.type].turn ? 0.3 : 0); if (!q.p) { UI.ptr = null; return; } FX.sel = q.p; sndTick(true); }
    toolMove(q.p, x - q.ox, y - q.oy - q.lift);
  } else if (q.mode === 'turn') { const a = Math.atan2(y - q.p.y, x - q.p.x); toolMove(q.p, q.p.x, q.p.y, Math.round(a / TURN_STEP) * TURN_STEP); }
  else if (q.mode === 'shaker') { if (!q.moved && Math.abs(e.clientX - q.sx) < 7) return; q.moved = true; moveShaker(q.s, x - q.off); }
  else if (q.mode === 'aim') q.x = x;
}
function ptrUp(e) {
  const q = UI.ptr; if (!q || q.id !== e.pointerId) return; UI.ptr = null;
  if (q.mode === 'tool' || q.mode === 'new') {
    if (q.p && q.moved && overToolbar(e)) { toolRemove(q.p); FX.sel = null; sndTick(false); }
    else if (q.mode === 'new' && !q.p && e.type === 'pointerup') { const p = toolPlace(q.type, BOARD.w / 2, 0.8, TOOL[q.type].turn ? 0.3 : 0); if (p) { FX.sel = p; sndTick(true); } }
    saveGame();
  } else if (q.mode === 'shaker') { if (!q.moved) tapBough(q.s.x); else saveGame(); }
  else if (q.mode === 'turn') saveGame();
}
function bindInput() {
  V.cv.addEventListener('pointerdown', canvasDown);
  window.addEventListener('pointermove', ptrMove); window.addEventListener('pointerup', ptrUp); window.addEventListener('pointercancel', ptrUp);
  for (const id of ['panel', 'banner']) $(id).addEventListener('click', e => { AUDIO.unlock(); const a = e.target.closest('[data-act]'); if (a) { if (a.classList.contains('dis')) { sndTick(false); return; } act(a.dataset.act, a.dataset.arg); } else if (e.target === $('panel')) closePanel(); });
  $('menuBtn').addEventListener('click', () => { AUDIO.unlock(); openPanel('menu'); });
  $('shedBtn').addEventListener('click', () => { AUDIO.unlock(); openPanel('shed'); });
  $('hillsBtn').addEventListener('click', () => { AUDIO.unlock(); openPanel('hills'); });
  $('goal').addEventListener('click', () => { AUDIO.unlock(); openPanel('hills'); });
  $('luckPill').addEventListener('click', () => { AUDIO.unlock(); toast(`${ico('luck')} <b>Luck ${luck()}</b>: ${Math.round(goldChance(luck()) * 100)}% of fruit come off golden. ${ico('bell', 'sm')} ${S.bell}/${RULES.bellNeed} clovers to the next Windfall.`, 5000); });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
}
;(window.__stage = window.__stage || []).push('ui.js loaded');
