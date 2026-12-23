// main.js — Turbo Kart GP game loop and state machine: countdown,
// racing, pause and the finish podium. Wires keyboard + touch input
// to the player kart, drives the AI rivals, follows the action with a
// speed-aware camera and routes race events to banners and sounds.

import { WORLD, drawTrack } from './track.js';
import { ROSTER, TOTAL_LAPS, driveAI, placeOnGrid, positionOf, updateProgress } from './ai-racers.js';
import {
  createKart, createParticles, releaseDrift, separateKarts,
  spawnConfetti, speedOf, stepKart, stepParticles,
} from './kart-physics.js';
import { drawKart, drawParticles, drawSpeedLines } from './render.js';
import { drawCountdown, drawHUD, drawPaused, drawResults } from './hud.js';
import { KartAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const audio = new KartAudio();

const karts = ROSTER.map((def, slot) => createKart(def, slot));
const player = karts[0];

const state = {
  phase: 'countdown', // countdown | race | paused | finish
  karts, player,
  particles: createParticles(),
  raceTime: 0,
  countdown: 3.2,
  lastBeep: 4,
  message: '', messageColor: '#ffcf3f', messageUntil: 0,
  camera: { x: 980, y: 1420, zoom: 0.96, shake: 0 },
  frozen: false, // screenshot poses render one still frame
  time: 0,
};
window.__kart = state; // one-line handle for automated play tests

const input = { left: false, right: false, up: false, down: false, drift: false };
let wasDrifting = false;

function resetRace() {
  placeOnGrid(karts);
  state.particles.length = 0;
  state.phase = 'countdown';
  state.countdown = 3.2;
  state.lastBeep = 4;
  state.raceTime = 0;
  state.message = '';
  state.camera.x = player.x + 120;
  state.camera.y = player.y - 40;
  state.camera.zoom = 0.96;
}

function say(message, color = '#ffcf3f', seconds = 1.6) {
  state.message = message;
  state.messageColor = color;
  state.messageUntil = state.time + seconds;
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'padBoost' && ev.kart === player) {
      say('BOOST!', '#37c8ff', 1.0);
      audio.boostWhoosh();
      state.camera.shake = Math.max(state.camera.shake, 3);
    }
    if (ev.type === 'driftBoost' && ev.kart === player) {
      say('DRIFT BOOST!', '#ffb03a', 1.1);
      audio.boostWhoosh();
      state.camera.shake = Math.max(state.camera.shake, 4);
    }
    if (ev.type === 'lap' && ev.kart === player) {
      if (ev.lap === TOTAL_LAPS) { say('FINAL LAP!', '#ff8fb3', 2.0); audio.lapChime(true); }
      else { say(`LAP ${ev.lap}/${TOTAL_LAPS}`, '#ffffff', 1.6); audio.lapChime(false); }
    }
    if (ev.type === 'finish' && ev.kart === player) {
      state.phase = 'finish';
      const pos = positionOf(karts, player);
      audio.fanfare(pos === 1);
      spawnConfetti(state.particles, player.x, player.y - 30, 160);
      document.getElementById('again').style.display = 'block';
      setTouchVisible(false);
    }
  }
}

function drivePlayer() {
  player.steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  player.throttle = input.up ? 1 : input.down ? -1 : 0;
  const wantDrift = input.drift && player.steer !== 0 && speedOf(player) > 190;
  if (wantDrift) player.drifting = true;
  if (!input.drift && wasDrifting) {
    player.drifting = false;
    const events = [];
    releaseDrift(player, events);
    handleEvents(events);
  }
  if (!wantDrift && !input.drift) player.drifting = false;
  wasDrifting = player.drifting;
}

function step(dt) {
  state.time += dt;
  if (state.message && state.time > state.messageUntil && !state.frozen) state.message = '';

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const beepAt = Math.ceil(state.countdown - 0.2);
    if (beepAt < state.lastBeep && beepAt >= 0) {
      state.lastBeep = beepAt;
      audio.countdownBeep(beepAt === 0);
    }
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.raceTime = 0;
      karts.forEach((k) => { k.lapStart = 0; });
      say('GO!', '#39e75f', 1.1);
    }
  } else if (state.phase === 'race') {
    state.raceTime += dt;
    const events = [];
    drivePlayer();
    for (const kart of karts) {
      if (kart !== player && !kart.finished) driveAI(kart, dt, state.raceTime, player.progress);
      if (kart.releaseDrift) {
        kart.releaseDrift = false;
        releaseDrift(kart, events);
      }
      stepKart(kart, dt, state.particles, events);
    }
    separateKarts(karts);
    updateProgress(karts, state.raceTime, events);
    handleEvents(events);
  } else if (state.phase === 'finish') {
    // Rivals coast home behind the podium panel; confetti keeps falling.
    const events = [];
    for (const kart of karts) {
      kart.throttle = 0.35;
      if (kart !== player) driveAI(kart, dt, state.raceTime, player.progress);
      stepKart(kart, dt, state.particles, events);
    }
    updateProgress(karts, state.raceTime, events);
  }

  stepParticles(state.particles, dt);
  updateCamera(dt);
  audio.updateEngine(
    Math.min(1, speedOf(player) / 700),
    player.boostTime > 0,
    state.phase === 'race' || state.phase === 'countdown',
  );
}

