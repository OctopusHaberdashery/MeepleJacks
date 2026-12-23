// Minifolk Windfall — the picture: the view, the backdrop, the hill and everything moving on it.
// The physics runs in fixed steps; fruit is drawn between its last two positions so it is smooth at any frame rate.
'use strict';

const V = { cv: null, g: null, w: 0, h: 0, dpr: 1, s: 300, ox: 0, oy: 0, land: false, bg: null, fixed: null, t: 0 };
const FX = { p: [], sel: null, flash: 0, banner: null };
const wx = x => V.ox + x * V.s, wy = y => V.oy + y * V.s;
const toWorld = (px, py) => [(px - V.ox) / V.s, (py - V.oy) / V.s];

// insets: how much of each edge the HUD covers, in CSS pixels
function resizeView(ins) {
  const cv = V.cv, w = window.innerWidth, h = window.innerHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
  V.w = w; V.h = h; V.dpr = dpr; V.land = w > h * 1.08;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const aw = w - ins.l - ins.r, ah = h - ins.t - ins.b;
  V.s = Math.max(40, Math.min(aw / (BOARD.w + 0.08), ah / BOARD.h));
  V.ox = ins.l + (aw - BOARD.w * V.s) / 2; V.oy = ins.t + (ah - BOARD.h * V.s) / 2;
  V.ins = ins;
  ART.spr = {};               // every sprite is drawn for one size of screen
  buildBackdrop(); buildFixed();
}
function pen() { return Math.max(1.1, Math.min(2.4, V.s * 0.0052)); }

