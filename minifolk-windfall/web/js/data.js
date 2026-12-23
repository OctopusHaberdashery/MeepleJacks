// Minifolk Windfall — the numbers: produce, materials, tools, hills, the Shed.
// Lengths are metres, densities kg/m^3. The hill is a frame 1.2 m wide and 1.6 m tall; y runs down it.
'use strict';

const VERSION = '0.1';
const BOARD = { w: 1.2, h: 1.6, boughY: 0.115, dropY: 0.165, top: 0.24, bot: 1.34, rim: 1.40, sink: 1.47 };

// What each kind of produce is physically. r radius; rho density (under 998 floats); e bounce off something hard;
// k how firm it is (a firm thing makes the soft thing do the squashing); mu friction; crr rolling resistance;
// cd drag coefficient; off how far the heavy end is from the middle; inertia = I / m r^2 (hollow things turn slower).
const PROD = {
  apple:   { name: 'Apple', plural: 'Apples', r: 0.037, rho: 830, e: 0.42, k: 6, mu: 0.45, crr: 0.012, cd: 0.47, val: 2, col: '#d8463a', note: 'The plain honest one. Floats.' },
  plum:    { name: 'Plum', plural: 'Plums', r: 0.022, rho: 1060, e: 0.38, k: 3, mu: 0.42, crr: 0.012, cd: 0.47, val: 2, col: '#6a4a9a', note: 'Small and dense. Slips through gaps an apple rolls over. Sinks.' },
  orange:  { name: 'Orange', plural: 'Oranges', r: 0.039, rho: 930, e: 0.5, k: 2.5, mu: 0.5, crr: 0.012, cd: 0.5, val: 3, col: '#f5a020', note: 'Springy peel: a good bouncer.' },
  walnut:  { name: 'Walnut', plural: 'Walnuts', r: 0.021, rho: 640, e: 0.68, k: 30, mu: 0.32, crr: 0.008, cd: 0.5, val: 3, col: '#b08050', note: 'Hard shell. Bounces off wood and stone like a marble.' },
  tomato:  { name: 'Tomato', plural: 'Tomatoes', r: 0.033, rho: 995, e: 0.14, k: 1, mu: 0.6, crr: 0.03, cd: 0.47, val: 3, col: '#e8392e', note: 'Soft. Lands with a thud and stays where it is put.' },
  lantern: { name: 'Lantern Berry', plural: 'Lantern Berries', r: 0.025, rho: 130, e: 0.3, k: 0.8, mu: 0.5, crr: 0.02, cd: 0.8, val: 5, col: '#f08a2a', note: 'A berry in a paper husk, light as a moth. The wind takes it.' },
  pear:    { name: 'Pear', plural: 'Pears', r: 0.036, rho: 1045, e: 0.36, k: 5, mu: 0.45, crr: 0.015, cd: 0.47, off: 0.008, val: 4, col: '#b8c83a', note: 'Bottom-heavy, so it wobbles as it rolls. Sinks.' },
  melon:   { name: 'Melon', plural: 'Melons', r: 0.066, rho: 930, e: 0.3, k: 8, mu: 0.5, crr: 0.012, cd: 0.47, val: 9, col: '#8cc060', note: 'Over a kilo. Goes where it likes and opens trapdoors.' },
  coconut: { name: 'Coconut', plural: 'Coconuts', r: 0.05, rho: 880, e: 0.58, k: 40, mu: 0.5, crr: 0.012, cd: 0.5, val: 7, col: '#8a5a32', note: 'Heavy and hard. Knocks the rest about.' },
  pumpkin: { name: 'Pumpkin', plural: 'Pumpkins', r: 0.074, rho: 560, e: 0.3, k: 10, mu: 0.55, crr: 0.02, cd: 0.5, inertia: 0.6, val: 11, col: '#e8843a', note: 'Big and hollow, so slower down a ramp than a melon.' },
};
for (const k in PROD) { const p = PROD[k]; p.id = k; p.m = p.rho * 4 / 3 * Math.PI * p.r * p.r * p.r; }

