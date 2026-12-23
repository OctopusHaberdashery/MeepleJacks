// Checks the physics against answers that can be worked out on paper.   node dev/phys-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'phys.js'), 'utf8'), { filename: 'phys.js' });

let fails = 0;
const RIGID = { e: 1, k: 1e9, mu: 0.5 };
function check(name, got, want, tolPct) {
  const err = want === 0 ? Math.abs(got) : Math.abs(got - want) / Math.abs(want) * 100, ok = err <= tolPct;
  if (!ok) fails++;
  console.log((ok ? '  ok   ' : '  FAIL ') + name.padEnd(58) + ' got ' + got.toPrecision(6).padStart(12) + '   want ' + want.toPrecision(6).padStart(12) + '   off by ' + err.toFixed(3) + (want === 0 ? '' : '%'));
}
function ok(name, cond, note) { if (!cond) fails++; console.log((cond ? '  ok   ' : '  FAIL ') + name.padEnd(58) + ' ' + (note || '')); }
function world(air) { const W = physWorld(4, 4); if (!air) W.rhoAir = 0; W.plastic = false; return W; }
function run(W, t) { const n = Math.round(t / PHYS.H); for (let i = 0; i < n; i++) physStep(W); }
const g = PHYS.G;

console.log('Free flight');
{
  const W = world(false), b = physAddBall(W, { x: 1, y: 0, r: 0.037, rho: 830, vx: 1.3, vy: -2 });
  run(W, 0.75); const t = W.t;
  check('thrown ball, height after 0.75 s (m)', b.y, -2 * t + 0.5 * g * t * t, 1e-6);
  check('thrown ball, distance after 0.75 s (m)', b.x - 1, 1.3 * t, 1e-6);
}
{
  const W = world(true), r = 0.024, b = physAddBall(W, { x: 1, y: -400, r, rho: 130, cd: 0.8 });
  run(W, 12);
  const vt = Math.sqrt(2 * (b.m - PHYS.RHO_AIR * b.vol) * g / (PHYS.RHO_AIR * 0.8 * Math.PI * r * r));
  check('lantern berry, terminal speed in still air (m/s)', b.vy, vt, 0.05);
  const W2 = world(true); W2.windX = 4; const c = physAddBall(W2, { x: 1, y: -400, r, rho: 130, cd: 0.8 }); run(W2, 12);
  check('the same in a 4 m/s wind: it drifts at the wind\'s speed', c.vx, 4, 0.05);
}

console.log('Bouncing');
{
  const W = world(false); physAddCapsule(W, -5, 2, 5, 2, 0.01, RIGID);
  const r = 0.037, b = physAddBall(W, { x: 1, y: 2 - 0.01 - r - 1, r, rho: 830, e: 0.6, k: 5, mu: 0, crr: 0 });
  let top = 1e9, fell = false; for (let i = 0; i < 480 * 1.2; i++) { physStep(W); if (b.vy < 0) fell = true; if (fell) top = Math.min(top, b.y); }
  check('dropped 1 m with e = 0.6, rebound height (m)', (2 - 0.01 - r) - top, 0.36, 0.5);
}
{
  const W = world(false); W.g = 0;
  const a = physAddBall(W, { x: 0, y: 1, r: 0.05, m: 0.3, e: 1, mu: 0, crr: 0, vx: 2 }), b = physAddBall(W, { x: 1, y: 1, r: 0.03, m: 0.1, e: 1, mu: 0, crr: 0, vx: -1 });
  run(W, 1);
  check('elastic head-on, heavy ball after (m/s)', a.vx, (0.3 - 0.1) / 0.4 * 2 + 2 * 0.1 / 0.4 * -1, 1e-6);
  check('elastic head-on, light ball after (m/s)', b.vx, 2 * 0.3 / 0.4 * 2 + (0.1 - 0.3) / 0.4 * -1, 1e-6);
  check('momentum kept (kg m/s)', 0.3 * a.vx + 0.1 * b.vx, 0.5, 1e-6);
}
{
  const W = world(false); W.g = 0;
  const a = physAddBall(W, { x: 0, y: 1, r: 0.04, m: 0.2, e: 0.5, k: 5, mu: 0, crr: 0, vx: 3 }), b = physAddBall(W, { x: 1, y: 1.03, r: 0.04, m: 0.5, e: 0.5, k: 5, mu: 0, crr: 0 });
  run(W, 1);
  check('glancing hit with e = 0.5: momentum along x', 0.2 * a.vx + 0.5 * b.vx, 0.6, 1e-6);
  check('glancing hit: momentum along y', 0.2 * a.vy + 0.5 * b.vy, 0, 1e-9);
}

