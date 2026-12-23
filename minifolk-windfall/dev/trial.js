// Where does the fruit go? Plays each hill headless and counts what lands in which basket.
//   node dev/trial.js [seconds] [hill id] [solved]     "solved" puts the reference tools (dev/solutions.js) on the hill first
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
global.window = global;
const js = f => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8');
vm.runInThisContext(['phys.js', 'data.js', 'sim.js'].map(js).join('\n;\n'), { filename: 'windfall-bundle.js' });
const SOL = require('./solutions.js');
const secs = +process.argv[2] || 120, only = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3] : null, solved = process.argv.includes('solved');

function trial(idx, secs, tools) {
  newGame(12345 + idx); S.best = HILLS.length - 1; enterHill(idx); toolsClear();
  for (const t of tools || []) if (!toolPlace(t[0], t[1], t[2], t[3] || 0)) console.log('   (could not place ' + t[0] + ')');
  const hill = G.hill, tally = {}, t0 = Date.now(); let doneAt = null, four = null, falls = [], born = new Map();
  for (const m of hill.mix) tally[m[0]] = { n: 0, stuck: 0, lost: 0, b: hill.baskets.map(() => 0) };
  for (let f = 0; f < secs * 60; f++) {
    simUpdate(1 / 60);
    for (const e of G.ev) {
      if (e.t === 'coin') tally[e.kind].b[e.bk]++;
      else if (e.t === 'stuck') tally[e.kind].stuck++;
      else if (e.t === 'done' && doneAt == null) doneAt = G.t;
      else if (e.t === 'four') four = G.t;
    }
    G.ev.length = 0;
  }
  console.log('\n' + hill.name + (tools && tools.length ? '  [with ' + tools.length + ' tools]' : '  [bare]') + '   order filled: ' + (doneAt ? doneAt.toFixed(0) + ' s' : 'not in ' + secs + ' s') +
    '   four-leaf: ' + (four ? four.toFixed(0) + ' s' : 'no') + '   coins ' + S.coins + '   windfalls ' + S.stats.windfalls + '   (' + (Date.now() - t0) + ' ms)');
  console.log('   baskets: ' + hill.baskets.map((b, i) => i + '=' + (b.want || (b.dip ? 'dip' : 'any'))).join('  '));
  for (const k in tally) { const q = tally[k]; console.log('   ' + k.padEnd(8) + q.b.map((n, i) => (hill.baskets[i].want === k ? '[' + n + ']' : String(n)).padStart(5)).join('') + '   stuck ' + q.stuck); }
  return doneAt;
}
for (const h of HILLS) if (!only || h.id === only) trial(h.idx, secs, solved ? SOL[h.id] : null);
