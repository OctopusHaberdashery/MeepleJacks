// Minifolk Windfall — sound, made on the spot. Every knock is pitched from a five-note scale and sized by how hard
// the fruit really hit, so a busy hill plays itself like a slow music box over the tune underneath.
'use strict';

const AUDIO = { ctx: null, master: null, sfx: null, mus: null, started: false, primed: false, on: { sfx: true, music: true }, last: {}, count: 0, countT: 0, nextBeat: 0, step: 0, fails: 0 };
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0];            // C D E G A
const note = i => SCALE[((i % 5) + 5) % 5] * Math.pow(2, Math.floor(i / 5));

// Called from every finished tap. Phones only let sound start from inside one, and can stop it again at any time
// (a call, the app switcher, the lock screen), so this keeps checking instead of running once.
AUDIO.unlock = function () {
  try { const s = navigator.audioSession; if (s && s.type !== 'playback') s.type = 'playback'; } catch (e) { }   // play as media, so the silent switch does not mute it
  try {
    if (!AUDIO.ctx && AUDIO.fails < 3) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { AUDIO.build(AUDIO.ctx = new AC()); } catch (e) { AUDIO.ctx = null; AUDIO.fails++; return; }
    }
    const c = AUDIO.ctx; if (!c) return;
    if (c.state !== 'running') { const p = c.resume(); if (p && p.catch) p.catch(() => { }); }
    if (!AUDIO.primed) { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); AUDIO.primed = c.state === 'running'; }
  } catch (e) { }
};
AUDIO.build = function (c) {
  AUDIO.master = c.createGain(); AUDIO.master.gain.value = 0.8; AUDIO.master.connect(c.destination);
  AUDIO.sfx = c.createGain(); AUDIO.sfx.connect(AUDIO.master);
  AUDIO.mus = c.createGain(); AUDIO.mus.connect(AUDIO.master);
  AUDIO.nbuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = AUDIO.nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  AUDIO.apply(); AUDIO.nextBeat = c.currentTime + 0.4; AUDIO.started = true;
};
AUDIO.apply = function () { if (!AUDIO.ctx) return; AUDIO.sfx.gain.value = AUDIO.on.sfx ? 0.9 : 0; AUDIO.mus.gain.value = AUDIO.on.music ? 0.32 : 0; };
AUDIO.suspend = function () { try { if (AUDIO.ctx && AUDIO.ctx.state === 'running') AUDIO.ctx.suspend(); } catch (e) { } };
AUDIO.resume = function () { try { if (AUDIO.ctx && AUDIO.ctx.state !== 'running') AUDIO.ctx.resume(); } catch (e) { } };
const audioOK = () => AUDIO.started && AUDIO.ctx.state === 'running';

