// Minifolk Windfall — the physics. Everything here is in SI units: metres, kilograms, seconds, radians, with y
// pointing down the hill. Produce is a rigid sphere with a real mass and moment of inertia; planks, stakes and caps are
// fixed circles and capsules; see-saws, trapdoors, pinwheels and mill wheels are bodies that turn about a pivot.
//
// Each step of 1/480 s:
//   1. forces: gravity, buoyancy, quadratic drag against the moving air or water, Magnus lift, added mass in water
//   2. contacts are found a little before they touch, so nothing fast passes through anything thin
//   3. bounces, one pair at a time at the moment each pair meets: restitution from the speed of approach, softened
//      by whichever of the two gives more, and friction limited by the blow
//   4. sequential impulses for what is left leaning or resting: no pushing through, Coulomb friction, rolling resistance
//   5. positions move on by the average of the old and new velocity, which is exact under gravity
// Touches nothing on the page, so it runs headless (see dev/phys-test.js, which checks it against textbook answers).
'use strict';

const PHYS = {
  G: 9.80665,            // standard gravity, m/s^2
  RHO_AIR: 1.204,        // air at 20 C, kg/m^3
  RHO_WATER: 998.2,      // water at 20 C, kg/m^3
  H: 1 / 480,            // step, s
  ITERS: 6,              // solver passes per step
  REST_V: 0.10,          // approach slower than this (m/s) does not bounce
  SLOP: 0.0003,          // overlap that is left alone, m
  YIELD_V: 2.0,          // above this approach speed fruit bruises: restitution falls as v^(-1/4) (Johnson, Contact Mechanics)
  CELL: 0.1,             // broadphase cell, m
  MAX_R: 0.09,           // largest ball the grid allows for, m
};

function physWorld(w, h) {
  return {
    w, h, t: 0, steps: 0, g: PHYS.G, rhoAir: PHYS.RHO_AIR, windX: 0, windY: 0, plastic: true,
    balls: [], fixed: [], rotors: [], zones: [], grid: null, gw: 0, gh: 0, dirty: true,
    wn: new Map(), wt: new Map(), wn2: new Map(), wt2: new Map(),
    cons: [], nCon: 0, hits: [], nextId: 1, acc: 0, alpha: 1,
  };
}

// ---------------------------------------------------------------- building
// o: { x, y, r, rho | m, e, k, mu, crr, cd, inertia, off, vx, vy, a, w, ref }
//   e    restitution against something rigid, at gentle speeds
//   k    stiffness (relative): in a bounce the softer of the two does most of the squashing, and so most of the losing
//   mu   friction; a pair uses the geometric mean
//   crr  rolling resistance, as a fraction of the radius
//   cd   drag coefficient (0.47 for a smooth sphere)
//   inertia  I / (m r^2): 0.4 for a solid sphere, more for a hollow one
//   off  how far the centre of mass sits from the middle of the ball (a pear is bottom-heavy), m
function physAddBall(W, o) {
  const r = o.r, vol = 4 / 3 * Math.PI * r * r * r, m = o.m != null ? o.m : o.rho * vol, off = o.off || 0;
  const I = Math.max(0.1, (o.inertia != null ? o.inertia : 0.4)) * m * r * r - m * off * off;
  const b = {
    id: W.nextId++, x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, a: o.a || 0, w: o.w || 0, r, m, im: 1 / m, I, iI: 1 / I,
    e: o.e != null ? o.e : 0.4, k: o.k || 5, mu: o.mu != null ? o.mu : 0.45, crr: o.crr != null ? o.crr : 0.01, cd: o.cd != null ? o.cd : 0.47,
    vol, area: Math.PI * r * r, off, sx: o.x, sy: o.y, px: o.x, py: o.y, pa: o.a || 0, dvx: 0, dvy: 0, vx0: 0, vy0: 0, touch: false, ex: 0, ey: 0, tImp: 0, splash: 0,
    rest: 0, sub: 0, hitT: 0, ref: o.ref || null, dead: false,
  };
  physBallShape(b); b.x += b.x - b.sx; b.y += b.y - b.sy; physBallShape(b); b.px = b.x; b.py = b.y;   // o.x, o.y place the middle of the ball
  W.balls.push(b);
  return b;
}
function physBallShape(b) { if (b.off) { b.sx = b.x + Math.sin(b.a) * b.off; b.sy = b.y - Math.cos(b.a) * b.off; } else { b.sx = b.x; b.sy = b.y; } }
function physRemoveBall(W, b) { const i = W.balls.indexOf(b); if (i >= 0) W.balls.splice(i, 1); b.dead = true; }