console.log('Friction and spin');
function bounce(mu, e, vx) {
  const W = world(false); W.g = 0; physAddCapsule(W, -5, 2, 5, 2, 0.01, { e: 1, k: 1e9, mu });
  const r = 0.04, b = physAddBall(W, { x: 0, y: 1.9, r, rho: 900, e, mu, crr: 0, vx, vy: 2 });
  run(W, 0.3); return b;
}
{
  const b = bounce(1.2, 0.5, 1);
  check('grippy bounce: a solid ball keeps 5/7 of its sideways speed', b.vx, 5 / 7, 0.01);
  check('grippy bounce: and leaves rolling (surface speed = v)', b.w * b.r, b.vx, 0.01);
  const c = bounce(0.1, 0.5, 2);
  check('slippery bounce: sideways loss is mu (1 + e) vn', 2 - c.vx, 0.1 * 1.5 * 2, 0.01);
  check('slippery bounce: spin picked up is 5/2 of that / r', c.w * c.r, 2.5 * 0.1 * 1.5 * 2, 0.01);
}
function incline(deg, mu, inertia, t) {
  const W = world(false), th = deg * Math.PI / 180, L = 6, cx = Math.cos(th), sy = Math.sin(th), pr = 0.01, r = 0.04;
  physAddCapsule(W, 0, 0, L * cx, L * sy, pr, { e: 0, k: 1e9, mu });
  const b = physAddBall(W, { x: 0.2 * cx + sy * (r + pr), y: 0.2 * sy - cx * (r + pr), r, rho: 900, e: 0, mu, crr: 0, inertia });
  const x0 = b.x, y0 = b.y; run(W, t);
  return { b, d: Math.hypot(b.x - x0, b.y - y0), th };
}
{
  let q = incline(20, 0.8, 0.4, 1.2);
  check('solid ball rolling down 20 deg: distance = 5/14 g sin(th) t^2', q.d, 0.5 * (5 / 7) * g * Math.sin(q.th) * 1.2 * 1.2, 0.2);
  check('  ...without slipping', q.b.w * q.b.r, Math.hypot(q.b.vx, q.b.vy), 0.2);
  q = incline(20, 0.8, 0.62, 1.2);
  check('hollow ball (I = 0.62 m r^2) is slower: g sin(th) / 1.62', q.d, 0.5 * g * Math.sin(q.th) / 1.62 * 1.2 * 1.2, 0.2);
  q = incline(40, 0.1, 0.4, 0.9);
  check('steep and slippery, it slides: g (sin - mu cos)', q.d, 0.5 * g * (Math.sin(q.th) - 0.1 * Math.cos(q.th)) * 0.81, 0.2);
  check('  ...and spins up at 5/2 mu g cos(th) / r', q.b.w, 2.5 * 0.1 * g * Math.cos(q.th) / 0.04 * 0.9, 0.2);
  q = incline(3, 0.8, 0.4, 3);
  ok('a ball on a 3 deg slope still rolls (no false sticking)', q.d > 0.5 * 0.5 * (5 / 7) * g * Math.sin(q.th) * 9, 'rolled ' + q.d.toFixed(3) + ' m');
}
{
  // rolling resistance: on the flat, a rolling ball slows at (5/7) crr g
  const W = world(false); physAddCapsule(W, -9, 2, 9, 2, 0.01, { e: 0, k: 1e9, mu: 0.8 });
  const r = 0.04, b = physAddBall(W, { x: 0, y: 2 - 0.01 - r, r, rho: 900, e: 0, mu: 0.8, crr: 0.02, vx: 1.5, w: 1.5 / r });
  run(W, 2);
  check('rolling resistance 0.02: speed after 2 s (m/s)', b.vx, 1.5 - (5 / 7) * 0.02 * g * 2, 0.5);
}

