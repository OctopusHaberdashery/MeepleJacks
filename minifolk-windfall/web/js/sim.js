// Minifolk Windfall — the game's rules: the hill being played, fruit and where it ends up, the toolbox, luck, coins,
// the Shed and saving. Touches nothing on the page, so it runs headless (see dev/run-bot.js).
'use strict';

let S = null;                 // what is saved
const G = {                   // what is going on right now
  W: null, hill: null, hs: null, pieces: [], tools: [], fruits: [], shakers: [], baskets: [], ev: [],
  t: 0, rnd: Math.random, hand: { next: 'apple', cd: 0 }, wf: null, four: null, rateAcc: 0, rateT: 0, wind: 0, away: null,
};
const SAVE_KEY = 'minifolk-windfall-save-v1';

function mulberry32(seed) { let a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function freshState() {
  return { v: 1, coins: 0, up: {}, clovers: {}, hill: 0, best: 0, hills: {}, bell: 0, stats: { fruit: 0, gold: 0, windfalls: 0, earned: 0, lost: 0, orders: 0 }, seen: {}, last: 0, time: 0 };
}
function upLvl(k) { return S.up[k] || 0; }
function luck() { return Object.keys(S.clovers).length + upLvl('charm'); }
function shakeInterval() { return RULES.shakeEvery * Math.pow(0.9, upLvl('hands')); }
function valueMult() { return 1 + 0.2 * upLvl('ripe'); }
function windfallSize() { return RULES.windfall + 2 * upLvl('bell'); }
function toolAllow(hill, type) { return (hill.tools[type] || 0) + (type === 'plank' ? upLvl('kit') : 0); }
function toolCount(type) { let n = 0; for (const p of G.tools) if (p.t === type) n++; return n; }
function hillState(hill) {
  let hs = S.hills[hill.id];
  if (!hs) hs = S.hills[hill.id] = { tools: [], shakers: [hill.shaker], got: hill.goal.map(() => 0), tier: 0, rate: 0, done: 0 };
  while (hs.got.length < hill.goal.length) hs.got.push(0);
  return hs;
}
function goalNeed(hill, hs, i) { return Math.round(hill.goal[i].n * (1 + 0.5 * hs.tier)); }
function goalReward(hill, hs) { return Math.round(hill.reward * (hs.tier === 0 ? 1 : 0.4 + 0.2 * hs.tier)); }
function hillOpen(i) { return i <= S.best; }

// ---------------------------------------------------------------- building a hill
function newGame(seed) { S = freshState(); G.rnd = seed != null ? mulberry32(seed) : Math.random; enterHill(0); }
function enterHill(idx) {
  const hill = G.hill = HILLS[idx], hs = G.hs = hillState(hill); S.hill = idx;
  const W = G.W = physWorld(BOARD.w, BOARD.h);
  G.pieces = []; G.tools = []; G.fruits = []; G.ev = []; G.wf = null; G.t = 0; G.rateAcc = 0; G.rateT = 0;
  // the frame
  physAddCapsule(W, -0.008, -3, -0.008, 1.7, 0.02, MAT.wood, { t: 'wall' });
  physAddCapsule(W, 1.208, -3, 1.208, 1.7, 0.02, MAT.wood, { t: 'wall' });
  G.baskets = hill.baskets.map((b, i) => Object.assign({ idx: i, pop: 0, last: 0 }, b));
  for (let i = 1; i < G.baskets.length; i++) physAddCapsule(W, G.baskets[i].x0, BOARD.rim - 0.012, G.baskets[i].x0, 1.7, 0.011, MAT.wicker, { t: 'post' });
  for (const def of hill.fixed) G.pieces.push(buildPiece(Object.assign({}, def), false));
  hs.tools = hs.tools.filter(d => TOOL[d.t]);
  for (const def of hs.tools) { const p = buildPiece({ t: def.t, x: def.x, y: def.y, a: def.a || 0 }, true); p.def = def; G.tools.push(p); }
  G.four = hill.four && !S.clovers[hill.id] ? { x: hill.four[0], y: hill.four[1] } : null;
  syncShakers();
  G.hand.next = rollKind(); G.hand.cd = 0;
}
function syncShakers() {
  const hill = G.hill, hs = G.hs, n = 1 + upLvl('shakers'), b0 = hill.bough[0], b1 = hill.bough[1];
  while (hs.shakers.length < n) {            // a new shaker sits wherever on the bough is furthest from the others
    let bx = b0, bd = -1;
    for (let k = 0; k <= 8; k++) { const x = b0 + (b1 - b0) * k / 8; let d = 9; for (const o of hs.shakers) d = Math.min(d, Math.abs(o - x)); if (d > bd) { bd = d; bx = x; } }
    hs.shakers.push(+bx.toFixed(3));
  }
  hs.shakers.length = n;
  const old = G.shakers; G.shakers = [];
  for (let i = 0; i < n; i++) {
    hs.shakers[i] = Math.max(b0, Math.min(b1, hs.shakers[i]));
    G.shakers.push(old[i] && old[i].hill === hill ? old[i] : { i, hill, x: hs.shakers[i], t: shakeInterval() * (0.35 + 0.65 * i / n), next: rollKind(), shake: 0 });
    G.shakers[i].x = hs.shakers[i];
  }
}
function moveShaker(s, x) { const b = G.hill.bough; s.x = G.hs.shakers[s.i] = Math.max(b[0], Math.min(b[1], x)); }

function barEnds(p, len) { const c = Math.cos(p.a || 0) * len / 2, s = Math.sin(p.a || 0) * len / 2; return [p.x - c, p.y - s, p.x + c, p.y + s]; }
function buildPiece(p, isTool) {
  const W = G.W; p.tool = isTool; p.sh = []; p.rotor = null; p.zone = null;
  const T = TOOL[p.t];
  switch (p.t) {
    case 'stake': p.r = 0.012; p.sh.push(physAddCircle(W, p.x, p.y, p.r, MAT.wood, p)); break;
    case 'clover': p.r = 0.017; p.wilt = 0; p.sh.push(physAddCircle(W, p.x, p.y, p.r, MAT.leaf, p)); break;
    case 'cap': p.r = 0.038; p.sh.push(physAddCircle(W, p.x, p.y, p.r, MAT.cap, p)); break;
    case 'beam': p.sh.push(physAddCapsule(W, p.x1, p.y1, p.x2, p.y2, p.r, MAT[p.mat], p)); break;
    case 'plank': case 'moss': case 'ice': { const e = barEnds(p, T.len); p.r = T.r; p.len = T.len; p.sh.push(physAddCapsule(W, e[0], e[1], e[2], e[3], T.r, MAT[T.mat], p)); break; }
    case 'seesaw': {
      const L = TOOL.seesaw.len, m = 0.2; p.len = L; p.r = TOOL.seesaw.r;
      const R = p.rotor = physAddRotor(W, { x: p.x, y: p.y, a: 0, I: rodInertia(m, L, 0), k: 0.03, c: 0.0015, fr: 0.002, lo: -0.5, hi: 0.5, ref: p });
      physRotorCapsule(W, R, -L / 2, 0, L / 2, 0, p.r, MAT.wood, p);
      break;
    }
    case 'trap': {
      // a sprung door on a hinge. The spring holds it shut with p.hold N m to spare over the door's own weight
      const L = p.len, m = p.m || 0.3, d = p.dir || 1, rest = d * (p.tilt || 0), k = 0.4, pre = (p.hold || 0.9) + m * PHYS.G * L / 2;
      const R = p.rotor = physAddRotor(W, { x: p.x, y: p.y, a: rest, I: m * L * L / 3, m, cx: d * L / 2, cy: 0, k, a0: rest - d * pre / k, c: 0.006, fr: 0.004,
        lo: d > 0 ? rest : rest - 1.25, hi: d > 0 ? rest + 1.25 : rest, ref: p });
      p.r = 0.009; physRotorCapsule(W, R, 0, 0, d * L, 0, p.r, MAT.wood, p);
      break;
    }
    case 'pin': {
      const L = TOOL.pin.len, mv = 0.025; p.len = L; p.r = TOOL.pin.r;
      const R = p.rotor = physAddRotor(W, { x: p.x, y: p.y, a: p.a || 0.4, I: 4 * mv * L * L / 3, c: 0.00002, fr: 0.0006, ref: p });
      for (let i = 0; i < 4; i++) physRotorCapsule(W, R, 0, 0, L * Math.cos(i * Math.PI / 2), L * Math.sin(i * Math.PI / 2), p.r, MAT.wood, p);
      break;
    }
    case 'wheel': {
      const L = p.len || 0.1, n = p.n || 4; p.r = 0.008;
      const R = p.rotor = physAddRotor(W, { x: p.x, y: p.y, drive: p.w, ref: p });
      physRotorCapsule(W, R, 0, 0, 0, 0, 0.022, MAT.wood, p);
      for (let i = 0; i < n; i++) physRotorCapsule(W, R, 0.02 * Math.cos(i * 2 * Math.PI / n), 0.02 * Math.sin(i * 2 * Math.PI / n), L * Math.cos(i * 2 * Math.PI / n), L * Math.sin(i * 2 * Math.PI / n), p.r, MAT.wood, p);
      break;
    }
    case 'fan': {
      p.r = TOOL.fan.r; p.sh.push(physAddCircle(W, p.x, p.y, p.r, MAT.wood, p));
      p.zone = { type: 'jet', x: 0, y: 0, dx: 1, dy: 0, len: TOOL.fan.len, hw: 0.075, u: 9 }; W.zones.push(p.zone); fanAim(p);
      break;
    }
    case 'water': p.zone = { type: 'water', x0: p.x0, x1: p.x1, y0: p.y0, yb0: p.yb0, yb1: p.yb1, ux: p.ux || 0, layer: p.layer || 0 }; W.zones.push(p.zone); break;
  }
  return p;
}
function fanAim(p) { const z = p.zone, c = Math.cos(p.a || 0), s = Math.sin(p.a || 0); z.dx = c; z.dy = s; z.x = p.x + c * (p.r + 0.005); z.y = p.y + s * (p.r + 0.005); }

// ---------------------------------------------------------------- the toolbox
// a tool stays on the hill: a plank may butt up against the frame but not poke through it
function toolClamp(type, x, y, a) {
  const T = TOOL[type], hx = T.kind === 'bar' || T.kind === 'seesaw' ? Math.abs(Math.cos(a || 0)) * T.len / 2 - 0.012 : T.kind === 'pin' ? T.len : T.r;
  return [Math.max(hx, Math.min(BOARD.w - hx, x)), Math.max(BOARD.top, Math.min(BOARD.bot, y))];
}
function toolPlace(type, x, y, a) {
  if (!TOOL[type] || toolCount(type) >= toolAllow(G.hill, type)) return null;
  const q = toolClamp(type, x, y, a), def = { t: type, x: q[0], y: q[1], a: a || 0 };
  const p = buildPiece({ t: type, x: def.x, y: def.y, a: def.a }, true); p.def = def;
  G.hs.tools.push(def); G.tools.push(p);
  return p;
}
function toolMove(p, x, y, a) {
  if (a != null) p.a = p.def.a = a;
  const q = toolClamp(p.t, x, y, p.a); p.x = p.def.x = q[0]; p.y = p.def.y = q[1];
  const T = TOOL[p.t];
  if (T.kind === 'bar') { const e = barEnds(p, T.len), s = p.sh[0]; s.x1 = e[0]; s.y1 = e[1]; s.x2 = e[2]; s.y2 = e[3]; G.W.dirty = true; }
  else if (p.rotor) { p.rotor.x = p.x; p.rotor.y = p.y; physRotorPose(p.rotor); }
  else { const s = p.sh[0]; s.x1 = s.x2 = p.x; s.y1 = s.y2 = p.y; G.W.dirty = true; if (p.zone) fanAim(p); }
}
function toolRemove(p) {
  for (const s of p.sh) physRemoveShape(G.W, s);
  if (p.rotor) physRemoveRotor(G.W, p.rotor);
  if (p.zone) { const i = G.W.zones.indexOf(p.zone); if (i >= 0) G.W.zones.splice(i, 1); }
  let i = G.tools.indexOf(p); if (i >= 0) G.tools.splice(i, 1);
  i = G.hs.tools.indexOf(p.def); if (i >= 0) G.hs.tools.splice(i, 1);
}
function toolsClear() { for (const p of G.tools.slice()) toolRemove(p); }

// ---------------------------------------------------------------- fruit
function rollKind() { const mix = G.hill.mix; let tot = 0; for (const m of mix) tot += m[1]; let u = G.rnd() * tot; for (const m of mix) { u -= m[1]; if (u < 0) return m[0]; } return mix[0][0]; }
function spawnFruit(kind, x, goldBoost) {
  const P = PROD[kind], gold = G.rnd() < Math.min(0.6, goldChance(luck()) * (goldBoost || 1));
  // no two fruit leave the twig quite alike: a few millimetres, a slight swing, a little turn
  const f = { kind, gold, age: 0, sq: 0, b: null };
  f.b = physAddBall(G.W, { x: x + (G.rnd() - 0.5) * 0.006, y: BOARD.dropY, r: P.r, rho: P.rho, e: P.e, k: P.k, mu: P.mu, crr: P.crr, cd: P.cd, off: P.off, inertia: P.inertia,
    vx: (G.rnd() - 0.5) * 0.08, vy: 0, a: (G.rnd() - 0.5) * 1.2, w: (G.rnd() - 0.5) * 3, ref: f });
  G.fruits.push(f); S.stats.fruit++; if (gold) S.stats.gold++;
  G.ev.push({ t: 'drop', x, kind, gold });
  return f;
}
function tapBough(x) {
  if (G.hand.cd > 0 || G.fruits.length >= RULES.maxFruit) return false;
  const b = G.hill.bough; x = Math.max(b[0], Math.min(b[1], x));
  spawnFruit(G.hand.next, x); G.hand.cd = RULES.handCool; G.hand.next = rollKind(); G.hand.x = x; G.hand.shake = 1;
  return true;
}
function removeFruit(f) { physRemoveBall(G.W, f.b); const i = G.fruits.indexOf(f); if (i >= 0) G.fruits.splice(i, 1); }

function collect(f, bk) {
  const P = PROD[f.kind], hill = G.hill, hs = G.hs, right = bk.want === f.kind;
  let mult = bk.want ? (right ? RULES.wantMult : RULES.wrongMult) : 1, dip = 0;
  if (bk.dip) { dip = dipDraw(luck(), G.rnd()); mult = dip; }
  if (f.gold) mult *= RULES.goldMult;
  const coins = Math.max(1, Math.round(P.val * valueMult() * mult));
  S.coins += coins; S.stats.earned += coins; G.rateAcc += coins; bk.pop = 1;
  if (right) for (let i = 0; i < hill.goal.length; i++) if (hill.goal[i].b === bk.idx) hs.got[i] += f.gold ? 2 : 1;
  G.ev.push({ t: 'coin', x: f.b.x, y: BOARD.rim, n: coins, right, wrong: !!bk.want && !right, dip, gold: f.gold, bk: bk.idx, kind: f.kind });
  if (right) checkGoal();
}
function checkGoal() {
  const hill = G.hill, hs = G.hs;
  for (let i = 0; i < hill.goal.length; i++) if (hs.got[i] < goalNeed(hill, hs, i)) return;
  const reward = goalReward(hill, hs), first = hs.tier === 0;
  S.coins += reward; S.stats.earned += reward; S.stats.orders++;
  hs.tier++; hs.done++; hs.got = hill.goal.map(() => 0);
  if (first) S.best = Math.min(HILLS.length - 1, Math.max(S.best, hill.idx + 1));
  G.ev.push({ t: 'done', reward, first, last: hill.idx === HILLS.length - 1 });
}
function cloverHit(p, x, y) {
  p.wilt = 5; S.coins += 1; S.stats.earned += 1; S.bell++;
  G.ev.push({ t: 'clover', x: p.x, y: p.y });
  if (S.bell >= RULES.bellNeed) { S.bell = 0; S.stats.windfalls++; G.wf = { left: windfallSize(), t: 0.5 }; G.ev.push({ t: 'windfall', n: G.wf.left }); }
}
function windAt(t, hill) {
  const w = hill.wind || [0, 0];
  const n = 0.55 * Math.sin(t * 0.31 + 1.3) + 0.3 * Math.sin(t * 0.83) + 0.22 * Math.sin(t * 2.1 + 2) + 0.12 * Math.sin(t * 4.7 + 0.5);
  return w[0] + w[1] * n;
}

// ---------------------------------------------------------------- a frame
function simUpdate(dt, maxSteps) {
  const W = G.W, hill = G.hill; G.t += dt; S.time += dt;
  G.wind = W.windX = windAt(S.time, hill);
  const room = G.fruits.length < RULES.maxFruit;
  for (const s of G.shakers) {
    if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 3);
    if (!room) continue;
    s.t -= dt;
    if (s.t <= 0) { spawnFruit(s.next, s.x); s.next = rollKind(); s.t += shakeInterval(); s.shake = 1; }
  }
  if (G.hand.cd > 0) G.hand.cd -= dt;
  if (G.hand.shake > 0) G.hand.shake = Math.max(0, G.hand.shake - dt * 3);
  if (G.wf) {
    G.wf.t -= dt;
    while (G.wf.t <= 0 && G.wf.left > 0) { spawnFruit(rollKind(), hill.bough[0] + G.rnd() * (hill.bough[1] - hill.bough[0]), 3); G.wf.left--; G.wf.t += 0.14; }
    if (G.wf.left <= 0) G.wf = null;
  }
  for (const p of G.pieces) if (p.wilt > 0) p.wilt -= dt;
  for (const b of G.baskets) if (b.pop > 0) b.pop = Math.max(0, b.pop - dt * 4);

  physAdvance(W, dt, maxSteps || 40);

  for (const h of W.hits) {
    const f = h.b.ref, ref = h.s ? h.s.ref : null;
    if (f) f.sq = Math.min(1, Math.max(f.sq, h.v * 0.18));
    if (h.o && h.o.ref) h.o.ref.sq = Math.min(1, Math.max(h.o.ref.sq, h.v * 0.18));
    if (ref && ref.t === 'clover' && ref.wilt <= 0) cloverHit(ref, h.x, h.y);
    if (ref && ref.t === 'cap') ref.pop = 1;
    if (G.ev.length < 60) G.ev.push({ t: 'hit', x: h.x, y: h.y, v: h.v, j: h.j, m: h.o ? 'fruit' : h.s.mat.id, kind: f ? f.kind : null });
  }
  W.hits.length = 0;

  for (let i = G.fruits.length - 1; i >= 0; i--) {
    const f = G.fruits[i], b = f.b; f.age += dt; if (f.sq > 0) f.sq = Math.max(0, f.sq - dt * 5);
    if (b.splash > 0) { if (b.splash > 0.4) G.ev.push({ t: 'splash', x: b.x, y: b.y, v: b.splash }); b.splash = 0; }
    if (G.four && (b.sx - G.four.x) * (b.sx - G.four.x) + (b.sy - G.four.y) * (b.sy - G.four.y) < (b.r + 0.03) * (b.r + 0.03)) {
      S.clovers[hill.id] = true; G.ev.push({ t: 'four', x: G.four.x, y: G.four.y }); G.four = null;
    }
    if (b.y > BOARD.sink) {
      let bk = null; for (const q of G.baskets) if (b.x >= q.x0 && b.x < q.x1) { bk = q; break; }
      if (bk) collect(f, bk); else { S.stats.lost++; G.ev.push({ t: 'lost', x: b.x, y: b.y }); }
      removeFruit(f);
    } else if (b.rest > RULES.stuckAfter || f.age > 60 || b.x < -0.2 || b.x > 1.4 || b.y > 2) {
      S.stats.lost++; G.ev.push({ t: 'stuck', x: b.x, y: b.y, kind: f.kind }); removeFruit(f);
    }
  }
  G.rateT += dt;
  if (G.rateT >= 10) { const hs = G.hs; hs.rate = hs.rate ? hs.rate * 0.7 + G.rateAcc / G.rateT * 0.3 : G.rateAcc / G.rateT; G.rateAcc = 0; G.rateT = 0; }
}

