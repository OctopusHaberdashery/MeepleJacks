// A bot that plays the whole game headless: every hill in turn with its reference tools (dev/solutions.js), buying
// whatever the Shed offers as soon as it can afford it, and checking that a save comes back as it went out.
//   node dev/run-bot.js [seed]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
global.window = global;
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const js = f => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8');
vm.runInThisContext(['phys.js', 'data.js', 'sim.js'].map(js).join('\n;\n'), { filename: 'windfall-bundle.js' });
const SOL = require('./solutions.js');

let bad = 0; const check = (ok, what) => { if (!ok) { bad++; console.log('  FAILED: ' + what); } };
newGame(+process.argv[2] || 2026);
let total = 0;
for (let i = 0; i < HILLS.length; i++) {
  check(hillOpen(i), HILLS[i].name + ' should be open');
  enterHill(i); toolsClear();
  for (const t of SOL[HILLS[i].id] || []) check(!!toolPlace(t[0], t[1], t[2], t[3] || 0), 'placing a ' + t[0] + ' on ' + HILLS[i].name);
  const t0 = S.time, c0 = S.coins; let done = false, peak = 0, bought = 0, worst = 0;
  for (let f = 0; f < 15 * 60 * 60 && !done; f++) {
    simUpdate(1 / 60);
    for (const e of G.ev) if (e.t === 'done') done = true;
    G.ev.length = 0;
    if (G.fruits.length > peak) peak = G.fruits.length;
    for (const fr of G.fruits) { const b = fr.b, v = Math.hypot(b.vx, b.vy); if (v > worst) worst = v; check(isFinite(b.x) && isFinite(b.y), 'a fruit left the world of numbers'); }
    if (f % 60 === 0) for (const k of UPG_ORDER) if (canBuy(k) && buy(k)) bought++;
  }
  check(done, HILLS[i].name + ': order filled within 15 minutes');
  total += S.time - t0;
  console.log((i + 1) + '. ' + HILLS[i].name.padEnd(18) + (done ? 'order filled in ' + String(Math.round(S.time - t0)).padStart(4) + ' s' : 'NOT FILLED') + '   coins +' + String(S.coins - c0).padStart(5) + '   bought ' + bought + '   most fruit at once ' + peak + '   fastest ' + worst.toFixed(1) + ' m/s');
}
// saving: what comes back must be what went out
saveGame(); const before = JSON.stringify(S);
check(loadGame(), 'the save loads'); S.last = JSON.parse(before).last;
check(JSON.stringify(S) === before, 'the save comes back unchanged');
check(G.tools.length === (SOL[G.hill.id] || []).length, 'the tools are back on the hill');
console.log('\nwhole game: ' + Math.round(total / 60) + ' min of hill time, ' + S.stats.fruit + ' fruit shaken down, ' + S.stats.gold + ' golden, ' + S.stats.windfalls + ' windfalls, ' + S.stats.lost + ' lost, Luck ' + luck() + ', ' + Math.round(S.stats.earned) + ' coins earned');
console.log(bad ? bad + ' PROBLEMS' : 'all good');
process.exit(bad ? 1 : 0);
