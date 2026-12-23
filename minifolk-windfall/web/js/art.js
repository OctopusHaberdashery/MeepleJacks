// Minifolk Windfall — the pictures. Everything is drawn in code, in the Minifolk way: warm ink outlines, soft shading,
// a cream cut-paper edge and a little paper grain. Produce is drawn exactly as big as it is to the physics, so two
// fruit that look as if they are touching are touching.
'use strict';

const TAU = Math.PI * 2;
const INK = '#3d2a1f', PAPER = '#fbf3df';
const ART = { spr: {}, url: {}, grain: null };

// ---------------------------------------------------------------- utils
function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHex(r, g, b) { const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); return '#' + c(r) + c(g) + c(b); }
// f > 0 lightens toward white, f < 0 darkens toward a warm black
function shade(hex, f) { const [r, g, b] = hexRgb(hex); if (f >= 0) return rgbHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f); const k = 1 + f; return rgbHex(r * k + 12 * -f, g * k + 7 * -f, b * k + 10 * -f); }
function mixCol(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
function rgba(hex, a) { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s | 0) * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function grainPattern(g) {
  if (!ART.grain) {
    ART.grain = newCanvas(128, 128); const x = ART.grain.getContext('2d'), id = x.createImageData(128, 128), r = mulberry32(99);
    for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (r() - 0.5) * 140; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    x.putImageData(id, 0, 0);
  }
  return g.createPattern(ART.grain, 'repeat');
}
function addGrain(g, c, a) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = a; g.fillStyle = grainPattern(g); g.fillRect(0, 0, c.width, c.height); g.restore(); }
// Turn a drawn canvas into a sticker: a dark hairline and a cream paper edge behind it.
function stickerize(c, edgePx, col) {
  const o = newCanvas(c.width, c.height), g = o.getContext('2d');
  const sil = (r, colr, alpha) => {
    const t = newCanvas(c.width, c.height), tg = t.getContext('2d'), n = 12;
    for (let i = 0; i < n; i++) { const a = i / n * TAU; tg.drawImage(c, Math.cos(a) * r, Math.sin(a) * r); }
    tg.globalCompositeOperation = 'source-in'; tg.fillStyle = colr; tg.fillRect(0, 0, t.width, t.height);
    g.globalAlpha = alpha; g.drawImage(t, 0, 0); g.globalAlpha = 1;
  };
  sil(edgePx + Math.max(1, edgePx * 0.45), INK, 0.5);
  sil(edgePx, col || PAPER, 1);
  g.drawImage(c, 0, 0);
  return o;
}

// ---------------------------------------------------------------- primitives (the pen is LW wide, set by whoever is drawing)
let LW = 0.1;
function fs(g, col, lw) { g.fillStyle = col; g.fill(); const w = lw == null ? LW : lw; if (w > 0) { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); } }
function rrect(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
function poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); }
function line(g, x0, y0, x1, y1, col, w) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
function ball(g, x, y, rx, ry, col, lw) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU);
  const gr = g.createRadialGradient(x - rx * 0.35, y - ry * 0.4, Math.min(rx, ry) * 0.1, x, y, Math.max(rx, ry) * 1.05);
  gr.addColorStop(0, shade(col, 0.34)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.3));
  g.fillStyle = gr; g.fill(); const w = lw == null ? LW : lw; if (w > 0) { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); }
}
function shine(g, x, y, r) { g.save(); g.translate(x, y); g.rotate(-0.6); g.beginPath(); g.ellipse(0, 0, r, r * 0.5, 0, 0, TAU); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill(); g.restore(); }
function leaf(g, x, y, ang, len, wid, col, lw) { g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -wid, len, 0); g.quadraticCurveTo(len * 0.5, wid, 0, 0); fs(g, col, lw == null ? LW * 0.8 : lw); g.restore(); }
function capsulePath(g, x1, y1, x2, y2, r) { const a = Math.atan2(y2 - y1, x2 - x1); g.beginPath(); g.arc(x1, y1, r, a + Math.PI / 2, a - Math.PI / 2); g.arc(x2, y2, r, a - Math.PI / 2, a + Math.PI / 2); g.closePath(); }