function updateCamera(dt) {
  if (state.frozen) return;
  const look = 90 + speedOf(player) * 0.16;
  const tx = player.x + Math.cos(player.angle) * look;
  const ty = player.y + Math.sin(player.angle) * look;
  const k = 1 - Math.exp(-4.2 * dt);
  state.camera.x += (tx - state.camera.x) * k;
  state.camera.y += (ty - state.camera.y) * k;
  const targetZoom = state.phase === 'countdown' ? 0.94
    : 1.0 - Math.min(1, speedOf(player) / 760) * 0.13;
  state.camera.zoom += (targetZoom - state.camera.zoom) * (1 - Math.exp(-2 * dt));
  state.camera.shake *= Math.exp(-7 * dt);
  // Keep the view mostly inside the world so the edges stay pretty.
  const halfW = W / 2 / state.camera.zoom, halfH = H / 2 / state.camera.zoom;
  state.camera.x = Math.max(halfW - 260, Math.min(WORLD.w - halfW + 260, state.camera.x));
  state.camera.y = Math.max(halfH - 260, Math.min(WORLD.h - halfH + 260, state.camera.y));
}

function render() {
  const cam = state.camera;
  const shakeX = cam.shake ? (Math.random() - 0.5) * cam.shake * 2 : 0;
  const shakeY = cam.shake ? (Math.random() - 0.5) * cam.shake * 2 : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#57a83e';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawTrack(ctx, state.time);
  drawParticles(ctx, state.particles);
  // Painter's order by y so karts overlap naturally in the pack.
  [...karts].sort((a, b) => a.y - b.y).forEach((kart) => drawKart(ctx, kart, state.time));

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const view = {
    w: W, h: H, karts, player,
    raceTime: state.raceTime,
    position: positionOf(karts, player),
    phase: state.phase,
    message: state.message, messageColor: state.messageColor,
  };
  if (state.phase === 'countdown') {
    drawHUD(ctx, view);
    drawCountdown(ctx, W, H, state.countdown);
  } else if (state.phase === 'finish') {
    drawResults(ctx, view);
    // Confetti rains over the podium panel, not under its dimmer.
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    drawParticles(ctx, state.particles);
    ctx.restore();
  } else {
    drawHUD(ctx, view);
    if (state.phase === 'paused') drawPaused(ctx, W, H);
  }
  drawSpeedLines(ctx, W, H, player.boostTime > 0 && state.phase === 'race' ? 1 : 0, state.time);
}

// Fixed-step simulation (120 Hz substeps) so handling feels identical
// on 60 Hz and 144 Hz displays; rendering every animation frame.
let last = performance.now(), accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.frozen) { render(); return; }
  if (state.phase !== 'paused') {
    accumulator += dt;
    const stepSize = 1 / 120;
    while (accumulator >= stepSize) {
      step(stepSize);
      accumulator -= stepSize;
    }
  }
  render();
}

// --- input -----------------------------------------------------------

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift',
};

window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (KEYMAP[e.code]) { input[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyR') restart();
  if (e.code === 'KeyM') say(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', '#ffffff', 1.0);
  if (e.code === 'Enter' && state.phase === 'finish') restart();
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false;
});

function togglePause() {
  if (state.phase === 'race') state.phase = 'paused';
  else if (state.phase === 'paused') state.phase = 'race';
}

function setTouchVisible(visible) {
  document.querySelectorAll('.touch-btn, #pause-btn').forEach((b) => {
    b.style.display = visible ? '' : 'none';
  });
}

function restart() {
  document.getElementById('again').style.display = 'none';
  setTouchVisible(true);
  resetRace();
}

document.querySelectorAll('.touch-btn').forEach((btn) => {
  const key = btn.dataset.key;
  const on = (e) => { e.preventDefault(); audio.unlock(); input[key] = true; btn.classList.add('held'); };
  const off = (e) => { e.preventDefault(); input[key] = false; btn.classList.remove('held'); };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
});
document.getElementById('pause-btn').addEventListener('click', () => { audio.unlock(); togglePause(); });
document.getElementById('again').addEventListener('click', () => { audio.unlock(); restart(); });
canvas.addEventListener('pointerdown', () => audio.unlock());

// --- boot ------------------------------------------------------------

resetRace();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  applyShot(state, shot);
  document.querySelectorAll('.touch-btn').forEach((b) => { b.style.opacity = '0.55'; });
  if (shot === 'finish') setTouchVisible(false);
}
requestAnimationFrame(frame);