// ---------------------------------------------------------------- the backdrop: sky, far hills, the hillside and its frame
function buildBackdrop() {
  const c = V.bg = newCanvas(V.cv.width, V.cv.height), g = c.getContext('2d'), w = V.w, h = V.h, s = V.s; g.scale(V.dpr, V.dpr);
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#9fd3ee'); sky.addColorStop(0.45, '#d5eef5'); sky.addColorStop(0.75, '#eaf6d2'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const r = mulberry32(7 + (G.hill ? G.hill.idx : 0) * 13);
  // clouds
  g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 5; i++) { const x = r() * w, y = h * (0.04 + r() * 0.22), k = s * (0.07 + r() * 0.07); g.beginPath(); g.ellipse(x, y, k * 1.6, k * 0.5, 0, 0, TAU); g.ellipse(x - k * 0.7, y + k * 0.12, k, k * 0.38, 0, 0, TAU); g.ellipse(x + k * 0.8, y + k * 0.14, k * 0.9, k * 0.34, 0, 0, TAU); g.fill(); }
  // far hills
  const hill = (y0, amp, col, seed) => { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, y0 + Math.sin(x * 0.006 + seed) * amp + Math.sin(x * 0.017 + seed * 2) * amp * 0.4); g.lineTo(w, h); g.closePath(); g.fillStyle = col; g.fill(); };
  hill(h * 0.5, s * 0.07, '#a9d68a', 1.3); hill(h * 0.62, s * 0.06, '#8cc86a', 4.1); hill(h * 0.76, s * 0.05, '#6fb648', 2.2);
  g.fillStyle = '#5aa335'; g.fillRect(0, h * 0.86, w, h);
  // the hillside the fruit tumbles down
  const x0 = wx(0), x1 = wx(BOARD.w), y0 = wy(0), y1 = wy(BOARD.h), lw = pen();
  g.save(); rrect(g, x0 - s * 0.03, y0 - s * 0.015, (x1 - x0) + s * 0.06, (y1 - y0) + s * 0.03, s * 0.03); g.fillStyle = 'rgba(40,25,10,.25)'; g.fill(); g.restore();
  g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#bfe4f4'); gr.addColorStop(0.2, '#cfeadb'); gr.addColorStop(0.24, '#8fca62'); gr.addColorStop(1, '#5fa83c'); g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  // slope lines, tufts and flowers
  g.strokeStyle = 'rgba(63,127,37,.28)'; g.lineWidth = lw;
  for (let i = 0; i < 9; i++) { const yy = wy(0.3 + i * 0.14); g.beginPath(); g.moveTo(x0, yy); g.bezierCurveTo(x0 + (x1 - x0) * 0.3, yy + s * 0.03, x0 + (x1 - x0) * 0.7, yy - s * 0.02, x1, yy + s * 0.02); g.stroke(); }
  for (let i = 0; i < 150; i++) {
    const x = wx(r() * BOARD.w), y = wy(0.27 + r() * 1.3), k = s * (0.008 + r() * 0.008);
    g.strokeStyle = r() < 0.5 ? 'rgba(63,127,37,.55)' : 'rgba(190,232,140,.6)'; g.lineWidth = lw * 0.8;
    g.beginPath(); g.moveTo(x - k, y); g.lineTo(x - k * 0.4, y - k * 1.6); g.moveTo(x, y); g.lineTo(x, y - k * 2); g.moveTo(x + k, y); g.lineTo(x + k * 0.5, y - k * 1.5); g.stroke();
  }
  for (let i = 0; i < 26; i++) { const x = wx(r() * BOARD.w), y = wy(0.3 + r() * 1.25), k = s * 0.007, col = ['#fbf3df', '#ffd76a', '#f6a8c0', '#fbf3df'][i % 4]; for (let q = 0; q < 5; q++) { g.beginPath(); g.arc(x + Math.cos(q * 1.257) * k, y + Math.sin(q * 1.257) * k, k * 0.7, 0, TAU); g.fillStyle = col; g.fill(); } g.beginPath(); g.arc(x, y, k * 0.6, 0, TAU); g.fillStyle = '#f2c23a'; g.fill(); }
  // earth under the baskets
  const ge = g.createLinearGradient(0, wy(BOARD.rim + 0.06), 0, y1); ge.addColorStop(0, 'rgba(120,82,46,0)'); ge.addColorStop(1, 'rgba(96,62,34,.75)'); g.fillStyle = ge; g.fillRect(x0, wy(BOARD.rim + 0.06), x1 - x0, y1);
  g.fillStyle = grainPattern(g); g.globalAlpha = 0.07; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.globalAlpha = 1;
  g.restore();
  // the frame: two posts and a sill
  const pw = s * 0.034;
  for (const px of [x0 - pw + s * 0.012, x1 - s * 0.012]) { rrect(g, px, y0 - s * 0.02, pw, (y1 - y0) + s * 0.04, pw * 0.3); const pg = g.createLinearGradient(px, 0, px + pw, 0); pg.addColorStop(0, '#b98548'); pg.addColorStop(0.5, '#a06f38'); pg.addColorStop(1, '#7a4f2a'); g.fillStyle = pg; g.fill(); g.strokeStyle = INK; g.lineWidth = lw * 1.2; g.stroke(); g.strokeStyle = 'rgba(61,42,31,.3)'; g.lineWidth = lw * 0.7; for (let yy = y0 + s * 0.05; yy < y1; yy += s * 0.11) { g.beginPath(); g.moveTo(px + pw * 0.3, yy); g.lineTo(px + pw * 0.3, yy + s * 0.05); g.stroke(); } }
  rrect(g, x0 - pw, y1 - s * 0.012, (x1 - x0) + pw * 2, s * 0.03, s * 0.01); g.fillStyle = '#8a5a32'; g.fill(); g.strokeStyle = INK; g.lineWidth = lw * 1.2; g.stroke();
}
// the tree: canopy behind the bough (drawn into the backdrop layer of fixed things)
// Where there is no water to draw between them, the backdrop and the fixed pieces are flattened into one picture,
// so a frame starts with a single copy of the screen instead of two. That matters at 120 frames a second.
function buildFixed() {
  buildFixedLayer(); V.flat = null;
  if (!G.hill || G.W.zones.some(z => z.type === 'water')) return;
  const c = V.flat = newCanvas(V.cv.width, V.cv.height), g = c.getContext('2d'); g.drawImage(V.bg, 0, 0); g.drawImage(V.fixed, 0, 0);
}
function buildFixedLayer() {
  const c = V.fixed = newCanvas(V.cv.width, V.cv.height), g = c.getContext('2d'), s = V.s, lw = pen(); g.scale(V.dpr, V.dpr); g.lineJoin = g.lineCap = 'round';
  if (!G.hill) return;
  const hill = G.hill, r = mulberry32(31 + hill.idx * 7), b0 = hill.bough[0], b1 = hill.bough[1], by = wy(BOARD.boughY);
  // canopy
  g.save(); g.beginPath(); g.rect(wx(0.012), wy(0), (BOARD.w - 0.024) * s, s * 0.3); g.clip();
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 26; i++) { const x = wx(-0.05 + r() * 1.3), y = wy(-0.02 + r() * 0.075 + pass * 0.012), k = s * (0.05 + r() * 0.035); g.beginPath(); g.arc(x, y, k, 0, TAU); g.fillStyle = pass ? (i % 3 ? '#5aa335' : '#6fbd42') : '#3f7f25'; g.fill(); if (!pass) { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); } }
  g.restore();
  // the bough: the whole branch thin, the part you can shake thicker
  drawBar(g, wx(0.0), by + s * 0.004, wx(BOARD.w), by - s * 0.004, s * 0.009, 'wood', lw);
  drawBar(g, wx(b0 - 0.03), by, wx(b1 + 0.03), by, s * 0.016, 'wood', lw);
  for (let i = 0; i < 14; i++) { const x = wx(b0 - 0.04 + r() * (b1 - b0 + 0.08)), a = -Math.PI / 2 + (r() - 0.5) * 1.6; LW = lw; leaf(g, x, by - s * 0.012, a, s * 0.045, s * 0.016, i % 2 ? '#5aa335' : '#6fbd42', lw * 0.8); }
  // fixed things that never move
  for (const p of G.pieces) {
    if (p.t === 'stake') drawStake(g, wx(p.x), wy(p.y), p.r * s, lw);
    else if (p.t === 'beam') drawBar(g, wx(p.x1), wy(p.y1), wx(p.x2), wy(p.y2), p.r * s, p.mat, lw);
    else if (p.t === 'trap') { const R = p.rotor; g.beginPath(); g.arc(wx(R.x), wy(R.y), s * 0.013, 0, TAU); g.fillStyle = '#6a6a76'; g.fill(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); }
  }
  for (let i = 1; i < G.baskets.length; i++) drawBar(g, wx(G.baskets[i].x0), wy(BOARD.rim - 0.012), wx(G.baskets[i].x0), wy(BOARD.h), 0.011 * s, 'wicker', lw);
}