const GREEN = '#5aa335', DKGREEN = '#3f7f25', STEM = '#7a5230', GOLD = '#f2c23a';

// ---------------------------------------------------------------- produce, drawn in a circle of radius 1 about (0, 0)
// Nothing but a stalk or a leaf tip goes outside that circle. c is the colour (gold when it is a golden one).
const PRODUCE = {
  apple(g, c) { ball(g, 0, 0, 1, 1, c); g.beginPath(); g.moveTo(-0.22, -0.82); g.quadraticCurveTo(0, -0.62, 0.22, -0.82); g.strokeStyle = rgba(INK, 0.55); g.lineWidth = LW * 0.8; g.stroke(); line(g, 0, -0.7, 0.1, -1.08, INK, LW * 2.2); line(g, 0, -0.7, 0.1, -1.08, STEM, LW); leaf(g, 0.1, -0.95, -0.25, 0.6, 0.2, GREEN); shine(g, -0.42, -0.4, 0.26); },
  plum(g, c) { ball(g, 0, 0, 1, 1, c); g.beginPath(); g.moveTo(0.05, -0.95); g.quadraticCurveTo(-0.35, 0, 0.05, 0.95); g.strokeStyle = rgba(shade(c, -0.5), 0.7); g.lineWidth = LW; g.stroke(); line(g, 0, -0.85, -0.12, -1.12, STEM, LW * 1.4); g.beginPath(); g.ellipse(-0.35, -0.3, 0.42, 0.26, -0.6, 0, TAU); g.fillStyle = 'rgba(220,210,255,.4)'; g.fill(); },
  orange(g, c) { ball(g, 0, 0, 1, 1, c); for (const [x, y] of [[0.3, 0.25], [-0.2, 0.5], [0.5, -0.2], [-0.5, 0.1], [0.1, 0.72], [0.62, 0.42], [-0.05, -0.3]]) { g.beginPath(); g.arc(x, y, 0.05, 0, TAU); g.fillStyle = shade(c, -0.22); g.fill(); } for (let i = 0; i < 5; i++) leaf(g, 0, -0.82, i / 5 * TAU, 0.22, 0.09, DKGREEN, LW * 0.5); shine(g, -0.42, -0.42, 0.26); },
  walnut(g, c) { ball(g, 0, 0, 1, 1, c); g.strokeStyle = rgba(shade(c, -0.55), 0.75); g.lineWidth = LW; g.beginPath(); g.moveTo(0, -1); g.lineTo(0, 1); g.stroke(); g.lineWidth = LW * 0.7; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.25, -0.7); g.quadraticCurveTo(s * 0.75, -0.3, s * 0.4, 0); g.quadraticCurveTo(s * 0.8, 0.4, s * 0.3, 0.72); g.stroke(); } },
  tomato(g, c) { ball(g, 0, 0, 1, 1, c); for (let i = 0; i < 5; i++) leaf(g, 0, -0.78, i / 5 * TAU + 0.3, 0.5, 0.15, DKGREEN, LW * 0.6); g.beginPath(); g.arc(0, -0.78, 0.1, 0, TAU); g.fillStyle = '#4a6a2a'; g.fill(); shine(g, -0.45, -0.3, 0.26); },
  lantern(g, c) {
    g.beginPath(); g.moveTo(0, -0.98); g.bezierCurveTo(0.95, -0.9, 1.05, 0.25, 0, 1); g.bezierCurveTo(-1.05, 0.25, -0.95, -0.9, 0, -0.98); g.closePath();
    const gr = g.createRadialGradient(-0.3, -0.35, 0.1, 0, 0, 1.1); gr.addColorStop(0, shade(c, 0.4)); gr.addColorStop(0.55, c); gr.addColorStop(1, shade(c, -0.25)); g.fillStyle = gr; g.fill(); g.strokeStyle = INK; g.lineWidth = LW; g.stroke();
    g.strokeStyle = rgba(shade(c, -0.5), 0.6); g.lineWidth = LW * 0.6;
    for (const k of [-0.55, 0, 0.55]) { g.beginPath(); g.moveTo(0, -0.95); g.quadraticCurveTo(k * 1.5, 0, 0, 0.97); g.stroke(); }
    g.beginPath(); g.arc(0, 0.12, 0.3, 0, TAU); g.fillStyle = 'rgba(255,240,170,.55)'; g.fill();
    line(g, 0, -0.95, 0.08, -1.2, STEM, LW * 1.3);
  },
  pear(g, c) {
    // heavy end down: the belly is a circle of 0.78 sitting on the bottom of the unit circle, the neck reaches its top
    g.beginPath(); g.moveTo(0, -1); g.bezierCurveTo(0.42, -1, 0.4, -0.5, 0.62, -0.18); g.bezierCurveTo(1.02, 0.4, 0.62, 1, 0, 1); g.bezierCurveTo(-0.62, 1, -1.02, 0.4, -0.62, -0.18); g.bezierCurveTo(-0.4, -0.5, -0.42, -1, 0, -1); g.closePath();
    const gr = g.createRadialGradient(-0.25, 0, 0.1, 0, 0.2, 1.1); gr.addColorStop(0, shade(c, 0.35)); gr.addColorStop(0.55, c); gr.addColorStop(1, shade(c, -0.28)); g.fillStyle = gr; g.fill(); g.strokeStyle = INK; g.lineWidth = LW; g.stroke();
    for (const [x, y] of [[0.2, 0.5], [-0.3, 0.3], [0.35, 0.1], [-0.1, 0.72]]) { g.beginPath(); g.arc(x, y, 0.045, 0, TAU); g.fillStyle = shade(c, -0.3); g.fill(); }
    line(g, 0, -0.96, 0.1, -1.22, STEM, LW * 1.4); shine(g, -0.3, 0.1, 0.2);
  },
  melon(g, c) { ball(g, 0, 0, 1, 1, c); g.strokeStyle = rgba(shade(c, -0.45), 0.65); g.lineWidth = LW * 1.1; for (const k of [-0.8, -0.4, 0, 0.4, 0.8]) { g.beginPath(); g.moveTo(0, -0.97); g.quadraticCurveTo(k * 2.1, 0, 0, 0.97); g.stroke(); } g.beginPath(); g.arc(0, -0.95, 0.1, 0, TAU); g.fillStyle = STEM; g.fill(); shine(g, -0.42, -0.42, 0.24); },
  coconut(g, c) { ball(g, 0, 0, 1, 1, c); g.strokeStyle = rgba(shade(c, -0.5), 0.6); g.lineWidth = LW * 0.6; for (let i = 0; i < 16; i++) { const a = hash2(i, 3, 5) * TAU, r = 0.25 + hash2(i, 7, 2) * 0.6, x = Math.cos(a) * r, y = Math.sin(a) * r; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.12, y + 0.16); g.stroke(); } for (const [x, y] of [[-0.18, -0.62], [0.18, -0.62], [0, -0.36]]) { g.beginPath(); g.arc(x, y, 0.1, 0, TAU); g.fillStyle = shade(c, -0.55); g.fill(); } },
  pumpkin(g, c) { ball(g, 0, 0, 1, 1, c); g.strokeStyle = rgba(shade(c, -0.5), 0.6); g.lineWidth = LW; for (const k of [-0.75, -0.3, 0.3, 0.75]) { g.beginPath(); g.moveTo(0, -0.95); g.quadraticCurveTo(k * 2.2, 0, 0, 0.95); g.stroke(); } g.beginPath(); rrect(g, -0.11, -1.12, 0.22, 0.26, 0.06); fs(g, '#5a7a2a', LW * 0.8); shine(g, -0.45, -0.4, 0.24); },
};
// a produce sprite, R pixels in radius; the middle of the canvas is the middle of the fruit
function produceSprite(kind, R, gold) {
  const key = kind + '|' + Math.round(R * 4) + (gold ? 'g' : ''); let s = ART.spr[key]; if (s) return s;
  const half = Math.ceil(R * 1.32) + 2, c = newCanvas(half * 2, half * 2), g = c.getContext('2d');
  g.translate(half, half); g.scale(R, R); g.lineJoin = g.lineCap = 'round'; LW = Math.max(1.1, Math.min(2.6, R * 0.09)) / R;
  PRODUCE[kind](g, gold ? GOLD : PROD[kind].col);
  if (gold) { g.globalCompositeOperation = 'source-atop'; const gr = g.createLinearGradient(-1, -1, 1, 1); gr.addColorStop(0, 'rgba(255,250,200,.55)'); gr.addColorStop(0.5, 'rgba(255,230,120,.15)'); gr.addColorStop(1, 'rgba(200,120,20,.35)'); g.fillStyle = gr; g.fillRect(-1.4, -1.4, 2.8, 2.8); g.globalCompositeOperation = 'source-over'; }
  addGrain(g, c, 0.07);
  return ART.spr[key] = { c, half };
}
// the same as a sticker, for buttons, signs and heads
function produceIcon(kind, px, gold) {
  const key = 'ico|' + kind + '|' + px + (gold ? 'g' : ''); let s = ART.spr[key]; if (s) return s;
  const R = px * 0.34, sp = produceSprite(kind, R, gold), c = newCanvas(px, px), g = c.getContext('2d');
  g.drawImage(sp.c, px / 2 - sp.half, px / 2 - sp.half + R * 0.1);
  return ART.spr[key] = stickerize(c, Math.max(1.5, px * 0.035));
}
function iconURL(name, draw, px) { const key = name + '|' + px; if (!ART.url[key]) ART.url[key] = draw().toDataURL(); return ART.url[key]; }
function produceURL(kind, gold) { return iconURL('p-' + kind + (gold ? 'g' : ''), () => produceIcon(kind, 96, gold), 96); }