// What things are made of: e bounce, k firmness, mu friction (a pair uses the geometric mean).
const MAT = {
  wood:   { id: 'wood', e: 0.5, k: 60, mu: 0.5 },
  stone:  { id: 'stone', e: 0.5, k: 300, mu: 0.6 },
  cap:    { id: 'cap', e: 0.9, k: 0.25, mu: 0.7 },       // a springcap mushroom: gives a lot and gives it nearly all back
  moss:   { id: 'moss', e: 0.05, k: 0.4, mu: 0.95 },
  ice:    { id: 'ice', e: 0.5, k: 100, mu: 0.004 },
  leaf:   { id: 'leaf', e: 0.3, k: 2, mu: 0.5 },
  wicker: { id: 'wicker', e: 0.2, k: 3, mu: 0.6 },
};

// The tools that can be picked up and put down. len is a plank's length; r its half-thickness or a round thing's radius.
const TOOL = {
  plank:  { name: 'Plank', kind: 'bar', len: 0.24, r: 0.010, mat: 'wood', turn: true, note: 'Fruit rolls along it.' },
  stake:  { name: 'Stake', kind: 'dot', r: 0.012, mat: 'wood', note: 'A peg to knock fruit aside.' },
  cap:    { name: 'Springcap', short: 'Cap', kind: 'dot', r: 0.038, mat: 'cap', note: 'A mushroom that bounces almost anything.' },
  moss:   { name: 'Moss Plank', short: 'Moss', kind: 'bar', len: 0.24, r: 0.011, mat: 'moss', turn: true, note: 'Kills a bounce dead.' },
  ice:    { name: 'Ice Plank', short: 'Ice', kind: 'bar', len: 0.24, r: 0.010, mat: 'ice', turn: true, note: 'Nothing grips it: fruit slides instead of rolling.' },
  seesaw: { name: 'See-saw', kind: 'seesaw', len: 0.30, r: 0.009, mat: 'wood', turn: false, note: 'Tips under whatever lands on it.' },
  pin:    { name: 'Pinwheel', short: 'Wheel', kind: 'pin', len: 0.075, r: 0.007, mat: 'wood', note: 'Spins freely and flicks fruit either way.' },
  fan:    { name: 'Bellows', kind: 'fan', r: 0.03, mat: 'wood', turn: true, len: 0.5, note: 'Blows. Light fruit goes with it, heavy fruit hardly notices.' },
};
const TOOL_ORDER = ['plank', 'stake', 'cap', 'moss', 'ice', 'seesaw', 'pin', 'fan'];

// ---------------------------------------------------------------- hills
// fixed pieces: { t, x, y, ... }
//   stake x y · clover x y · cap x y · beam x1 y1 x2 y2 [mat] [r] · trap x y len dir (hinge at x, y; dir 1 opens to the right)
//   seesaw x y · pin x y · wheel x y w (rad/s) [n paddles] [len] · water x0 x1 y0 (surface) yb0 yb1 (bed at x0 and x1) ux layer
const stake = (x, y) => ({ t: 'stake', x, y });
const clover = (x, y) => ({ t: 'clover', x, y });
const beam = (x1, y1, x2, y2, mat, r) => ({ t: 'beam', x1, y1, x2, y2, mat: mat || 'wood', r: r || 0.011 });
function pegRows(y0, dy, rows, x0, dx, cols, skip) {
  const out = [];
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols + (i % 2); k++) {
    const x = +(x0 + dx * k - (i % 2) * dx / 2).toFixed(3), y = +(y0 + dy * i).toFixed(3);
    if (x < 0.05 || x > 1.15) continue;
    if (skip && skip(x, y, i, k)) continue;
    out.push(stake(x, y));
  }
  return out;
}
// A grading ramp from (x1, y1) towards (x2, y2), cut into slats. cuts are [from, to] distances along it that are left
// open; after each gap the ramp carries on a step lower, so what is too big to fall in drops onto the next slat
// instead of having to climb out of the gap.
function slats(x1, y1, x2, y2, cuts, step, mat, r) {
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, out = []; let s = 0, drop = 0;
  for (const c of cuts.concat([[L, L]])) { if (c[0] > s + 0.001) out.push(beam(x1 + ux * s, y1 + uy * s + drop, x1 + ux * c[0], y1 + uy * c[0] + drop, mat, r || 0.009)); s = c[1]; drop += step || 0; }
  return out;
}