function physShape(W, kind, x1, y1, x2, y2, r, mat, ref) {
  return { id: W.nextId++, kind, x1, y1, x2, y2, r, e: mat.e, k: mat.k, mu: mat.mu, mat, ref: ref || null, rotor: null, lx1: 0, ly1: 0, lx2: 0, ly2: 0, off: false };
}
function physAddCircle(W, x, y, r, mat, ref) { const s = physShape(W, 0, x, y, x, y, r, mat, ref); W.fixed.push(s); W.dirty = true; return s; }
function physAddCapsule(W, x1, y1, x2, y2, r, mat, ref) { const s = physShape(W, 1, x1, y1, x2, y2, r, mat, ref); W.fixed.push(s); W.dirty = true; return s; }
function physRemoveShape(W, s) { const i = W.fixed.indexOf(s); if (i >= 0) { W.fixed.splice(i, 1); W.dirty = true; } }

// A body that only turns about a pivot. o: { x, y, a, I, m, cx, cy, k, a0, c, fr, lo, hi, drive }
//   I     moment of inertia about the pivot, kg m^2 (ignored when driven)
//   m, cx, cy   mass and where its centre sits from the pivot when a = 0: gravity turns it
//   k, a0  a spring that pulls towards the angle a0, N m / rad
//   c      viscous damping, N m s / rad;  fr  dry bearing friction, N m
//   lo, hi stops;  drive  a set speed in rad/s (a mill wheel), which nothing can slow
function physAddRotor(W, o) {
  const R = {
    id: W.nextId++, x: o.x, y: o.y, a: o.a || 0, w: o.drive || 0, pa: o.a || 0, driven: o.drive != null, drive: o.drive || 0,
    I: o.I || 1, iI: o.drive != null ? 0 : 1 / (o.I || 1), m: o.m || 0, cx: o.cx || 0, cy: o.cy || 0,
    k: o.k || 0, a0: o.a0 || 0, c: o.c || 0, fr: o.fr || 0, lo: o.lo != null ? o.lo : -Infinity, hi: o.hi != null ? o.hi : Infinity,
    shapes: [], reach: 0, ref: o.ref || null,
  };
  W.rotors.push(R);
  return R;
}
function physRotorCapsule(W, R, x1, y1, x2, y2, r, mat, ref) {
  const s = physShape(W, x1 === x2 && y1 === y2 ? 0 : 1, 0, 0, 0, 0, r, mat, ref); s.rotor = R; s.lx1 = x1; s.ly1 = y1; s.lx2 = x2; s.ly2 = y2;
  R.shapes.push(s); R.reach = Math.max(R.reach, Math.hypot(x1, y1) + r, Math.hypot(x2, y2) + r); physRotorPose(R);
  return s;
}
function physRemoveRotor(W, R) { const i = W.rotors.indexOf(R); if (i >= 0) W.rotors.splice(i, 1); }
function physRotorPose(R) {
  const c = Math.cos(R.a), s = Math.sin(R.a);
  for (const sh of R.shapes) { sh.x1 = R.x + sh.lx1 * c - sh.ly1 * s; sh.y1 = R.y + sh.lx1 * s + sh.ly1 * c; sh.x2 = R.x + sh.lx2 * c - sh.ly2 * s; sh.y2 = R.y + sh.lx2 * s + sh.ly2 * c; }
}
// a thin rod of mass m and length L whose middle is d from the pivot
function rodInertia(m, L, d) { return m * L * L / 12 + m * d * d; }