// ---------------------------------------------------------------- a Minifolk: produce for a head, a round body, little limbs
// drawn about its feet at (0, 0), k pixels to the unit; arms 0 (down) to 1 (up); sit puts the legs forward
function drawMinifolk(g, x, y, k, o) {
  const body = o.body || '#4f7fb8', bob = o.bob || 0, up = o.arms || 0, sit = o.sit, lw = Math.max(1, k * 0.11);
  g.save(); g.translate(x, y); g.lineCap = g.lineJoin = 'round';
  const hipY = sit ? -0.2 * k : -0.75 * k, by = hipY - 0.55 * k + bob;
  const limb = (x0, y0, x1, y1, col, w) => { line(g, x0, y0, x1, y1, INK, w + lw * 1.4); line(g, x0, y0, x1, y1, col, w); };
  const legs = o.legs || '#3f5f8a';
  if (sit) { const sw = Math.sin((o.t || 0) * 3) * 0.12 * k; limb(-0.28 * k, hipY, -0.34 * k + sw, hipY + 0.62 * k, legs, 0.26 * k); limb(0.28 * k, hipY, 0.34 * k - sw, hipY + 0.62 * k, legs, 0.26 * k); }
  else { limb(-0.26 * k, hipY, -0.3 * k, 0, legs, 0.28 * k); limb(0.26 * k, hipY, 0.3 * k, 0, legs, 0.28 * k); }
  const sy = by - 0.25 * k, hx = 0.95 * k - up * 0.25 * k, hy = by + 0.3 * k - up * 1.25 * k;
  limb(-0.5 * k, sy, -hx, hy, shade(body, -0.1), 0.22 * k);
  LW = lw; ball(g, 0, by, 0.62 * k, 0.66 * k, body, lw);
  limb(0.5 * k, sy, hx, hy, shade(body, -0.1), 0.22 * k);
  const hand = shade(PROD[o.head] ? PROD[o.head].col : '#e8c8a0', 0.45);
  for (const s of [-1, 1]) { g.beginPath(); g.arc(s * hx, hy, 0.15 * k, 0, TAU); g.fillStyle = hand; g.fill(); g.strokeStyle = INK; g.lineWidth = lw * 0.7; g.stroke(); }
  const R = 0.72 * k, sp = produceSprite(o.head, R, false);
  g.drawImage(sp.c, -sp.half, by - 0.62 * k - R * 0.92 - sp.half + bob * 0.3);
  g.restore();
}