const HILLS = [
  {
    id: 'windfall', name: 'Windfall Hill', blurb: 'Where it all starts: one apple tree and a hill of stakes.',
    tip: 'Tap the bough to shake an apple loose. Drag a plank out of the toolbox to steer the fall.',
    mix: [['apple', 1]], bough: [0.2, 1.0], shaker: 0.6, wind: [0, 0.8],
    baskets: [{ x0: 0, x1: 0.4 }, { x0: 0.4, x1: 0.8, want: 'apple', name: 'Jam Pan' }, { x0: 0.8, x1: 1.2 }],
    goal: [{ b: 1, n: 12 }], reward: 40, tools: { plank: 2 },
    four: [1.13, 0.52],
    fixed: [].concat(pegRows(0.44, 0.15, 6, 0.15, 0.18, 6, (x, y) => Math.abs(y - 0.74) < 0.01 && (Math.abs(x - 0.33) < 0.01 || Math.abs(x - 0.87) < 0.01)), [clover(0.33, 0.74), clover(0.87, 0.74)]),
  },
  {
    id: 'clover', name: 'Clover Bank', blurb: 'Clover grows thick here, and a little luck goes a long way.',
    tip: 'Every clover a fruit brushes rings the Windfall Bell. Fill it and the whole tree lets go. The Marmalade Pot sits under a roof: come at it from the side.',
    mix: [['orange', 1]], bough: [0.15, 0.6], shaker: 0.4, wind: [0, 1],
    baskets: [{ x0: 0, x1: 0.28, dip: true, name: 'Lucky Dip' }, { x0: 0.28, x1: 0.58 }, { x0: 0.58, x1: 0.86 }, { x0: 0.86, x1: 1.2, want: 'orange', name: 'Marmalade Pot' }],
    goal: [{ b: 3, n: 30 }], reward: 90, tools: { plank: 2, cap: 1, pin: 1 },
    four: [0.075, 0.56],
    fixed: [beam(0.84, 1.13, 1.19, 1.0), beam(0.84, 1.13, 0.84, 1.2),
      clover(0.2, 0.5), clover(0.5, 0.48), clover(0.8, 0.52), clover(0.35, 0.72), clover(0.65, 0.74), clover(0.98, 0.72), clover(0.2, 0.96), clover(0.5, 0.94),
      stake(0.08, 0.72), stake(0.92, 0.36), stake(1.1, 0.5), stake(0.36, 1.14), stake(0.66, 1.0), stake(0.08, 1.14), stake(0.52, 1.24)],
  },
  {
    id: 'plum', name: 'Plum Lane', blurb: 'The grading ramp: what fits through the slats is a plum.',
    tip: 'Plums drop through the gaps and oranges roll on over them. The plums still need carrying to the Pie Dish.',
    mix: [['orange', 1], ['plum', 1]], bough: [0.06, 0.17], shaker: 0.11, wind: [0, 0.6],
    baskets: [{ x0: 0, x1: 0.3 }, { x0: 0.3, x1: 0.6 }, { x0: 0.6, x1: 0.9, want: 'plum', name: 'Pie Dish' }, { x0: 0.9, x1: 1.2, want: 'orange', name: 'Marmalade Pot' }],
    goal: [{ b: 2, n: 28 }, { b: 3, n: 28 }], reward: 160, tools: { plank: 3, stake: 1 },
    four: [0.74, 0.98],
    fixed: [].concat(slats(0.02, 0.5, 1.0, 0.673, [[0.24, 0.304], [0.404, 0.468], [0.568, 0.632], [0.732, 0.796]], 0.012), [clover(1.04, 1.0), clover(0.45, 1.26), clover(0.75, 1.26)]),
  },
  {
    id: 'nut', name: 'Nutcracker Steps', blurb: 'A stone step. Some things bounce off stone and some just sit down.',
    tip: 'Walnuts spring off the stone; tomatoes thud and trickle off the end. Use the difference.',
    mix: [['walnut', 1], ['tomato', 1]], bough: [0.08, 0.3], shaker: 0.18, wind: [0, 0.6],
    baskets: [{ x0: 0, x1: 0.28 }, { x0: 0.28, x1: 0.72, want: 'tomato', name: 'Sauce Pot' }, { x0: 0.72, x1: 1.2, want: 'walnut', name: 'Nut Sack' }],
    goal: [{ b: 1, n: 32 }, { b: 2, n: 32 }], reward: 260, tools: { plank: 2, stake: 2, cap: 1, moss: 1 },
    four: [1.1, 0.62],
    fixed: [beam(0.03, 0.62, 0.42, 0.7, 'stone', 0.016), beam(0.72, 0.98, 0.72, 1.4, 'wood', 0.012), clover(0.9, 0.7), clover(1.05, 0.9), clover(0.5, 1.2)],
  },
  {
    id: 'windy', name: 'Windy Ridge', blurb: 'Up where the wind never quite stops.',
    tip: 'The sock on the post shows the wind. It carries a Lantern Berry a long way and an apple hardly at all.',
    mix: [['apple', 1], ['lantern', 1]], bough: [0.08, 0.45], shaker: 0.3, wind: [6, 2.5],
    baskets: [{ x0: 0, x1: 0.42, want: 'apple', name: 'Jam Pan' }, { x0: 0.42, x1: 0.84 }, { x0: 0.84, x1: 1.2, want: 'lantern', name: 'Lantern String' }],
    goal: [{ b: 0, n: 36 }, { b: 2, n: 36 }], reward: 400, tools: { plank: 2, cap: 2, fan: 1 },
    four: [1.1, 0.62],
    fixed: [stake(0.62, 0.6), stake(0.8, 0.72), stake(0.98, 0.84), stake(0.56, 0.95), stake(0.9, 1.12), clover(0.7, 0.44), clover(1.08, 1.0), clover(0.74, 0.98), clover(0.2, 1.1)],
  },
  {
    id: 'melon', name: 'Melon Drop', blurb: 'The trapdoor holds an apple and gives way under a melon.',
    tip: 'The trapdoor is sprung: an apple rolls across, a melon drops through. The melons still need steering into their cart.',
    mix: [['apple', 3], ['melon', 2]], bough: [0.08, 0.3], shaker: 0.2, wind: [0, 0.8],
    baskets: [{ x0: 0, x1: 0.38 }, { x0: 0.38, x1: 0.84, want: 'melon', name: 'Melon Cart' }, { x0: 0.84, x1: 1.2, want: 'apple', name: 'Jam Pan' }],
    goal: [{ b: 1, n: 24 }, { b: 2, n: 40 }], reward: 600, tools: { plank: 2, seesaw: 1, stake: 1 },
    four: [0.68, 1.02],
    fixed: [beam(0.03, 0.56, 0.41, 0.62), { t: 'trap', x: 0.66, y: 0.655, len: 0.225, dir: -1, tilt: -0.15 }, beam(0.675, 0.658, 0.82, 0.68), clover(0.95, 0.62), clover(1.08, 0.84), clover(0.25, 0.9), clover(0.6, 1.2)],
  },
  {
    id: 'mill', name: 'The Millrace', blurb: 'Apples bob and pears go to the bottom.',
    tip: 'Get the fruit into the water. Apples float off over the weir; pears sink and roll out along the bed.',
    mix: [['apple', 1], ['pear', 1]], bough: [0.88, 1.08], shaker: 1.0, wind: [0, 0.6],
    baskets: [{ x0: 0, x1: 0.34, want: 'pear', name: 'Perry Barrel' }, { x0: 0.34, x1: 0.62 }, { x0: 0.62, x1: 0.9 }, { x0: 0.9, x1: 1.2, want: 'apple', name: 'Cider Press' }],
    goal: [{ b: 0, n: 40 }, { b: 3, n: 40 }], reward: 900, tools: { plank: 3, stake: 1, ice: 1 },
    four: [0.62, 0.64],
    fixed: [beam(0.24, 0.7, 0.24, 0.99), beam(0.9, 0.95, 0.14, 1.175), beam(0.9, 0.95, 0.9, 0.865), beam(0.9, 0.95, 0.9, 1.2),
      { t: 'water', x0: 0.24, x1: 0.96, y0: 0.78, yb0: 1.145, yb1: 0.932, ux: 0.45, layer: 0.1 }, clover(1.08, 1.05), clover(0.5, 0.5), clover(0.7, 0.4)],
  },
  {
    id: 'fair', name: 'The Harvest Fair', blurb: 'Every trick on one hill, and three cooks waiting at the bottom.',
    tip: 'The ramp grades plums, the trapdoor takes melons and the oranges roll on. Now get each to its own cook.',
    mix: [['orange', 2], ['plum', 2], ['melon', 1]], bough: [0.06, 0.15], shaker: 0.1, wind: [0, 1],
    baskets: [{ x0: 0, x1: 0.3, want: 'plum', name: 'Pie Dish' }, { x0: 0.3, x1: 0.62, want: 'melon', name: 'Melon Cart' }, { x0: 0.62, x1: 0.88, dip: true, name: 'Lucky Dip' }, { x0: 0.88, x1: 1.2, want: 'orange', name: 'Marmalade Pot' }],
    goal: [{ b: 0, n: 48 }, { b: 1, n: 24 }, { b: 3, n: 48 }], reward: 1500, tools: { plank: 4, stake: 2, cap: 1, moss: 1, pin: 1 },
    four: [0.1, 0.86],
    fixed: [].concat(slats(0.02, 0.44, 0.7094, 0.5616, [[0.22, 0.284], [0.384, 0.448], [0.548, 0.612]], 0.012), [{ t: 'trap', x: 0.9575, y: 0.634, len: 0.225, dir: -1, tilt: -0.15 }, beam(0.972, 0.637, 1.07, 0.652),
      clover(0.2, 1.1), clover(0.45, 0.95), clover(0.7, 1.22), clover(1.1, 0.4)]),
  },
];
for (let i = 0; i < HILLS.length; i++) HILLS[i].idx = i;