console.log('Things that turn');
{
  const W = world(false), m = 0.4, d = 0.15, I = 0.012;
  const R = physAddRotor(W, { x: 1, y: 1, a: 0.08, I, m, cx: 0, cy: d });
  let crossings = 0, tFirst = 0, tLast = 0, prev = R.a;
  for (let i = 0; i < 480 * 20; i++) { physStep(W); if (prev < 0 && R.a >= 0) { if (!crossings) tFirst = W.t; tLast = W.t; crossings++; } prev = R.a; }
  check('pendulum period, 2 pi sqrt(I / m g d) (s)', (tLast - tFirst) / (crossings - 1), 2 * Math.PI * Math.sqrt(I / (m * g * d)) * (1 + 0.08 * 0.08 / 16), 0.05);
}
{
  // a ball dropped on the end of a see-saw: angular momentum about the pivot is kept
  const W = world(false); W.g = 0;
  const I = rodInertia(0.25, 0.4, 0), R = physAddRotor(W, { x: 1, y: 1, I });
  physRotorCapsule(W, R, -0.2, 0, 0.2, 0, 0.008, { e: 0.4, k: 50, mu: 0 });
  const b = physAddBall(W, { x: 1.15, y: 0.8, r: 0.03, m: 0.15, e: 0.4, k: 5, mu: 0, crr: 0, vy: 2 });
  const L0 = (b.x - 1) * b.m * b.vy; run(W, 0.2);
  check('ball onto a see-saw: angular momentum about the pivot', (b.x - 1) * b.m * b.vy - (b.y - 1) * b.m * b.vx + I * R.w, L0, 0.01);
  ok('  ...and the plank is turning', R.w > 0.5, 'w = ' + R.w.toFixed(3) + ' rad/s');
}

console.log('Water');
{
  const W = world(true); W.zones.push({ type: 'water', x0: 0, x1: 4, y0: 2, y1: 4 });
  const r = 0.037, a = physAddBall(W, { x: 1, y: 1.9, r, rho: 830 }), p = physAddBall(W, { x: 2, y: 1.9, r: 0.036, rho: 1030 });
  run(W, 12);
  // floats where the cap under water weighs what the apple does
  let lo = 0, hi = 2 * r; for (let i = 0; i < 60; i++) { const d = (lo + hi) / 2; if (PHYS.RHO_WATER * Math.PI * d * d * (3 * r - d) / 3 > a.m - PHYS.RHO_AIR * (a.vol - Math.PI * d * d * (3 * r - d) / 3)) hi = d; else lo = d; }
  check('an apple floats with this much under water (m)', a.y + r - 2, lo, 0.2);
  ok('  ...and has stopped bobbing', Math.abs(a.vy) < 1e-3, 'vy = ' + a.vy.toExponential(2));
  const vt = Math.sqrt(2 * (p.m - PHYS.RHO_WATER * p.vol) * g / (PHYS.RHO_WATER * 0.47 * p.area));
  const W2 = world(true); W2.zones.push({ type: 'water', x0: 0, x1: 4, y0: -100, y1: 100 }); const q = physAddBall(W2, { x: 1, y: 0, r: 0.036, rho: 1030 }); run(W2, 6);
  check('a pear sinks at its terminal speed (m/s)', q.vy, vt, 0.05);
}