// ---------------------------------------------------------------- things on the hill, in pixels, drawn where they stand
function woodGrad(g, x1, y1, x2, y2, r, col) { const a = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(a) * r, ny = Math.cos(a) * r, gr = g.createLinearGradient(x1 - nx, y1 - ny, x1 + nx, y1 + ny); gr.addColorStop(0, shade(col, 0.28)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.25)); return gr; }
const BAR_COL = { wood: '#b07a42', stone: '#9a9aa2', moss: '#6aa83a', ice: '#bfe6f6', wicker: '#c9a060' };
function drawBar(g, x1, y1, x2, y2, r, mat, lw) {
  const col = BAR_COL[mat] || BAR_COL.wood, L = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1);
  capsulePath(g, x1, y1, x2, y2, r); g.fillStyle = woodGrad(g, x1, y1, x2, y2, r, col); g.fill(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke();
  g.save(); g.translate(x1, y1); g.rotate(a); g.lineCap = 'round';
  if (mat === 'wood' || mat === 'wicker') { g.strokeStyle = rgba(shade(col, -0.45), 0.5); g.lineWidth = lw * 0.55; for (let s = r * 1.5; s < L - r; s += r * 5.2) { g.beginPath(); g.moveTo(s, -r * 0.3); g.lineTo(s + r * 2.2, -r * 0.3); g.stroke(); g.beginPath(); g.moveTo(s + r * 1.6, r * 0.35); g.lineTo(s + r * 3.4, r * 0.35); g.stroke(); } }
  else if (mat === 'stone') { for (let s = r; s < L; s += r * 2.3) { g.beginPath(); g.arc(s, (hash2(Math.round(s * 7), 1, 3) - 0.5) * r, r * 0.16, 0, TAU); g.fillStyle = rgba('#5a5a66', 0.5); g.fill(); } }
  else if (mat === 'moss') { g.fillStyle = '#8cc84a'; for (let s = 0; s < L; s += r * 1.1) { g.beginPath(); g.arc(s, -r * 0.75, r * (0.45 + hash2(Math.round(s * 9), 2, 1) * 0.3), 0, TAU); g.fill(); } }
  else if (mat === 'ice') { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = lw * 0.8; for (let s = r * 2; s < L - r; s += r * 6) { g.beginPath(); g.moveTo(s, -r * 0.4); g.lineTo(s + r * 2, -r * 0.4); g.stroke(); } }
  g.restore();
}
function drawStake(g, x, y, r, lw) { LW = lw; ball(g, x, y, r, r, '#b07a42', lw); g.beginPath(); g.arc(x, y, r * 0.45, 0, TAU); g.strokeStyle = rgba('#5a3a20', 0.5); g.lineWidth = lw * 0.5; g.stroke(); }
function drawCap(g, x, y, r, lw, pop) {
  const k = 1 + (pop || 0) * 0.16; g.save(); g.translate(x, y); g.scale(k, 2 - k);
  g.beginPath(); rrect(g, -r * 0.3, r * 0.5, r * 0.6, r * 0.75, r * 0.2); fs(g, '#f4e4bc', lw);
  LW = lw; ball(g, 0, 0, r, r, '#d8463a', lw);
  for (const [dx, dy, s] of [[-0.42, -0.3, 0.22], [0.35, -0.45, 0.17], [0.1, 0.2, 0.2], [-0.5, 0.35, 0.13], [0.6, 0.15, 0.12]]) { g.beginPath(); g.arc(dx * r, dy * r, s * r, 0, TAU); g.fillStyle = '#fbf3df'; g.fill(); }
  g.restore();
}
function heartLeaf(g, r, col, lw) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-r * 0.9, -r * 0.3, -r * 0.75, -r * 1.15, 0, -r * 0.8); g.bezierCurveTo(r * 0.75, -r * 1.15, r * 0.9, -r * 0.3, 0, 0); fs(g, col, lw); }
function drawClover(g, x, y, r, lw, n, wilt, glow) {
  g.save(); g.translate(x, y);
  if (glow) { const gr = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.4); gr.addColorStop(0, 'rgba(255,240,150,.75)'); gr.addColorStop(1, 'rgba(255,240,150,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 2.4, 0, TAU); g.fill(); }
  const col = wilt ? '#8a9a5a' : n === 4 ? '#4fae3a' : '#5aa335', k = wilt ? 0.8 : 1;
  for (let i = 0; i < n; i++) { g.save(); g.rotate(i / n * TAU + (n === 3 ? 0 : Math.PI / 4)); heartLeaf(g, r * 1.05 * k, i % 2 ? shade(col, 0.12) : col, lw); g.restore(); }
  g.beginPath(); g.arc(0, 0, r * 0.2, 0, TAU); g.fillStyle = shade(col, 0.4); g.fill();
  g.restore();
}
function drawPinwheel(g, x, y, a, L, r, lw) {
  g.save(); g.translate(x, y); g.rotate(a);
  const cols = ['#d8463a', '#f2c23a', '#4f7fb8', '#5aa335'];
  for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); capsulePath(g, 0, 0, L, 0, r); fs(g, cols[i], lw); g.beginPath(); g.moveTo(L * 0.25, -r); g.lineTo(L, -r); g.lineTo(L * 0.62, -r - L * 0.3); g.closePath(); fs(g, shade(cols[i], 0.25), lw * 0.8); g.restore(); }
  g.restore(); LW = lw; ball(g, x, y, r * 1.6, r * 1.6, '#fbf3df', lw);
}
function drawWheel(g, x, y, a, L, r, n, lw) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.arc(0, 0, L * 0.62, 0, TAU); g.strokeStyle = INK; g.lineWidth = r * 1.5 + lw * 2; g.stroke(); g.strokeStyle = '#8a5a32'; g.lineWidth = r * 1.5; g.stroke();
  for (let i = 0; i < n; i++) { const c = Math.cos(i * TAU / n), s = Math.sin(i * TAU / n); drawBar(g, 0, 0, L * c, L * s, r, 'wood', lw); }
  g.restore(); LW = lw; ball(g, x, y, r * 2.75, r * 2.75, '#8a5a32', lw); g.beginPath(); g.arc(x, y, r * 0.9, 0, TAU); g.fillStyle = '#5a5a66'; g.fill();
}
function drawBellows(g, x, y, a, r, lw, t) {
  g.save(); g.translate(x, y); g.rotate(a); const sq = 1 + Math.sin(t * 9) * 0.08;
  g.beginPath(); g.moveTo(r * 0.7, -r * 0.3); g.lineTo(r * 1.25, -r * 0.16); g.lineTo(r * 1.25, r * 0.16); g.lineTo(r * 0.7, r * 0.3); g.closePath(); fs(g, '#6a6a76', lw);
  g.beginPath(); g.moveTo(r * 0.75, 0); g.quadraticCurveTo(-r * 0.3, -r * 1.2 * sq, -r * 0.95, -r * 0.55 * sq); g.lineTo(-r * 0.95, r * 0.55 * sq); g.quadraticCurveTo(-r * 0.3, r * 1.2 * sq, r * 0.75, 0); g.closePath(); fs(g, '#b07a42', lw);
  g.strokeStyle = rgba(INK, 0.5); g.lineWidth = lw * 0.6; for (const k of [-0.45, -0.1, 0.25]) { g.beginPath(); g.moveTo(k * r, -r * 0.62 * sq); g.lineTo(k * r, r * 0.62 * sq); g.stroke(); }
  g.restore();
}
// a basket, w wide and h tall with its rim along the top; kind: plain, want, dip
function drawBasket(g, x, y, w, h, kind, lw, pop) {
  g.save(); g.translate(x + w / 2, y); const k = 1 + pop * 0.06; g.scale(k, 2 - k);
  const col = kind === 'dip' ? '#7ab84a' : kind === 'want' ? '#d9a860' : '#c09058', hw = w / 2;
  g.beginPath(); g.moveTo(-hw, 0); g.lineTo(hw, 0); g.lineTo(hw * 0.86, h); g.lineTo(-hw * 0.86, h); g.closePath();
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, shade(col, 0.15)); gr.addColorStop(1, shade(col, -0.25)); g.fillStyle = gr; g.fill(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke();
  g.save(); g.clip(); g.strokeStyle = rgba(shade(col, -0.5), 0.45); g.lineWidth = lw * 0.7;
  const step = Math.max(6, h * 0.16); for (let yy = step; yy < h; yy += step) { g.beginPath(); for (let xx = -hw; xx <= hw; xx += step) { g.moveTo(xx, yy); g.quadraticCurveTo(xx + step / 2, yy - step * 0.35, xx + step, yy); } g.stroke(); }
  g.restore();
  g.beginPath(); rrect(g, -hw - lw, -h * 0.07, w + lw * 2, h * 0.16, h * 0.07); fs(g, shade(col, 0.22), lw);
  g.restore();
}