// ---------------------------------------------------------------- the Shed
function upCost(k) { return UPG[k].cost(upLvl(k)); }
function canBuy(k) { return upLvl(k) < UPG[k].max && S.coins >= upCost(k); }
function buy(k) {
  if (!canBuy(k)) return false;
  S.coins -= upCost(k); S.up[k] = upLvl(k) + 1;
  if (k === 'shakers') syncShakers();
  G.ev.push({ t: 'buy', k });
  return true;
}

// ---------------------------------------------------------------- saving
function saveGame() {
  S.last = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { }        // no storage (private mode, a sandboxed frame, node): play on unsaved
}
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
function loadGame() {
  let raw = null; try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { }
  if (!raw) return false;
  let d; try { d = JSON.parse(raw); } catch (e) { return false; }
  if (!d || d.v !== 1) return false;
  S = Object.assign(freshState(), d); S.stats = Object.assign(freshState().stats, d.stats || {});
  S.hill = Math.max(0, Math.min(HILLS.length - 1, S.hill | 0)); S.best = Math.max(S.hill, Math.min(HILLS.length - 1, S.best | 0));
  G.rnd = Math.random;
  enterHill(S.hill);
  // the Minifolk carried on while you were away, at half the pace this hill was making
  const away = Math.min(RULES.awayCap, (Date.now() - (S.last || Date.now())) / 1000), rate = G.hs.rate || 0;
  G.away = null;
  if (away > 90 && rate > 0) { const coins = Math.floor(away * rate * RULES.awayRate); if (coins > 0) { S.coins += coins; S.stats.earned += coins; G.away = { coins, secs: away }; } }
  return true;
}
function wipeSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
;(typeof window !== 'undefined' ? window : globalThis).__stage = ((typeof window !== 'undefined' ? window : globalThis).__stage || []).concat('sim.js loaded');