function tone(dest, type, f0, f1, t, dur, vol, attack) {
  const c = AUDIO.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.03);
}
function noise(dest, t, dur, vol, freq, q, type) {
  const c = AUDIO.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = AUDIO.nbuf; s.loop = true;
  f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
  g.gain.setValueAtTime(Math.max(0.0002, vol), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
// no more than a handful of knocks in any twentieth of a second, and none of one kind on top of itself
function allow(key, gap) { const t = AUDIO.ctx.currentTime; if (t - AUDIO.countT > 0.05) { AUDIO.countT = t; AUDIO.count = 0; } if (AUDIO.count >= 5 || t - (AUDIO.last[key] || 0) < gap) return false; AUDIO.last[key] = t; AUDIO.count++; return true; }

// a fruit of this kind hit something made of mat at v m/s
function sndHit(mat, kind, v) {
  if (!audioOK() || v < 0.35) return;
  const P = PROD[kind] || PROD.apple, vol = Math.min(0.5, 0.04 + v * v * 0.02), t = AUDIO.ctx.currentTime, big = P.r / 0.037;
  if (!allow(mat + kind, 0.03)) return;
  const n = note(7 + Math.round((1 / big - 1) * 4) + Math.floor(Math.random() * 3));
  if (mat === 'cap') { tone(AUDIO.sfx, 'sine', 170 / big, 430 / big, t, 0.22, vol * 1.3); tone(AUDIO.sfx, 'triangle', n / 2, n, t, 0.12, vol * 0.4); }
  else if (mat === 'leaf') { /* the clover rings its own bell */ }
  else if (mat === 'stone') { noise(AUDIO.sfx, t, 0.03, vol * 1.1, 3200, 1.2); tone(AUDIO.sfx, 'triangle', n * 2, n * 2, t, 0.06, vol * 0.5); }
  else if (mat === 'ice') { tone(AUDIO.sfx, 'sine', n * 4, n * 4, t, 0.25, vol * 0.35); noise(AUDIO.sfx, t, 0.02, vol * 0.5, 5200, 2); }
  else if (mat === 'moss') { noise(AUDIO.sfx, t, 0.07, vol * 0.9, 320, 0.8, 'lowpass'); }
  else if (mat === 'fruit') { tone(AUDIO.sfx, 'sine', 150 / big, 80 / big, t, 0.08, vol * 1.2); noise(AUDIO.sfx, t, 0.03, vol * 0.4, 700, 0.8); }
  else { noise(AUDIO.sfx, t, 0.035, vol, 1500 / Math.sqrt(big), 1.4); tone(AUDIO.sfx, 'triangle', n, n * 0.98, t, 0.09, vol * 0.7); if (P.e < 0.2) tone(AUDIO.sfx, 'sine', 110, 60, t, 0.1, vol); }
}
function sndClover(n) { if (!audioOK() || !allow('clover', 0.04)) return; const t = AUDIO.ctx.currentTime, f = note(10 + (n % 10)); tone(AUDIO.sfx, 'sine', f, f, t, 0.6, 0.2); tone(AUDIO.sfx, 'sine', f * 2.01, f * 2.01, t, 0.35, 0.08); tone(AUDIO.sfx, 'sine', f * 3, f * 3, t, 0.15, 0.04); }
function sndCoin(right, gold, wrong) {
  if (!audioOK() || !allow('coin', 0.04)) return; const t = AUDIO.ctx.currentTime;
  noise(AUDIO.sfx, t, 0.05, 0.12, 500, 0.7, 'lowpass');
  if (wrong) { tone(AUDIO.sfx, 'triangle', 240, 190, t + 0.02, 0.16, 0.12); return; }
  const base = right ? 12 : 10; tone(AUDIO.sfx, 'triangle', note(base), note(base), t + 0.02, 0.12, 0.14); if (right) tone(AUDIO.sfx, 'triangle', note(base + 2), note(base + 2), t + 0.09, 0.18, 0.14);
  if (gold) for (let i = 0; i < 4; i++) tone(AUDIO.sfx, 'sine', note(15 + i * 2), note(15 + i * 2), t + 0.12 + i * 0.06, 0.25, 0.1);
}
function sndArp(notes, gap, vol, type) { if (!audioOK()) return; const t = AUDIO.ctx.currentTime; notes.forEach((n, i) => { tone(AUDIO.sfx, type || 'triangle', note(n), note(n), t + i * gap, 0.4, vol || 0.16); tone(AUDIO.sfx, 'sine', note(n) * 2, note(n) * 2, t + i * gap, 0.2, (vol || 0.16) * 0.4); }); }
function sndWindfall() { sndArp([5, 7, 9, 10, 12, 14, 15, 17], 0.07, 0.17); if (audioOK()) noise(AUDIO.sfx, AUDIO.ctx.currentTime, 1.2, 0.08, 4200, 0.6, 'highpass'); }
function sndFour() { sndArp([10, 12, 14, 15, 17, 19, 20], 0.09, 0.2, 'sine'); }
function sndDone() { sndArp([5, 7, 9, 12, 10, 12, 14, 17], 0.11, 0.2); }
function sndBuy() { sndArp([12, 14, 17], 0.06, 0.16); }
function sndTick(up) { if (!audioOK() || !allow('tick', 0.03)) return; const t = AUDIO.ctx.currentTime; tone(AUDIO.sfx, 'triangle', up ? 660 : 520, up ? 880 : 440, t, 0.07, 0.1); }
function sndDrop() { if (!audioOK() || !allow('drop', 0.05)) return; const t = AUDIO.ctx.currentTime; noise(AUDIO.sfx, t, 0.09, 0.05, 2600, 0.7); tone(AUDIO.sfx, 'sine', 420, 300, t, 0.07, 0.05); }
function sndSplash(v) { if (!audioOK() || !allow('splash', 0.08)) return; const t = AUDIO.ctx.currentTime, vol = Math.min(0.3, 0.06 + v * 0.06); noise(AUDIO.sfx, t, 0.28, vol, 900, 0.6, 'lowpass'); noise(AUDIO.sfx, t + 0.03, 0.2, vol * 0.6, 3000, 0.8); tone(AUDIO.sfx, 'sine', 260, 90, t, 0.16, vol * 0.7); }
function sndPoof() { if (!audioOK() || !allow('poof', 0.1)) return; const t = AUDIO.ctx.currentTime; noise(AUDIO.sfx, t, 0.14, 0.08, 1200, 0.5); tone(AUDIO.sfx, 'sine', 500, 250, t, 0.12, 0.07); }

// the tune: a thumb piano wandering over four chords, with a soft bass on the first beat of each bar
const TUNE = { chords: [[0, 2, 4], [4, 5, 7], [3, 5, 7], [1, 3, 4]], beat: 0.43 };
AUDIO.tick = function () {
  if (!audioOK()) return; const c = AUDIO.ctx;
  if (AUDIO.nextBeat < c.currentTime - 1) AUDIO.nextBeat = c.currentTime + 0.1;
  while (AUDIO.nextBeat < c.currentTime + 0.25) {
    const t = AUDIO.nextBeat, s = AUDIO.step++, bar = Math.floor(s / 8) % 4, ch = TUNE.chords[bar], h = hash2(s, Math.floor(s / 32), 11);
    if (s % 8 === 0) tone(AUDIO.mus, 'sine', note(ch[0]) / 2, note(ch[0]) / 2, t, 1.5, 0.3, 0.03);
    if (h < 0.62 || s % 4 === 0) { const n = ch[Math.floor(h * 97) % 3] + 5 + (h > 0.4 && h < 0.5 ? 5 : 0), f = note(n); tone(AUDIO.mus, 'sine', f, f, t, 0.7, 0.2); tone(AUDIO.mus, 'sine', f * 3, f * 3, t, 0.12, 0.05); }
    AUDIO.nextBeat += TUNE.beat / 2;
  }
};
;(window.__stage = window.__stage || []).push('audio.js loaded');
