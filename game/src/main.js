// Harborlight GP entry point: canvas scaling, keyboard/mouse/touch input,
// fixed-step loop, camera, and deterministic ?shot= scenes that stage the
// screenshots by actually simulating the race with an autopilot driver.

import { createRace, startCountdown, stepRace, aiControl, useItem } from './game.js';
import { render, VIEW } from './render.js';
import { initAudio, setMuted, muted, engine, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');

let difficulty = 1;
let race = createRace(seed, difficulty);
let paused = false;
let camera = { x: race.player.x, y: race.player.y };
const keys = new Set();
const touch = { left: false, right: false, gas: false, brake: false };

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function announce(text) { status.textContent = text; }

function newRace(autoStart = false) {
  race = createRace(seed, difficulty);
  paused = false;
  camera = { x: race.player.x, y: race.player.y };
  if (autoStart) startCountdown(race);
  announce(autoStart ? 'Race starting. Three laps, finish first.' : 'Harborlight GP title screen. Press Enter to race.');
}

function playerControl() {
  const left = keys.has('ArrowLeft') || keys.has('KeyA') || touch.left;
  const right = keys.has('ArrowRight') || keys.has('KeyD') || touch.right;
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: keys.has('ArrowUp') || keys.has('KeyW') || touch.gas,
    brake: keys.has('ArrowDown') || keys.has('KeyS') || touch.brake,
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  initAudio();
  if (event.repeat) return;
  keys.add(event.code);
  if (race.phase === 'title' && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    difficulty = Number(event.code.slice(-1)) - 1;
    race = createRace(seed, difficulty);
    sfx.click();
  }
  else if (event.code === 'Enter' && race.phase === 'title') { sfx.click(); newRace(true); }
  else if (event.code === 'KeyR' && race.phase !== 'title') { sfx.click(); newRace(true); }
  else if (event.code === 'KeyP' && (race.phase === 'race' || race.phase === 'countdown')) paused = !paused;
  else if (event.code === 'KeyM') setMuted(!muted);
  else if ((event.code === 'Space' || event.code === 'KeyE') && race.phase === 'race' && !paused) useItem(race, race.player);
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => { keys.clear(); touch.left = touch.right = touch.gas = touch.brake = false; });

// Touch / mouse buttons drawn by the browser layer: steer left/right on the
// left thumb, gas/brake/item on the right. A plain click starts the race.
function pointerZone(event) {
  const x = event.clientX / window.innerWidth, y = event.clientY / window.innerHeight;
  if (y < 0.55) return null;
  if (x < 0.16) return 'left';
  if (x < 0.32) return 'right';
  if (x > 0.86) return 'gas';
  if (x > 0.72) return 'brake';
  if (x > 0.58) return 'item';
  return null;
}
canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  if (race.phase === 'title') { sfx.click(); newRace(true); return; }
  if (race.phase === 'finished') { sfx.click(); newRace(true); return; }
  const zone = pointerZone(event);
  if (zone === 'item') useItem(race, race.player);
  else if (zone) touch[zone] = true;
  else touch.gas = true;
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
  canvas.addEventListener(type, () => { touch.left = touch.right = touch.gas = touch.brake = false; });
}

// --- Screenshot staging: simulate the real race, autopilot at the wheel. ---
function simulate(seconds, onStep) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    if (race.player.item && race.time > 4 && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) useItem(race, race.player);
    stepRace(race, aiControl(race, race.player, dt), dt);
    if (onStep) onStep(t);
  }
}

function stageShot(name) {
  newRace(true);
  if (name === 'grid') {
    race.countdown = 2.6; // lights lit, full grid behind the line
    stepRace(race, playerControl(), 1 / 60);
  } else if (name === 'cover' || name === 'race') {
    simulate(16.5);
    race.player.item = 'ROCKET';
    race.banners.length = 0;
  } else if (name === 'items') {
    simulate(34);
    race.player.item = 'BOOST';
    race.banners.length = 0;
    race.banners.push({ text: 'LAP 2 / 3', sub: 'Item boxes ahead', color: '#ffffff', t: 0.4, life: 2.4 });
  } else if (name === 'finish') {
    // Run the whole race for real; the autopilot crosses the line and the
    // results board shows the genuine standings and times.
    for (let t = 0; t < 150 && race.phase !== 'finished'; t += 1) simulate(1);
    const p = race.player;
    race.banners.length = 0;
    for (let i = 0; i < 90; i++) {
      race.particles.push({
        x: p.x + (race.rand() - 0.5) * 900, y: p.y - 260 + race.rand() * 420,
        vx: (race.rand() - 0.5) * 60, vy: 40 + race.rand() * 90, t: race.rand() * 0.5,
        life: 1.6, color: ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5'][i % 5], size: 6,
      });
    }
  }
  camera = { x: race.player.x, y: race.player.y };
}

if (shot) stageShot(shot);

// --- Fixed-step main loop. ---
let last = performance.now(), accumulator = 0, elapsed = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  let frameTime = Math.min(0.25, (now - last) / 1000);
  last = now;
  elapsed += frameTime;
  if (!paused && !shot) {
    accumulator += frameTime;
    while (accumulator >= STEP) {
      stepRace(race, playerControl(), STEP);
      for (const event of race.events) if (sfx[event]) sfx[event]();
      accumulator -= STEP;
    }
    engine(Math.min(1, Math.abs(race.player.speed) / 560), race.phase === 'race');
  }
  // Camera leads the player slightly toward the heading.
  const p = race.player;
  const lead = race.phase === 'title' ? 0 : 90;
  const targetX = p.x + Math.cos(p.angle) * lead;
  const targetY = p.y + Math.sin(p.angle) * lead;
  const blend = shot ? 1 : 1 - Math.exp(-5 * frameTime);
  camera.x += (targetX - camera.x) * blend;
  camera.y += (targetY - camera.y) * blend;

  const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d2b3e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - VIEW.width * scale) / 2, (canvas.height - VIEW.height * scale) / 2);
  render(ctx, race, camera, shot ? 12.5 : elapsed, paused);
  if (shot && !window.__shotReady) window.__shotReady = true;
}
requestAnimationFrame(frame);

// Hooks for the live play-test (read-only state + the same actions a player has).
window.__game = {
  get race() { return race; },
  get paused() { return paused; },
  start: () => newRace(true),
  restart: () => newRace(true),
  useItem: () => useItem(race, race.player),
  press: (code) => keys.add(code),
  release: (code) => keys.delete(code),
};
announce('Harborlight GP title screen. Press Enter to race.');