function physBuildGrid(W) {
  const cs = PHYS.CELL, gw = W.gw = Math.ceil(W.w / cs) + 4, gh = W.gh = Math.ceil(W.h / cs) + 8, pad = PHYS.MAX_R + 0.03;
  const g = W.grid = new Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = [];
  for (const s of W.fixed) {
    const x0 = Math.min(s.x1, s.x2) - s.r - pad, x1 = Math.max(s.x1, s.x2) + s.r + pad, y0 = Math.min(s.y1, s.y2) - s.r - pad, y1 = Math.max(s.y1, s.y2) + s.r + pad;
    const cx0 = Math.max(0, Math.floor(x0 / cs) + 2), cx1 = Math.min(gw - 1, Math.floor(x1 / cs) + 2), cy0 = Math.max(0, Math.floor(y0 / cs) + 4), cy1 = Math.min(gh - 1, Math.floor(y1 / cs) + 4);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) g[cy * gw + cx].push(s);
  }
  W.dirty = false;
}

// ---------------------------------------------------------------- the air and the water
// Fans and gusts: z = { type: 'jet', x, y, dx, dy, len, hw, u } blows from (x, y) along (dx, dy), fastest down the middle.
// Water: z = { type: 'water', x0, x1, y0 (surface), y1 | yb0, yb1 (bed), ux (current), layer (how deep it runs), rho }
const _air = [0, 0];
function physAirAt(W, x, y) {
  let ux = W.windX, uy = W.windY;
  for (const z of W.zones) {
    if (z.type !== 'jet' || z.off) continue;
    const rx = x - z.x, ry = y - z.y, s = rx * z.dx + ry * z.dy; if (s <= 0 || s >= z.len) continue;
    const t = (ry * z.dx - rx * z.dy) / z.hw; if (t <= -1 || t >= 1) continue;
    const f = z.u * (1 - 0.55 * s / z.len) * (1 - t * t);
    ux += z.dx * f; uy += z.dy * f;
  }
  _air[0] = ux; _air[1] = uy;
  return _air;
}
function physForces(W, b, h) {
  const g = W.g, r = b.r;
  let frac = 0, wux = 0, rhoW = 0;
  for (const z of W.zones) {
    if (z.type !== 'water' || b.sx <= z.x0 || b.sx >= z.x1 || b.sy + r <= z.y0) continue;
    // the bed may slope: yb0 under x0, yb1 under x1
    const bed = z.yb0 != null ? z.yb0 + (z.yb1 - z.yb0) * (b.sx - z.x0) / (z.x1 - z.x0) : z.y1;
    if (b.sy - r >= bed) continue;
    const d = Math.min(2 * r, b.sy + r - z.y0);                  // how deep the bottom of the ball is
    frac = Math.PI * d * d * (3 * r - d) / 3 / b.vol;             // a spherical cap
    rhoW = z.rho || PHYS.RHO_WATER;
    // the current runs along the top (layer deep) and dies away below it
    wux = (z.ux || 0) * (z.layer ? Math.max(0, Math.min(1, 1 - (b.sy - z.y0) / z.layer)) : 1);
    break;
  }
  if (frac > 0 && b.sub === 0) b.splash = Math.hypot(b.vx, b.vy);
  b.sub = frac;
  const dry = 1 - frac, vx0 = b.vx, vy0 = b.vy;
  const u = physAirAt(W, b.sx, b.sy), ax_ = u[0], ay_ = u[1];
  // gravity, less the weight of what it pushes aside; in water it also has to shove water out of its way (added mass, half the displaced)
  let fx = 0, fy = b.m * g - (W.rhoAir * dry + rhoW * frac) * b.vol * g;
  const mEff = b.m + 0.5 * rhoW * frac * b.vol;
  let rvx = b.vx - ax_, rvy = b.vy - ay_, sp = Math.hypot(rvx, rvy);
  if (dry > 0 && sp > 1e-6 && b.w !== 0 && W.rhoAir > 0) {
    // Magnus lift, omega x v, with the lift coefficient of a spinning sphere (Sawicki, Hubbard and Stronge 2003)
    const S = r * Math.abs(b.w) / sp, cl = Math.min(0.5, S <= 0.1 ? 1.5 * S : 0.09 + 0.6 * S), f = 0.5 * W.rhoAir * b.area * dry * cl * sp * (b.w > 0 ? 1 : -1);
    fx += -rvy * f; fy += rvx * f;
  }
  // half the push, then the drag, then the other half: the drag sees the speed in the middle of the step
  b.vx += 0.5 * h * fx / mEff; b.vy += 0.5 * h * fy / mEff;
  // quadratic drag, taken implicitly so it can never overshoot
  if (dry > 0 && W.rhoAir > 0) {
    rvx = b.vx - ax_; rvy = b.vy - ay_; sp = Math.hypot(rvx, rvy);
    const f = 1 / (1 + h * 0.5 * W.rhoAir * b.cd * b.area * dry * sp / mEff);
    b.vx = ax_ + rvx * f; b.vy = ay_ + rvy * f;
  }
  if (frac > 0) {
    rvx = b.vx - wux; rvy = b.vy; sp = Math.hypot(rvx, rvy);
    const f = 1 / (1 + h * 0.5 * rhoW * b.cd * b.area * frac * sp / mEff);
    // bobbing at the surface makes waves, which carry the bobbing away
    const lin = frac < 1 ? 1.2 * rhoW * r * r * Math.sqrt(g * r) : 0, f2 = f / (1 + h * lin / mEff);
    b.vx = wux + rvx * f2; b.vy = rvy * f2;
    b.w /= 1 + h * (0.04 * rhoW * frac * r * r * r * r * r * Math.abs(b.w) + 2e-6) * b.iI;     // water stops a spin quickly
  }
  b.vx += 0.5 * h * fx / mEff; b.vy += 0.5 * h * fy / mEff;
  b.vx0 = vx0; b.vy0 = vy0; b.dvx = b.vx - vx0; b.dvy = b.vy - vy0;
}