// ---------------------------------------------------------------- the Shed
const UPG = {
  hands:   { name: 'Quick Hands', icon: 'hands', desc: 'Shakers drop fruit 10% sooner.', max: 14, cost: l => Math.round(15 * Math.pow(1.55, l)) },
  ripe:    { name: 'Ripe Pickings', icon: 'ripe', desc: 'Every fruit sells for 20% more.', max: 25, cost: l => Math.round(25 * Math.pow(1.6, l)) },
  shakers: { name: 'Another Shaker', icon: 'shaker', desc: 'One more Minifolk up the tree.', max: 3, cost: l => [80, 600, 4000][l] },
  charm:   { name: 'Lucky Charm', icon: 'charm', desc: '+1 Luck, for good.', max: 20, cost: l => Math.round(40 * Math.pow(1.75, l)) },
  bell:    { name: 'Windfall Bell', icon: 'bell', desc: 'Two more fruit in every Windfall.', max: 8, cost: l => Math.round(60 * Math.pow(1.9, l)) },
  kit:     { name: 'Spare Plank', icon: 'plank', desc: 'One more plank in the toolbox, on every hill.', max: 3, cost: l => [150, 1200, 8000][l] },
};
const UPG_ORDER = ['hands', 'ripe', 'shakers', 'charm', 'bell', 'kit'];