// ---------------------------------------------------------------- small pictures for the buttons and panels
function uiIcon(name, px) {
  const key = 'ui|' + name + '|' + px; if (ART.spr[key]) return ART.spr[key];
  const c = newCanvas(px, px), g = c.getContext('2d'), u = px / 32; g.scale(u, u); g.lineJoin = g.lineCap = 'round'; LW = 1.4;
  const lw = 1.4;
  switch (name) {
    case 'coin': ball(g, 16, 16, 10.5, 10.5, GOLD); g.beginPath(); g.arc(16, 16, 6.5, 0, TAU); g.strokeStyle = '#b8860b'; g.lineWidth = 1.2; g.stroke(); g.fillStyle = '#b8860b'; g.font = '900 10px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M', 16, 16.8); shine(g, 11.5, 11.5, 2.6); break;
    case 'luck': drawClover(g, 16, 16.5, 9.5, lw, 4, false, false); line(g, 16, 16, 20, 28, DKGREEN, 1.6); break;
    case 'bell': g.beginPath(); g.moveTo(7, 23); g.quadraticCurveTo(9, 21, 9, 15); g.quadraticCurveTo(9, 6, 16, 6); g.quadraticCurveTo(23, 6, 23, 15); g.quadraticCurveTo(23, 21, 25, 23); g.closePath(); fs(g, GOLD); g.beginPath(); g.arc(16, 25.5, 2.6, 0, TAU); fs(g, '#b8860b'); line(g, 16, 6, 16, 3.5, INK, 2); shine(g, 12, 11, 2.4); break;
    case 'plank': drawBar(g, 5, 21, 27, 11, 3.2, 'wood', lw); break;
    case 'moss': drawBar(g, 5, 21, 27, 11, 3.4, 'moss', lw); break;
    case 'ice': drawBar(g, 5, 21, 27, 11, 3.2, 'ice', lw); break;
    case 'stake': drawStake(g, 16, 16, 6.5, lw); break;
    case 'cap': drawCap(g, 16, 14, 10, lw, 0); break;
    case 'seesaw': poly(g, [16, 17, 10, 27, 22, 27]); fs(g, '#8a5a32'); drawBar(g, 4, 20, 28, 13, 2.6, 'wood', lw); break;
    case 'pin': drawPinwheel(g, 16, 16, 0.4, 11, 1.6, lw); break;
    case 'fan': drawBellows(g, 13, 16, 0, 9, lw, 0); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.6; for (const k of [-4, 0, 4]) { g.beginPath(); g.moveTo(25, 16 + k); g.lineTo(30, 16 + k * 1.5); g.stroke(); } break;
    case 'shed': poly(g, [4, 15, 16, 5, 28, 15]); fs(g, '#d8463a'); g.beginPath(); rrect(g, 7, 15, 18, 12, 1.5); fs(g, '#f4e4bc'); g.beginPath(); rrect(g, 13, 19, 6, 8, 1); fs(g, '#8a5a32'); break;
    case 'hills': g.beginPath(); g.moveTo(2, 27); g.quadraticCurveTo(10, 8, 18, 27); g.closePath(); fs(g, GREEN); g.beginPath(); g.moveTo(12, 27); g.quadraticCurveTo(21, 12, 30, 27); g.closePath(); fs(g, DKGREEN); ball(g, 24, 8, 3.6, 3.6, GOLD, 1); break;
    case 'gear': g.save(); g.translate(16, 16); g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? 11.5 : 8.6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); fs(g, '#9a9aa2'); g.beginPath(); g.arc(0, 0, 3.6, 0, TAU); fs(g, PAPER); g.restore(); break;
    case 'hands': for (const s of [-1, 1]) { g.save(); g.translate(16 + s * 5.5, 17); g.rotate(s * 0.3); g.beginPath(); rrect(g, -4, -8, 8, 13, 3.5); fs(g, '#f1c9a0'); g.restore(); } g.strokeStyle = GOLD; g.lineWidth = 2; for (const [x, y] of [[4, 6], [28, 6], [16, 3]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (16 - x) * 0.2, y + 3.5); g.stroke(); } break;
    case 'ripe': ball(g, 16, 18, 10, 9.6, '#d8463a'); line(g, 16, 10, 18, 5, STEM, 1.8); leaf(g, 18, 7, -0.3, 8, 3, GREEN, 1); ball(g, 23.5, 23.5, 5.4, 5.4, GOLD, 1.1); break;
    case 'shaker': drawMinifolk(g, 16, 29, 9, { head: 'apple', body: '#4f7fb8', arms: 1 }); break;
    case 'charm': g.beginPath(); g.arc(16, 9, 5, 0, TAU); g.strokeStyle = INK; g.lineWidth = 2.8; g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 1.5; g.stroke(); drawClover(g, 16, 20, 7.5, lw, 4, false, false); break;
    case 'star': g.save(); g.translate(16, 17); g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * TAU, r = i % 2 ? 5 : 11.5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); fs(g, GOLD); g.restore(); break;
    case 'lock': g.beginPath(); g.arc(16, 13, 5.5, Math.PI, 0); g.strokeStyle = INK; g.lineWidth = 4.2; g.stroke(); g.strokeStyle = '#9a9aa2'; g.lineWidth = 2.2; g.stroke(); g.beginPath(); rrect(g, 8, 13, 16, 13, 3); fs(g, '#b07a42'); g.beginPath(); g.arc(16, 19.5, 2, 0, TAU); g.fillStyle = INK; g.fill(); break;
    case 'wind': g.strokeStyle = INK; g.lineWidth = 4; for (const pass of [0, 1]) { if (pass) { g.strokeStyle = '#dff1fb'; g.lineWidth = 2.2; } g.beginPath(); g.moveTo(4, 12); g.lineTo(20, 12); g.arc(20, 8.5, 3.5, Math.PI / 2, -Math.PI * 0.9, true); g.stroke(); g.beginPath(); g.moveTo(4, 19); g.lineTo(24, 19); g.arc(24, 22.5, 3.5, -Math.PI / 2, Math.PI * 0.9); g.stroke(); } break;
    case 'book': g.beginPath(); rrect(g, 6, 6, 20, 21, 2.5); fs(g, '#4f7fb8'); g.beginPath(); rrect(g, 9, 6, 17, 18, 1.5); fs(g, PAPER, 1); line(g, 12.5, 11, 22.5, 11, rgba(INK, 0.5), 1.2); line(g, 12.5, 15, 22.5, 15, rgba(INK, 0.5), 1.2); line(g, 12.5, 19, 19, 19, rgba(INK, 0.5), 1.2); break;
    default: if (PROD[name]) { const s = produceIcon(name, px); return ART.spr[key] = s; }
  }
  return ART.spr[key] = stickerize(c, Math.max(1.5, px * 0.035));
}
function uiURL(name) { return iconURL('u-' + name, () => uiIcon(name, 96), 96); }
function figureURL(head, body) { return iconURL('f-' + head + body, () => { const c = newCanvas(96, 110), g = c.getContext('2d'); drawMinifolk(g, 48, 102, 26, { head, body, arms: 0.9 }); return stickerize(c, 3); }, 96); }
;(window.__stage = window.__stage || []).push('art.js loaded');
