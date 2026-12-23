// A tool layout for each hill that fills its order: [tool, x, y, angle]. Not the only way and not the best one,
// just the proof that there is one. dev/trial.js plays them (node dev/trial.js 180 all solved); dev/solve.js made them.
module.exports = {
  clover: [['plank', 0.68, 1.27, 0.26], ['plank', 0.47, 1.15, 0.3], ['cap', 0.3, 1.2, 0]],
  plum: [["plank",0.329,1.015,0.5236],["plank",1.065,0.62,0.6109],["plank",0.185,1.34,-0.6981],["stake",0.467,0.8,0]],
  nut: [["plank",0.498,0.561,0],["plank",0.835,0.795,0.2618],["stake",0.625,1.135,0],["stake",0.554,0.767,0],["cap",0.589,1.102,0]],
  windy: [["plank",0.506,0.854,0.6109],["plank",0.326,1.077,-0.6981],["cap",0.596,1.319,0],["cap",0.738,1.295,0]],
  melon: [["plank",0.182,1.13,0.2618],["plank",0.626,0.241,0],["stake",0.082,0.343,0],["seesaw",0.728,0.989,0]],
  mill: [['plank', 0.98, 0.5, -0.35]],
  fair: [["plank",0.839,0.997,0.6109],["plank",0.255,0.695,-0.0873],["plank",0.875,0.309,0.1745],["plank",0.064,0.475,0],["stake",0.633,0.706,0],["stake",0.056,0.52,0],["cap",0.501,0.65,0]],
};