// ---------------------------------------------------------------- contacts
// Two materials meeting: each stores energy in proportion to how much it gives (1/k) and hands back e^2 of its share.
function physPairE(ea, ka, eb, kb) { const ca = 1 / ka, cb = 1 / kb; return Math.sqrt((ca * ea * ea + cb * eb * eb) / (ca + cb)); }

function physCon(W, b, o, s, nx, ny, sep) {
  let c = W.cons[W.nCon]; if (!c) c = W.cons[W.nCon] = {};
  W.nCon++;
  c.b = b; c.o = o; c.s = s; c.R = s ? s.rotor : null; c.nx = nx; c.ny = ny; c.sep = sep;
  return c;
}
function physDetect(W, h) {
  W.nCon = 0;
  const B = W.balls, n = B.length, cs = PHYS.CELL, gw = W.gw, gh = W.gh, grid = W.grid;
  for (let i = 0; i < n; i++) {
    const b = B[i], reachB = 0.003 + (Math.abs(b.vx) + Math.abs(b.vy)) * h;
    const cx = Math.min(gw - 1, Math.max(0, Math.floor(b.sx / cs) + 2)), cy = Math.min(gh - 1, Math.max(0, Math.floor(b.sy / cs) + 4));
    const cell = grid[cy * gw + cx];
    for (let k = 0; k < cell.length; k++) { const s = cell[k]; if (!s.off) physBallShapeTest(W, b, s, reachB); }
    for (let k = 0; k < W.rotors.length; k++) {
      const R = W.rotors[k], dx = b.sx - R.x, dy = b.sy - R.y, lim = R.reach + b.r + 0.02;
      if (dx * dx + dy * dy > lim * lim) continue;
      const reach = reachB + Math.abs(R.w) * R.reach * h;
      for (let q = 0; q < R.shapes.length; q++) physBallShapeTest(W, b, R.shapes[q], reach);
    }
  }
  // ball against ball: sweep along x
  for (let i = 1; i < n; i++) { const b = B[i]; let j = i - 1; while (j >= 0 && B[j].sx > b.sx) { B[j + 1] = B[j]; j--; } B[j + 1] = b; }
  for (let i = 0; i < n; i++) {
    const a = B[i];
    for (let j = i + 1; j < n; j++) {
      const b = B[j], dx = b.sx - a.sx; if (dx > a.r + PHYS.MAX_R + 0.06) break;
      const dy = b.sy - a.sy, rr = a.r + b.r, reach = 0.003 + (Math.abs(a.vx - b.vx) + Math.abs(a.vy - b.vy)) * h, lim = rr + reach;
      const d2 = dx * dx + dy * dy; if (d2 >= lim * lim) continue;
      const d = Math.sqrt(d2);
      if (d > 1e-9) physCon(W, b, a, null, dx / d, dy / d, d - rr); else physCon(W, b, a, null, 0, -1, -rr);
    }
  }
}
function physBallShapeTest(W, b, s, reach) {
  let qx = s.x1, qy = s.y1;
  if (s.kind === 1) {
    const ex = s.x2 - s.x1, ey = s.y2 - s.y1, l2 = ex * ex + ey * ey;
    let t = l2 > 0 ? ((b.sx - s.x1) * ex + (b.sy - s.y1) * ey) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    qx = s.x1 + ex * t; qy = s.y1 + ey * t;
  }
  const dx = b.sx - qx, dy = b.sy - qy, rr = b.r + s.r, lim = rr + reach, d2 = dx * dx + dy * dy;
  if (d2 >= lim * lim) return;
  const d = Math.sqrt(d2);
  if (d > 1e-9) physCon(W, b, null, s, dx / d, dy / d, d - rr); else physCon(W, b, null, s, 0, -1, -rr);
}
function physPrepare(W, h) {
  for (let i = 0; i < W.nCon; i++) {
    const c = W.cons[i], b = c.b, o = c.o, s = c.s, R = c.R, nx = c.nx, ny = c.ny;
    const px = b.sx - nx * (b.r + c.sep * 0.5), py = b.sy - ny * (b.r + c.sep * 0.5);
    c.px = px; c.py = py;
    const rax = c.rax = px - b.x, ray = c.ray = py - b.y;
    let rbx = 0, rby = 0, imO = 0, iIO = 0;
    if (o) { rbx = px - o.x; rby = py - o.y; imO = o.im; iIO = o.iI; }
    else if (R) { rbx = px - R.x; rby = py - R.y; iIO = R.iI; }
    c.rbx = rbx; c.rby = rby;
    const can = rax * ny - ray * nx, cbn = rbx * ny - rby * nx, cat = rax * nx + ray * ny, cbt = rbx * nx + rby * ny;   // arm x n, arm x t with t = (-ny, nx)
    c.mn = 1 / (b.im + b.iI * can * can + imO + iIO * cbn * cbn);
    c.mt = 1 / (b.im + b.iI * cat * cat + imO + iIO * cbt * cbt);
    c.mr = 1 / (b.iI + iIO);
    const oe = o || s;
    c.mu = Math.sqrt(b.mu * oe.mu);
    c.arm = b.crr * b.r + (o ? o.crr * o.r : 0);
    // speed of approach after this step's forces, and (vs) as it was when the step began
    let vbx = 0, vby = 0;
    if (o) { vbx = o.vx - o.w * rby; vby = o.vy + o.w * rbx; } else if (R) { vbx = -R.w * rby; vby = R.w * rbx; }
    c.vn0 = (b.vx - b.w * ray - vbx) * nx + (b.vy + b.w * rax - vby) * ny;
    c.dvn = (b.dvx - (o ? o.dvx : 0)) * nx + (b.dvy - (o ? o.dvy : 0)) * ny;
    c.vs = c.vn0 - c.dvn;
    c.key = b.id * 65536 + oe.id;
    c.jn = 0; c.jt = 0; c.jr = 0; c.jb = 0;
  }
}
function physApply(c, jx, jy) {
  const b = c.b, o = c.o, R = c.R;
  b.vx += b.im * jx; b.vy += b.im * jy; b.w += b.iI * (c.rax * jy - c.ray * jx);
  if (o) { o.vx -= o.im * jx; o.vy -= o.im * jy; o.w -= o.iI * (c.rbx * jy - c.rby * jx); }
  else if (R && R.iI > 0) R.w -= R.iI * (c.rbx * jy - c.rby * jx);
}
function physSolve(W, c, target, withRoll) {
  const b = c.b, o = c.o, R = c.R, nx = c.nx, ny = c.ny;
  let vbx = 0, vby = 0;
  if (o) { vbx = o.vx - o.w * c.rby; vby = o.vy + o.w * c.rbx; } else if (R) { vbx = -R.w * c.rby; vby = R.w * c.rbx; }
  let rvx = b.vx - b.w * c.ray - vbx, rvy = b.vy + b.w * c.rax - vby;
  // normal: it may push but never pull
  let dj = -c.mn * (rvx * nx + rvy * ny - target); const j0 = c.jn; c.jn = Math.max(0, j0 + dj); dj = c.jn - j0;
  if (dj !== 0) physApply(c, nx * dj, ny * dj);
  if (c.jn <= 0 && c.jt === 0) return;
  // friction, inside the Coulomb cone
  vbx = 0; vby = 0;
  if (o) { vbx = o.vx - o.w * c.rby; vby = o.vy + o.w * c.rbx; } else if (R) { vbx = -R.w * c.rby; vby = R.w * c.rbx; }
  rvx = b.vx - b.w * c.ray - vbx; rvy = b.vy + b.w * c.rax - vby;
  const mx = c.mu * c.jn, t0 = c.jt; let jt = t0 - c.mt * (-rvx * ny + rvy * nx); jt = jt > mx ? mx : jt < -mx ? -mx : jt; c.jt = jt;
  const dt = jt - t0; if (dt !== 0) physApply(c, -ny * dt, nx * dt);
  // rolling resistance: a torque of (arm x normal force) against the turning
  if (withRoll && c.arm > 0) {
    const wo = o ? o.w : R ? R.w : 0, mr = c.arm * c.jn, r0 = c.jr; let jr = r0 - c.mr * (b.w - wo); jr = jr > mr ? mr : jr < -mr ? -mr : jr; c.jr = jr;
    const dr = jr - r0; if (dr !== 0) { b.w += b.iI * dr; if (o) o.w -= o.iI * dr; else if (R && R.iI > 0) R.w -= R.iI * dr; }
  }
}

