// TUMBLEYARD — config.js
// Single source of truth for constants, colours and tool definitions.
// Every number the simulation, renderer and UI share lives here.
'use strict';

const TY_WIDTH = 1280;
const TY_HEIGHT = 800;
const TY_GROUND_Y = 742;
const TY_DT = 1 / 60;
const TY_GRAVITY_DEFAULT = 900;
const TY_ITERATIONS = 4;
const TY_DAMPING = 0.995;
const TY_MAX_PARTICLES = 420;
const TY_MAX_BODIES = 140;

// Seeded RNG (mulberry32). No Math.random / Date.now anywhere in sim or shot paths.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TY_COLORS = {
  skyTop: '#7ec8f2',
  skyMid: '#bfe6fb',
  skyBottom: '#fdeec8',
  sun: '#ffd94d',
  cloud: 'rgba(255,255,255,0.85)',
  groundTop: '#8a5a2b',
  groundFill: '#6b4423',
  grass: '#5da24a',
  wood: '#c98f4e',
  woodDark: '#9c6b32',
  woodLight: '#e0aa68',
  metal: '#8fa3b5',
  metalDark: '#5f7386',
  crate: '#d9a441',
  crateDark: '#a67c2e',
  ball: '#e4572e',
  wheel: '#3a3f4a',
  wheelHub: '#f2c14e',
  rope: '#7a5c33',
  pin: '#e8b93c',
  bomb: '#2b2b33',
  target: '#37b24d',
  targetStar: '#ffd94d',
  dust: 'rgba(190,160,120,0.7)',
  panel: 'rgba(20,28,38,0.82)',
  panelBorder: 'rgba(255,255,255,0.25)',
  text: '#f4f1e8',
  accent: '#ffd94d',
};

const TY_TOOLS = [
  { id: 'hand', label: 'Hand', key: 'H', hint: 'Drag parts around' },
  { id: 'box', label: 'Box', key: 'B', hint: 'Click to drop a crate' },
  { id: 'ball', label: 'Ball', key: 'N', hint: 'Click to drop a ball' },
  { id: 'plank', label: 'Plank', key: 'P', hint: 'Drag to set length + angle' },
  { id: 'wheel', label: 'Wheel', key: 'W', hint: 'Click to drop a wheel' },
  { id: 'pin', label: 'Pin', key: 'I', hint: 'Click a part to pin it' },
  { id: 'rope', label: 'Rope', key: 'R', hint: 'Click two points to tie' },
  { id: 'bomb', label: 'Bomb', key: 'X', hint: 'Click for a radial blast' },
  { id: 'eraser', label: 'Eraser', key: 'E', hint: 'Click a part to remove it' },
];

const TY_CHALLENGES = [
  { id: 'tower', name: 'Topple the Tower', desc: 'Knock the tower down', icon: '🏰' },
  { id: 'bridge', name: 'Bridge the Gap', desc: 'Drive the cart across', icon: '🌉' },
  { id: 'launch', name: 'Launch into Target', desc: 'Catapult the crate in', icon: '🎯' },
];

const TY_QUICK_BUILDS = [
  { id: 'tower', label: 'Tower' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'catapult', label: 'Catapult' },
];
