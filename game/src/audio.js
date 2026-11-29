// TUMBLEYARD — audio.js
// Tiny WebAudio synth: thuds, pops and clicks, no audio files.
// The context is created lazily on the first user gesture.
'use strict';

let audioCtx = null;
let audioMuted = false;

function ensureAudio() {
  if (audioCtx) return audioCtx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  } catch (e) {
    audioCtx = null;
  }
  return audioCtx;
}

function playTone(freq, duration, type, volume, slideTo) {
  if (audioMuted) return;
  const ctx = ensureAudio();
  if (!ctx || ctx.state === 'suspended') return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume || 0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  } catch (e) {
    // Audio is decoration; never break the game.
  }
}

function playThud(strength) {
  const s = Math.max(0.05, Math.min(1, strength || 0.3));
  playTone(110 + s * 40, 0.12 + s * 0.08, 'sine', 0.12 + s * 0.22, 55);
}

function playPop() {
  playTone(520, 0.09, 'triangle', 0.14, 880);
}

function playClick() {
  playTone(1400, 0.04, 'square', 0.06, 900);
}

function playSnap() {
  playTone(220, 0.16, 'sawtooth', 0.16, 70);
}

function playChime() {
  playTone(660, 0.18, 'sine', 0.14, 660);
  setTimeout(function () { playTone(880, 0.22, 'sine', 0.14, 880); }, 90);
  setTimeout(function () { playTone(1320, 0.3, 'sine', 0.12, 1320); }, 180);
}

function playBoom() {
  playTone(70, 0.5, 'sine', 0.3, 32);
  playTone(180, 0.25, 'sawtooth', 0.12, 50);
}

function toggleMute() {
  audioMuted = !audioMuted;
  return audioMuted;
}
