// Draws the app icons with the game's own art, in a headless browser, and writes them next to this file.
//   node pwa/make_icons.js        (needs Playwright; the icons are checked in, so this is only for redrawing them)
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'index.html'));
  await p.waitForFunction(() => window.__booted);
  const draw = (px, pad, round) => p.evaluate(([px, pad, round]) => {
    const c = newCanvas(px, px), g = c.getContext('2d'), u = px / 512;
    if (round) { g.beginPath(); rrect(g, 0, 0, px, px, px * 0.22); g.clip(); }
    const sky = g.createLinearGradient(0, 0, 0, px); sky.addColorStop(0, '#9fd3f2'); sky.addColorStop(0.62, '#dff1fb'); g.fillStyle = sky; g.fillRect(0, 0, px, px);
    g.fillStyle = '#8cc84a'; g.beginPath(); g.ellipse(px * 0.2, px * 1.02, px * 0.75, px * 0.42, 0, 0, 7); g.fill();
    g.fillStyle = '#5aa335'; g.beginPath(); g.ellipse(px * 0.75, px * 1.08, px * 0.8, px * 0.42, 0, 0, 7); g.fill();
    g.translate(px / 2, px / 2); g.scale(1 - pad, 1 - pad); g.translate(-px / 2, -px / 2);
    const lw = 9 * u;
    g.save(); g.translate(0, 6 * u); g.globalAlpha = 0.22; drawBar(g, 96 * u, 388 * u, 420 * u, 330 * u, 20 * u, 'wood', 0); g.restore();
    drawBar(g, 96 * u, 376 * u, 420 * u, 318 * u, 20 * u, 'wood', lw);
    drawClover(g, 116 * u, 148 * u, 58 * u, lw * 0.8, 4, false, true);
    const a = produceSprite('apple', 118 * u, false); g.save(); g.translate(292 * u, 196 * u); g.rotate(0.25); g.drawImage(a.c, -a.half, -a.half); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 9 * u; g.lineCap = 'round';
    for (const q of [[214, 40, 70], [292, 20, 46], [370, 46, 60]]) { g.beginPath(); g.moveTo(q[0] * u, q[1] * u); g.lineTo(q[0] * u, (q[1] + q[2]) * u); g.stroke(); }
    return c.toDataURL('image/png');
  }, [px, pad, round]);
  const save = async (name, px, pad, round) => { const d = await draw(px, pad, round); fs.writeFileSync(path.join(__dirname, name), Buffer.from(d.split(',')[1], 'base64')); console.log(name); };
  await save('icon-512.png', 512, 0.06, true); await save('icon-192.png', 192, 0.06, true);
  await save('icon-maskable-512.png', 512, 0.24, false); await save('apple-touch-icon.png', 180, 0.08, false);
  await b.close();
})();
