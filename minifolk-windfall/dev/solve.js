// Looks for a tool layout that fills a hill's order, by trying small changes to a starting layout and keeping the
// ones that sort more fruit. Used to make dev/solutions.js, the proof that every order can be filled.
//   node dev/solve.js <hill id> [tries] [seconds per try]       starts from dev/solutions.js if the hill is in it
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
global.window = global;
const js = f => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8');
vm.runInThisContext(['phys.js', 'data.js', 'sim.js'].map(js).join('\n;\n'), { filename: 'windfall-bundle.js' });
const SOL = require('./solutions.js');
const id = process.argv[2], tries = +process.argv[3] || 150, secs = +process.argv[4] || 60;
const hill = HILLS.find(h => h.id === id); if (!hill) { console.log('no such hill: ' + id); process.exit(1); }
const rnd = mulberry32(+process.argv[5] || 99), gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;

function score(tools, seed) {
  newGame(seed); S.best = HILLS.length - 1; enterHill(hill.idx); toolsClear();
  for (const t of tools) toolPlace(t[0], t[1], t[2], t[3] || 0);
  const got = hill.goal.map(() => 0); let stuck = 0, n = 0;
  for (let f = 0; f < secs * 60; f++) {
    simUpdate(1 / 60);
    for (const e of G.ev) { if (e.t === 'coin') { n++; if (e.right) for (let i = 0; i < hill.goal.length; i++) if (hill.goal[i].b === e.bk) got[i]++; } else if (e.t === 'stuck') stuck++; }
    G.ev.length = 0;
  }
  const part = got.map((g, i) => Math.min(1.5, g / hill.goal[i].n));
  return Math.min.apply(null, part) + 0.15 * part.reduce((a, b) => a + b, 0) / part.length - 0.01 * stuck;
}
const both = t => (score(t, 4242) + score(t, 777)) / 2;
function randomTool(type) { return [type, +(0.08 + rnd() * 1.04).toFixed(3), +(BOARD.top + 0.1 + rnd() * (BOARD.bot - BOARD.top - 0.15)).toFixed(3), TOOL[type].turn ? +((rnd() - 0.5) * 1.2).toFixed(2) : 0]; }
let best = SOL[id] ? SOL[id].map(t => t.slice()) : [];
if (!best.length) for (const type of TOOL_ORDER) for (let i = 0; i < (hill.tools[type] || 0); i++) best.push(randomTool(type));
let bs = both(best); console.log('start ' + bs.toFixed(3));
for (let k = 0; k < tries; k++) {
  const c = best.map(t => t.slice()), i = Math.floor(rnd() * c.length), t = c[i], big = rnd() < 0.15;
  if (big) c[i] = randomTool(t[0]);
  else { const sp = rnd() < 0.5 ? 0.02 : 0.07; t[1] = +Math.max(0.04, Math.min(1.16, t[1] + gauss() * sp)).toFixed(3); t[2] = +Math.max(BOARD.top, Math.min(BOARD.bot, t[2] + gauss() * sp)).toFixed(3); if (TOOL[t[0]].turn) t[3] = +(Math.round((t[3] + gauss() * 0.25) / (Math.PI / 36)) * Math.PI / 36).toFixed(4); }
  const s = both(c);
  if (s >= bs) { if (s > bs) console.log(k + ': ' + s.toFixed(3) + '  ' + JSON.stringify(c)); best = c; bs = s; }
}
console.log(id + ': ' + JSON.stringify(best) + ',   // ' + bs.toFixed(3));