// ---------------------------------------------------------------- impacts
// Everything that will meet during this step at more than a crawl bounces, one pair at a time, in passes, until nothing
// is closing any more. A bounce off one thing into another is then a run of separate bounces, as it is in life, and
// each of them keeps momentum and can only lose energy. Returns how many bounces there were.
function physImpacts(W, h) {
  const C = W.cons, nc = W.nCon; let total = 0;
  for (let pass = 0; pass < 12; pass++) {
    let any = 0;
    for (let i = 0; i < nc; i++) {
      const c = C[i], b = c.b, o = c.o, R = c.R, nx = c.nx, ny = c.ny;
      let vbx = 0, vby = 0;
      if (o) { vbx = o.vx - o.w * c.rby; vby = o.vy + o.w * c.rbx; } else if (R) { vbx = -R.w * c.rby; vby = R.w * c.rbx; }
      const rvx = b.vx - b.w * c.ray - vbx, rvy = b.vy + b.w * c.rax - vby, vn = rvx * nx + rvy * ny;
      if (vn > -PHYS.REST_V) continue;
      // where they would be at the end of the step as things stand: no overlap, no bounce (yet)
      const gap = c.sep + 0.5 * h * (c.vs + vn) + (b.ex - (o ? o.ex : 0)) * nx + (b.ey - (o ? o.ey : 0)) * ny;
      if (gap >= 0) continue;
      // so they met this long before the end, and no earlier than either last changed course
      const tb = o ? Math.max(b.tImp, o.tImp) : b.tImp, tc = Math.min(h * 0.999, Math.max(tb, h + gap / -vn));
      // the speed at that moment, without the part of this step's push that comes after it
      const vimp = vn - c.dvn * (1 - tc / h);
      if (vimp > -PHYS.REST_V) continue;
      const oe = o || c.s; let e = physPairE(b.e, b.k, oe.e, oe.k);
      if (W.plastic && -vimp > PHYS.YIELD_V) e *= Math.pow(PHYS.YIELD_V / -vimp, 0.25);
      const jn = -(1 + e) * c.mn * vimp;
      // friction in a bounce: enough to stop the slipping, but no more than mu times the blow
      let jt = -c.mt * (-rvx * ny + rvy * nx); const mx = c.mu * jn; jt = jt > mx ? mx : jt < -mx ? -mx : jt;
      const jx = nx * jn - ny * jt, jy = ny * jn + nx * jt, k = 0.5 * h - tc;
      physApply(c, jx, jy);
      // the new velocity only acts for the rest of the step
      b.ex += b.im * jx * k; b.ey += b.im * jy * k; b.tImp = tc;
      if (o) { o.ex -= o.im * jx * k; o.ey -= o.im * jy * k; o.tImp = tc; }
      if (-vimp > 0.3 && W.hits.length < 96) W.hits.push({ b, o, s: c.s, j: jn, v: -vimp, x: c.px, y: c.py });
      any++;
    }
    total += any;
    if (!any) break;
  }
  return total;
}