// ---------------------------------------------------------------- particles
function fxAdd(o) { if (FX.p.length < 420) FX.p.push(Object.assign({ vx: 0, vy: 0, life: 0, max: 1, size: 0.01, g: 0, rot: 0, vr: 0, drag: 0, wind: 0 }, o)); }
function fxBurst(x, y, n, col, sp, type, size) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (0.3 + Math.random() * 0.7); fxAdd({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.2, max: 0.4 + Math.random() * 0.4, col: Array.isArray(col) ? col[i % col.length] : col, type: type || 'dot', size: (size || 0.008) * (0.6 + Math.random() * 0.8), g: 1.5, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, drag: 1.5 }); } }
function fxText(x, y, text, col, big) { fxAdd({ x, y, vy: -0.16, max: big ? 1.6 : 1.0, type: 'text', text, col: col || '#fff6dc', size: big ? 0.062 : 0.042 }); }
function fxUpdate(dt) {
  for (let i = FX.p.length - 1; i >= 0; i--) {
    const p = FX.p[i]; p.life += dt; if (p.life >= p.max) { FX.p[i] = FX.p[FX.p.length - 1]; FX.p.pop(); continue; }
    p.vy += p.g * dt; if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
    if (p.wind) p.vx += (G.wind * 0.25 - p.vx) * Math.min(1, dt * 2) * p.wind;
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  }
  if (FX.flash > 0) FX.flash = Math.max(0, FX.flash - dt * 1.6);
  // loose leaves and seeds ride the wind
  if (G.hill && Math.abs(G.wind) > 1.2 && Math.random() < dt * Math.min(9, Math.abs(G.wind) * 1.3)) fxAdd({ x: G.wind > 0 ? -0.02 : BOARD.w + 0.02, y: 0.2 + Math.random() * 1.1, vx: G.wind * 0.25, vy: 0.05, max: 5, type: Math.random() < 0.3 ? 'leaf' : 'streak', col: '#fbf3df', size: 0.012, wind: 1, g: 0.06, rot: Math.random() * TAU, vr: 3 });
}
function fxDraw(g) {
  const s = V.s;
  for (const p of FX.p) {
    const k = p.life / p.max, x = wx(p.x), y = wy(p.y), a = k < 0.7 ? 1 : (1 - k) / 0.3;
    g.globalAlpha = Math.max(0, a);
    if (p.type === 'text') {
      const sz = p.size * s * (k < 0.12 ? 0.6 + k / 0.12 * 0.4 : 1); g.font = `900 ${sz}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.strokeStyle = INK; g.lineWidth = sz * 0.28; g.strokeText(p.text, x, y); g.fillStyle = p.col; g.fillText(p.text, x, y);
    } else if (p.type === 'leaf') { g.save(); g.translate(x, y); g.rotate(p.rot); g.beginPath(); g.ellipse(0, 0, p.size * s, p.size * s * 0.45, 0, 0, TAU); g.fillStyle = p.col === '#fbf3df' ? '#8cc84a' : p.col; g.fill(); g.strokeStyle = rgba(INK, 0.6); g.lineWidth = 1; g.stroke(); g.restore(); }
    else if (p.type === 'streak') { g.globalAlpha = a * 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = 1.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - p.vx * s * 0.12, y - p.vy * s * 0.12); g.stroke(); }
    else if (p.type === 'star') { g.save(); g.translate(x, y); g.rotate(p.rot); const r = p.size * s * (1 - k * 0.5); g.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.35 : r; g.lineTo(Math.cos(i * Math.PI / 4) * q, Math.sin(i * Math.PI / 4) * q); } g.closePath(); g.fillStyle = p.col; g.fill(); g.restore(); }
    else if (p.type === 'ring') { g.beginPath(); g.arc(x, y, p.size * s * (0.4 + k * 1.6), 0, TAU); g.strokeStyle = p.col; g.lineWidth = 2.5 * (1 - k); g.stroke(); }
    else if (p.type === 'conf') { g.save(); g.translate(x, y); g.rotate(p.rot); g.fillStyle = p.col; g.fillRect(-p.size * s, -p.size * s * 0.4, p.size * s * 2, p.size * s * 0.8); g.restore(); }
    else { g.beginPath(); g.arc(x, y, p.size * s * (1 - k * 0.6), 0, TAU); g.fillStyle = p.col; g.fill(); }
  }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- pieces that move or change
function drawPiece(g, p, lw, alpha) {
  const s = V.s;
  switch (p.t) {
    case 'stake': drawStake(g, wx(p.x), wy(p.y), p.r * s, lw); break;
    case 'cap': drawCap(g, wx(p.x), wy(p.y), p.r * s, lw, p.pop || 0); break;
    case 'clover': drawClover(g, wx(p.x), wy(p.y), p.r * s, lw, 3, p.wilt > 0, false); break;
    case 'plank': case 'moss': case 'ice': { const e = p.sh[0]; drawBar(g, wx(e.x1), wy(e.y1), wx(e.x2), wy(e.y2), p.r * s, TOOL[p.t].mat, lw); break; }
    case 'seesaw': {
      const R = p.rotor, a = R.pa + (R.a - R.pa) * alpha, c = Math.cos(a) * p.len / 2, sn = Math.sin(a) * p.len / 2;
      poly(g, [wx(p.x), wy(p.y + 0.004), wx(p.x - 0.03), wy(p.y + 0.06), wx(p.x + 0.03), wy(p.y + 0.06)]); g.fillStyle = '#8a5a32'; g.fill(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke();
      drawBar(g, wx(p.x - c), wy(p.y - sn), wx(p.x + c), wy(p.y + sn), p.r * s, 'wood', lw); g.beginPath(); g.arc(wx(p.x), wy(p.y), s * 0.008, 0, TAU); g.fillStyle = '#6a6a76'; g.fill(); g.stroke();
      break;
    }
    case 'trap': {
      const R = p.rotor, a = R.pa + (R.a - R.pa) * alpha, d = p.dir || 1;
      drawBar(g, wx(R.x), wy(R.y), wx(R.x + Math.cos(a) * d * p.len), wy(R.y + Math.sin(a) * d * p.len), p.r * s, 'wood', lw);
      g.beginPath(); g.arc(wx(R.x), wy(R.y), s * 0.011, 0, TAU); g.fillStyle = '#9a9aa2'; g.fill(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke();
      break;
    }
    case 'pin': { const R = p.rotor; drawPinwheel(g, wx(p.x), wy(p.y), R.pa + (R.a - R.pa) * alpha, p.len * s, p.r * s, lw); break; }
    case 'wheel': { const R = p.rotor; drawWheel(g, wx(p.x), wy(p.y), R.pa + (R.a - R.pa) * alpha, (p.len || 0.1) * s, p.r * s, p.n || 4, lw); break; }
    case 'fan': {
      const z = p.zone; g.save(); g.translate(wx(z.x), wy(z.y)); g.rotate(p.a || 0);
      const L = z.len * s, hw = z.hw * s, gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,255,255,.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.beginPath(); g.moveTo(0, -hw * 0.25); g.lineTo(L, -hw); g.lineTo(L, hw); g.lineTo(0, hw * 0.25); g.closePath(); g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = lw; g.lineCap = 'round';
      for (let i = 0; i < 5; i++) { const q = ((V.t * 1.6 + i * 0.2) % 1), yy = (i - 2) * hw * 0.3; g.globalAlpha = 1 - q; g.beginPath(); g.moveTo(q * L, yy * (0.4 + q)); g.lineTo(q * L + L * 0.1, yy * (0.4 + q + 0.06)); g.stroke(); }
      g.restore(); g.globalAlpha = 1;
      drawBellows(g, wx(p.x), wy(p.y), p.a || 0, p.r * s, lw, V.t);
      break;
    }
  }
}
function drawWater(g, z, front) {
  const x0 = wx(z.x0), x1 = wx(z.x1), s = V.s, t = V.t;
  g.beginPath(); g.moveTo(x0, wy(z.yb0));
  for (let x = x0; x <= x1 + 1; x += 6) g.lineTo(Math.min(x, x1), wy(z.y0) + Math.sin(x * 0.07 + t * 2.4) * s * 0.0035 + Math.sin(x * 0.19 - t * 1.7) * s * 0.002);
  g.lineTo(x1, wy(z.yb1)); g.closePath();
  if (!front) { const gr = g.createLinearGradient(0, wy(z.y0), 0, wy(z.yb0)); gr.addColorStop(0, 'rgba(120,196,232,.75)'); gr.addColorStop(1, 'rgba(52,118,178,.8)'); g.fillStyle = gr; g.fill(); }
  else {
    g.fillStyle = 'rgba(96,176,222,.34)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = pen() * 1.2; g.beginPath();
    for (let x = x0; x <= x1 + 1; x += 6) { const yy = wy(z.y0) + Math.sin(x * 0.07 + t * 2.4) * s * 0.0035 + Math.sin(x * 0.19 - t * 1.7) * s * 0.002; if (x === x0) g.moveTo(x, yy); else g.lineTo(Math.min(x, x1), yy); } g.stroke();
    // the current, as little arrows drifting along the top
    if (z.ux) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = pen(); g.lineCap = 'round'; for (let i = 0; i < 5; i++) { const q = ((t * z.ux * 0.6 + i * 0.2) % 1 + 1) % 1, x = x0 + q * (x1 - x0), y = wy(z.y0 + 0.03 + (i % 2) * 0.025), k = s * 0.012 * Math.sign(z.ux); g.beginPath(); g.moveTo(x - k, y - Math.abs(k) * 0.6); g.lineTo(x, y); g.lineTo(x - k, y + Math.abs(k) * 0.6); g.stroke(); } }
  }
}
function labelText(g, text, x, y, sz, col) { g.font = `900 ${sz}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = sz * 0.26; g.strokeText(text, x, y); g.fillStyle = col || '#fff6dc'; g.fillText(text, x, y); }
const FONT = '"Nunito","Varela Round","Trebuchet MS","Segoe UI",Roboto,system-ui,sans-serif';

// ---------------------------------------------------------------- a frame
function render(dt) {
  const g = V.g, s = V.s, dpr = V.dpr, lw = pen(), W = G.W, hill = G.hill, alpha = W ? W.alpha : 1;
  V.t += dt;
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(V.flat || V.bg, 0, 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = g.lineCap = 'round';
  if (!hill) return;
  for (const z of W.zones) if (z.type === 'water') drawWater(g, z, false);
  if (!V.flat) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(V.fixed, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
  for (const p of G.pieces) { if (p.pop > 0) p.pop = Math.max(0, p.pop - dt * 5); if (p.t !== 'stake' && p.t !== 'beam') drawPiece(g, p, lw, alpha); }
  for (const p of G.tools) { if (p.pop > 0) p.pop = Math.max(0, p.pop - dt * 5); drawPiece(g, p, lw, alpha); }
  if (G.four) { const bob = Math.sin(V.t * 2.2) * 0.006; drawClover(g, wx(G.four.x), wy(G.four.y + bob), 0.026 * s, lw, 4, false, true); if (Math.random() < dt * 3) fxAdd({ x: G.four.x + (Math.random() - 0.5) * 0.06, y: G.four.y + (Math.random() - 0.5) * 0.06, vy: -0.05, max: 0.8, type: 'star', col: '#fff3a8', size: 0.008 }); }

  // fruit hanging on the bough, waiting to fall
  const by = BOARD.boughY, iv = shakeInterval();
  for (const sh of G.shakers) {
    const grow = Math.max(0.3, Math.min(1, 1 - sh.t / iv)), P = PROD[sh.next], R = P.r * s * grow, sp = produceSprite(sh.next, P.r * s * dpr, false), wob = Math.sin(V.t * 14) * sh.shake * 0.006;
    line(g, wx(sh.x + wob), wy(by), wx(sh.x + wob), wy(BOARD.dropY) - R, '#5a7a2a', lw);
    g.drawImage(sp.c, wx(sh.x + wob) - sp.half / dpr * grow, wy(BOARD.dropY) - sp.half / dpr * grow, sp.half * 2 / dpr * grow, sp.half * 2 / dpr * grow);
  }
  // fruit, between the last two steps
  for (const f of G.fruits) {
    const b = f.b, P = PROD[f.kind], a = b.pa + (b.a - b.pa) * alpha;
    let x = b.px + (b.x - b.px) * alpha, y = b.py + (b.y - b.py) * alpha;
    if (b.off) { x += Math.sin(a) * b.off; y -= Math.cos(a) * b.off; }
    const sp = produceSprite(f.kind, P.r * s * dpr, f.gold), q = f.sq * 0.13;
    g.save(); g.translate(wx(x), wy(y)); if (q > 0.005) g.scale(1 + q, 1 - q); g.rotate(a);
    g.drawImage(sp.c, -sp.half / dpr, -sp.half / dpr, sp.half * 2 / dpr, sp.half * 2 / dpr); g.restore();
    if (f.gold && Math.random() < dt * 6) fxAdd({ x: x + (Math.random() - 0.5) * P.r * 2, y: y + (Math.random() - 0.5) * P.r * 2, vy: -0.03, max: 0.5, type: 'star', col: '#fff3a8', size: 0.007 });
  }
  for (const z of W.zones) if (z.type === 'water') drawWater(g, z, true);
  fxDraw(g);

  // baskets, in front of what drops into them
  const rim = wy(BOARD.rim), bh = (BOARD.h - BOARD.rim) * s;
  for (const b of G.baskets) {
    const x0 = wx(b.x0) + s * 0.016, x1 = wx(b.x1) - s * 0.016, cx = (x0 + x1) / 2, kind = b.dip ? 'dip' : b.want ? 'want' : 'plain';
    drawBasket(g, x0, rim, x1 - x0, bh * 0.98, kind, lw, b.pop);
    const isz = Math.min(bh * 0.62, (x1 - x0) * 0.5);
    if (b.want) {
      const ic = produceIcon(b.want, Math.round(isz * dpr)); let gi = -1; for (let i = 0; i < hill.goal.length; i++) if (hill.goal[i].b === b.idx) gi = i;
      g.drawImage(ic, cx - isz / 2, rim + bh * 0.1 - b.pop * 3, isz, isz);
      if (gi >= 0) { const need = goalNeed(hill, G.hs, gi), got = Math.min(need, G.hs.got[gi]); labelText(g, got + '/' + need, cx, rim + bh * 0.8, Math.max(10, bh * 0.24), got >= need ? '#b8f08a' : '#fff6dc'); }
    } else if (b.dip) { const ic = uiIcon('luck', Math.round(isz * dpr)); g.drawImage(ic, cx - isz / 2, rim + bh * 0.1, isz, isz); labelText(g, '×?', cx, rim + bh * 0.8, Math.max(10, bh * 0.24), '#fff6dc'); }
    else { const ic = uiIcon('coin', Math.round(isz * 0.7 * dpr)); g.globalAlpha = 0.85; g.drawImage(ic, cx - isz * 0.35, rim + bh * 0.3, isz * 0.7, isz * 0.7); g.globalAlpha = 1; }
  }

  // the Shakers up the tree, and yours, who goes where you tap
  const heads = ['apple', 'pear', 'orange', 'plum'], suits = ['#4f7fb8', '#d8463a', '#8a5ab8', '#3f9a8a'], fk = s * 0.036;
  for (const sh of G.shakers) drawMinifolk(g, wx(sh.x) + fk * 1.5, wy(by) - s * 0.012, fk, { head: heads[sh.i % 4], body: suits[sh.i % 4], sit: true, arms: 0.25 + sh.shake * 0.75, bob: -sh.shake * fk * 0.25, t: V.t + sh.i });
  if (G.hand.x != null) drawMinifolk(g, wx(G.hand.x) - fk * 1.5, wy(by) - s * 0.012, fk, { head: 'tomato', body: '#f2c23a', legs: '#6a5238', sit: true, arms: 0.2 + (G.hand.shake || 0) * 0.8, bob: -(G.hand.shake || 0) * fk * 0.3, t: V.t });

  drawWindsock(g, lw);
  if (FX.sel) drawSelection(g, FX.sel, lw);
  if (FX.flash > 0) { g.fillStyle = `rgba(255,246,200,${FX.flash * 0.35})`; g.fillRect(0, 0, V.w, V.h); }
}
function drawWindsock(g, lw) {
  const w = G.wind, hill = G.hill; if (!hill || (hill.wind[0] === 0 && hill.wind[1] < 1.5)) return;
  const s = V.s, x = wx(BOARD.w - 0.045), y = wy(0.215), dir = w >= 0 ? 1 : -1, str = Math.min(1, Math.abs(w) / 8), L = s * 0.085, droop = (1 - str) * 1.25;
  line(g, x, y + s * 0.07, x, y - s * 0.012, INK, lw * 3); line(g, x, y + s * 0.07, x, y - s * 0.012, '#8a5a32', lw * 1.6);
  g.save(); g.translate(x, y); g.scale(dir, 1); g.rotate(droop + Math.sin(V.t * 9) * 0.06 * (0.3 + str));
  const seg = 4; for (let i = 0; i < seg; i++) { const a = i / seg, b = (i + 1) / seg, h0 = s * 0.022 * (1 - a * 0.55), h1 = s * 0.022 * (1 - b * 0.55); g.beginPath(); g.moveTo(a * L, -h0); g.lineTo(b * L, -h1); g.lineTo(b * L, h1); g.lineTo(a * L, h0); g.closePath(); g.fillStyle = i % 2 ? '#fbf3df' : '#d8463a'; g.fill(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); }
  g.restore();
}
// the tool being handled: a ring round it, and a knob to turn it by
function turnKnob(p) { const T = TOOL[p.t]; if (!T.turn) return null; const d = (T.kind === 'fan' ? 0.09 : T.len / 2 + 0.05), a = p.a || 0; return [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d]; }
function binKnob(p) { const k = turnKnob(p); return k ? [2 * p.x - k[0], 2 * p.y - k[1]] : [p.x + 0.065, p.y - 0.065]; }
function drawSelection(g, p, lw) {
  const s = V.s, T = TOOL[p.t], rad = (T.kind === 'bar' || T.kind === 'seesaw' ? T.len / 2 + 0.02 : T.kind === 'pin' ? T.len + 0.015 : T.r + 0.018) * s;
  g.save(); g.setLineDash([6, 5]); g.lineDashOffset = -V.t * 14; g.beginPath(); g.arc(wx(p.x), wy(p.y), rad, 0, TAU); g.strokeStyle = 'rgba(255,246,220,.95)'; g.lineWidth = lw * 1.6; g.stroke(); g.restore();
  const k = turnKnob(p);
  if (k) {
    const x = wx(k[0]), y = wy(k[1]), r = Math.max(11, s * 0.03);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = PAPER; g.fill(); g.strokeStyle = INK; g.lineWidth = lw * 1.3; g.stroke();
    g.beginPath(); g.arc(x, y, r * 0.5, -2.4, 1.2); g.strokeStyle = '#3f7f25'; g.lineWidth = lw * 1.6; g.stroke();
    const ax = x + Math.cos(1.2) * r * 0.5, ay = y + Math.sin(1.2) * r * 0.5; g.beginPath(); g.moveTo(ax - r * 0.28, ay - r * 0.05); g.lineTo(ax + r * 0.05, ay + r * 0.2); g.lineTo(ax + r * 0.22, ay - r * 0.22); g.closePath(); g.fillStyle = '#3f7f25'; g.fill();
  }
  // the red knob puts the tool back in the box
  const b = binKnob(p), bx = wx(b[0]), by = wy(b[1]), br = Math.max(10, s * 0.027), q = br * 0.36;
  g.beginPath(); g.arc(bx, by, br, 0, TAU); g.fillStyle = '#d8463a'; g.fill(); g.strokeStyle = INK; g.lineWidth = lw * 1.3; g.stroke();
  g.beginPath(); g.moveTo(bx - q, by - q); g.lineTo(bx + q, by + q); g.moveTo(bx + q, by - q); g.lineTo(bx - q, by + q); g.strokeStyle = '#fff6dc'; g.lineWidth = lw * 1.8; g.stroke();
}
;(window.__stage = window.__stage || []).push('render.js loaded');