const RULES = {
  shakeEvery: 3.4,        // seconds between a Shaker's drops, before Quick Hands
  handCool: 0.45,         // seconds between your own shakes
  wantMult: 3,            // the right fruit in a cook's basket
  wrongMult: 0.5,         // the wrong one
  goldMult: 5,            // a golden fruit, and it counts twice towards an order
  bellNeed: 12,           // clovers to a Windfall
  windfall: 8,            // fruit in one
  maxFruit: 60,
  stuckAfter: 2.5,        // seconds lying still before a fruit is given up on
  awayCap: 2 * 3600, awayRate: 0.5,
};
// Luck: the chance a fruit comes off the tree golden
function goldChance(luck) { return Math.min(0.4, 0.02 + 0.012 * luck); }
// Lucky Dip: what a fruit in the dip basket is multiplied by. Luck leans the draw towards the big ones.
const DIP = [1, 2, 3, 5, 10];
function dipDraw(luck, u) { const t = Math.pow(u, 1 + luck / 12); return t > 0.5 ? 1 : t > 0.24 ? 2 : t > 0.09 ? 3 : t > 0.02 ? 5 : 10; }
;(typeof window !== 'undefined' ? window : globalThis).__stage = ((typeof window !== 'undefined' ? window : globalThis).__stage || []).concat('data.js loaded');