console.log('Energy and safety');
function pegBox(e, mu, seed, crr) {
  const W = world(false), M = { e: 1, k: 1e9, mu };
  physAddCapsule(W, 0, 0, 2, 0, 0.02, M); physAddCapsule(W, 0, 2, 2, 2, 0.02, M); physAddCapsule(W, 0, 0, 0, 2, 0.02, M); physAddCapsule(W, 2, 0, 2, 2, 0.02, M);
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) physAddCircle(W, 0.25 + rnd() * 1.5, 0.6 + rnd() * 1.2, 0.03, M);
  for (let i = 0; i < 12; i++) physAddBall(W, { x: 0.2 + i * 0.14, y: 0.15 + (i % 3) * 0.12, r: 0.025 + rnd() * 0.03, rho: 900, e, k: 5, mu, crr: crr || 0, vx: rnd() * 4 - 2, vy: rnd() * 2 });
  return W;
}
{
  // measured against the energy they have above lying still on the floor
  const W = pegBox(1, 0, 7), E0 = physEnergy(W); let lo = E0, hi = E0, floor = 0; for (const b of W.balls) floor -= b.m * g * (2 - 0.02 - b.r);
  const scale = E0 - floor;
  for (let i = 0; i < 480 * 20; i++) { physStep(W); if (i % 48 === 0) { const E = physEnergy(W); lo = Math.min(lo, E); hi = Math.max(hi, E); } }
  check('12 perfectly bouncy balls among pegs for 20 s: energy drift', (physEnergy(W) - E0) / scale * 100, 0, 0.5);
  ok('  ...never out by more than 0.5% on the way', (hi - lo) / scale < 0.005, 'range ' + ((hi - lo) / scale * 100).toFixed(3) + '%');
}
{
  const W = pegBox(0.45, 0.45, 11, 0.01); let prev = physEnergy(W), worst = 0;
  for (let i = 0; i < 480 * 15; i++) { physStep(W); const E = physEnergy(W); worst = Math.max(worst, E - prev); prev = E; }
  ok('fruit-like balls (e 0.45, mu 0.45): energy only ever falls', worst < 1e-4, 'largest gain in one step ' + worst.toExponential(2) + ' J');
  let maxV = 0, inside = true; for (const b of W.balls) { maxV = Math.max(maxV, Math.hypot(b.vx, b.vy)); if (b.x < 0 || b.x > 2 || b.y < 0 || b.y > 2) inside = false; }
  ok('  ...they all come to rest inside the box', maxV < 0.02 && inside, 'fastest ' + maxV.toFixed(4) + ' m/s');
  let pen = 0; for (const a of W.balls) for (const b of W.balls) if (a !== b) pen = Math.max(pen, a.r + b.r - Math.hypot(a.sx - b.sx, a.sy - b.sy));
  ok('  ...and the pile does not sink into itself', pen < 0.001, 'deepest overlap ' + (pen * 1000).toFixed(3) + ' mm');
}
{
  const W = world(false); W.g = 0; physAddCapsule(W, 0, 2, 4, 2, 0.004, RIGID);
  const b = physAddBall(W, { x: 1, y: 0.5, r: 0.012, rho: 1000, e: 0.5, vy: 30 }); run(W, 0.3);
  ok('a 12 mm ball at 30 m/s does not pass through a 8 mm plank', b.y < 2, 'y = ' + b.y.toFixed(3));
}
{
  const hash = () => { const W = pegBox(0.45, 0.45, 5); run(W, 6); return W.balls.map(b => b.x.toFixed(12) + b.y.toFixed(12)).join(); };
  ok('the same start gives exactly the same ending', hash() === hash());
}
console.log(fails ? '\n' + fails + ' FAILED' : '\nall good');
process.exit(fails ? 1 : 0);
