// Minifolk Windfall — boot, the frame loop, and what happens when the phone is folded, turned or put away.
'use strict';

// ?dev=N runs the hill N times faster, ?hill=K jumps to hill K with everything open, ?play skips the title: all for testing
const QS = k => { const m = new RegExp('[?&]' + k + '(?:=([^&]*))?').exec(location.search); return m ? (m[1] == null ? '' : m[1]) : null; };
const DEV = Math.max(0, +QS('dev') || 0);
let lastT = 0, hidden = false, saveT = 0, fitT = 0;

function buildTitle() {
  $('titleFolk').innerHTML = [['apple', '#d8463a'], ['plum', '#4f7fb8'], ['orange', '#5aa335'], ['pear', '#f2c23a'], ['walnut', '#8a5a32']].map(f => `<img src="${figureURL(f[0], f[1])}" alt="">`).join('');
  const had = hasSaveLoaded;
  $('titleMenu').innerHTML = `<button class="btn green" id="playBtn">${had ? 'Carry on' : 'Play'}</button>`;
  $('playBtn').addEventListener('click', () => { AUDIO.unlock(); startGame(); });
}
let hasSaveLoaded = false;
function startGame() {
  UI.inGame = true; document.body.classList.remove('title');
  $('title').classList.add('hidden'); document.querySelector('.ver').classList.add('hidden');
  UI.coins = S.coins; refit(); sndTick(true);
  if (G.away) { const a = G.away; G.away = null; setTimeout(() => toast(`${ico('coin')} While you were away the Minifolk gathered <b>${fmt(a.coins)}</b> coins.`, 6000), 500); setTimeout(hillHello, 3000); }
  else setTimeout(hillHello, 500);
  saveGame();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (hidden) { lastT = now; return; }
  let dt = (now - lastT) / 1000; lastT = now;
  if (!(dt > 0)) return;
  dt = Math.min(dt, 0.1);
  // the physics runs at its own fixed step whatever the screen does: 60 Hz, 120 Hz or a dropped frame
  if (DEV > 1) { for (let i = 0; i < DEV; i++) { simUpdate(dt, 60); drain(i === DEV - 1); } }
  else { simUpdate(dt, 60); drain(true); }
  if (UI.inGame) updateHud(dt);
  fxUpdate(dt); render(dt); AUDIO.tick();
  if (UI.inGame) { saveT += dt; if (saveT > 15) { saveT = 0; saveGame(); } }
  if (fitT > 0) { fitT -= dt; if (fitT <= 0) refit(); }
}
function drain(show) {
  if (show) for (const e of G.ev) { try { onGameEvent(e); } catch (err) { console.error(err); } }
  else for (const e of G.ev) if (e.t === 'done' || e.t === 'four') { try { onGameEvent(e); } catch (err) { console.error(err); } }
  G.ev.length = 0;
}

function boot() {
  __stage.push('boot');
  V.cv = $('game'); V.g = V.cv.getContext('2d');
  loadSettings();
  try { hasSaveLoaded = loadGame(); } catch (e) { console.error(e); hasSaveLoaded = false; }
  if (!hasSaveLoaded) newGame();
  const hq = QS('hill'); if (hq != null) { S.best = HILLS.length - 1; enterHill(Math.max(0, Math.min(HILLS.length - 1, (+hq || 1) - 1))); if (QS('coins')) S.coins = +QS('coins'); }
  __stage.push('game ready');
  buildHud(); bindInput(); buildTitle();
  __stage.push('hud ready');
  refit();
  // folding, unfolding and turning all arrive as a resize; the bars need a frame to settle before they are measured
  const again = () => { refit(); fitT = 0.25; };
  window.addEventListener('resize', again); window.addEventListener('orientationchange', again);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', again);
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    if (hidden) { if (UI.inGame) saveGame(); AUDIO.suspend(); } else { lastT = performance.now(); AUDIO.resume(); }
  });
  window.addEventListener('pagehide', () => { if (UI.inGame) saveGame(); });
  window.__booted = true; $('loading').classList.add('hidden');
  if (QS('play') != null || hq != null) startGame();
  lastT = performance.now(); requestAnimationFrame(frame);
  __stage.push('running');
}
try { boot(); } catch (e) { console.error(e); if (window.__bootError) window.__bootError(e); }