// ---------------------------------------------------------------- one step
function physStep(W) {
  const h = PHYS.H, B = W.balls, n = B.length;
  if (W.dirty) physBuildGrid(W);
  for (let i = 0; i < n; i++) { const b = B[i]; b.px = b.x; b.py = b.y; b.pa = b.a; physForces(W, b, h); b.touch = false; b.ex = 0; b.ey = 0; b.tImp = 0; }
  for (const R of W.rotors) {
    R.pa = R.a;
    if (R.driven) { R.w = R.drive; continue; }
    let tq = -R.k * (R.a - R.a0) - R.c * R.w;
    if (R.m) tq += (R.cx * Math.cos(R.a) - R.cy * Math.sin(R.a)) * R.m * W.g;
    R.w += h * tq * R.iI;
    const df = R.fr * h * R.iI; R.w = Math.abs(R.w) <= df ? 0 : R.w - (R.w > 0 ? df : -df);
  }
  physDetect(W, h);
  physPrepare(W, h);
  physImpacts(W, h);
  // what is left is leaning, resting, rolling and sliding
  const C = W.cons, nc = W.nCon;
  for (let i = 0; i < nc; i++) {
    // the slowest it may be closing at the end of the step and still not overlap, given how it moved during it
    const c = C[i], o = c.o;
    c.bias = Math.min(0, -2 * (c.sep + (c.b.ex - (o ? o.ex : 0)) * c.nx + (c.b.ey - (o ? o.ey : 0)) * c.ny) / h - c.vs);
    if (c.sep > 0.0015) continue;
    const jn = W.wn.get(c.key); if (!jn) continue;
    c.jn = jn * 0.9; c.jt = (W.wt.get(c.key) || 0) * 0.9;
    physApply(c, c.nx * c.jn - c.ny * c.jt, c.ny * c.jn + c.nx * c.jt);
  }
  for (let it = 0; it < PHYS.ITERS; it++) {
    for (let i = 0; i < nc; i++) physSolve(W, C[i], C[i].bias, true);
    for (const R of W.rotors) if (!R.driven && ((R.a >= R.hi && R.w > 0) || (R.a <= R.lo && R.w < 0))) R.w = 0;
  }
  const wn = W.wn2, wt = W.wt2; wn.clear(); wt.clear();
  for (let i = 0; i < nc; i++) { const c = C[i]; if (c.jn > 0) { wn.set(c.key, c.jn); wt.set(c.key, c.jt); c.b.touch = true; if (c.o) c.o.touch = true; } }
  W.wn2 = W.wn; W.wt2 = W.wt; W.wn = wn; W.wt = wt;
  // move: the average of the speed at the start and the end of the step, which is exact under a steady force,
  // put right for each bounce by how late in the step it came
  for (let i = 0; i < n; i++) {
    const b = B[i];
    b.x += 0.5 * (b.vx0 + b.vx) * h + b.ex; b.y += 0.5 * (b.vy0 + b.vy) * h + b.ey;
    b.a += b.w * h; physBallShape(b);
  }
  for (const R of W.rotors) {
    R.a += R.w * h;
    if (R.a > R.hi) { R.a = R.hi; if (R.w > 0) R.w = 0; } else if (R.a < R.lo) { R.a = R.lo; if (R.w < 0) R.w = 0; }
    physRotorPose(R);
  }
  // anything still overlapping is moved apart, without touching its velocity
  for (let i = 0; i < nc; i++) {
    const c = C[i], b = c.b, o = c.o, s = c.s;
    if (c.sep > 0.004) continue;
    let dx, dy, rr;
    if (o) { dx = b.sx - o.sx; dy = b.sy - o.sy; rr = b.r + o.r; }
    else {
      let qx = s.x1, qy = s.y1;
      if (s.kind === 1) { const ex = s.x2 - s.x1, ey = s.y2 - s.y1, l2 = ex * ex + ey * ey; let t = l2 > 0 ? ((b.sx - s.x1) * ex + (b.sy - s.y1) * ey) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; qx = s.x1 + ex * t; qy = s.y1 + ey * t; }
      dx = b.sx - qx; dy = b.sy - qy; rr = b.r + s.r;
    }
    const d = Math.hypot(dx, dy), pen = rr - d - PHYS.SLOP; if (pen <= 0 || d < 1e-9) continue;
    const mv = Math.min(pen * 0.6, 0.004), ux = dx / d, uy = dy / d;
    if (o) { const fa = b.im / (b.im + o.im); b.x += ux * mv * fa; b.y += uy * mv * fa; o.x -= ux * mv * (1 - fa); o.y -= uy * mv * (1 - fa); physBallShape(o); }
    else { b.x += ux * mv; b.y += uy * mv; }
    physBallShape(b);
  }
  for (let i = 0; i < n; i++) { const b = B[i]; if (b.touch && b.vx * b.vx + b.vy * b.vy < 0.0009 && Math.abs(b.w * b.r) < 0.03) b.rest += h; else b.rest = 0; }
  W.t += h; W.steps++;
}
// Advance by a frame's worth of time in whole steps; W.alpha says how far the picture is between the last two.
function physAdvance(W, dt, maxSteps) {
  W.acc += dt; let k = 0; const h = PHYS.H, lim = maxSteps || 40;
  while (W.acc >= h && k < lim) { physStep(W); W.acc -= h; k++; }
  if (k >= lim && W.acc > h) W.acc = 0;
  W.alpha = W.acc / h;
  return k;
}

// kinetic + potential energy of everything that moves, J (for the tests)
function physEnergy(W) {
  let E = 0;
  for (const b of W.balls) E += 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy) + 0.5 * b.I * b.w * b.w - b.m * W.g * b.y;
  for (const R of W.rotors) if (!R.driven) E += 0.5 * R.I * R.w * R.w + 0.5 * R.k * (R.a - R.a0) * (R.a - R.a0) - R.m * W.g * (R.cx * Math.sin(R.a) + R.cy * Math.cos(R.a));
  return E;
}
;(typeof window !== 'undefined' ? window : globalThis).__stage = ((typeof window !== 'undefined' ? window : globalThis).__stage || []).concat('phys.js loaded');
