// shots.js — deterministic screenshot poses (?shot=start|race|drift|
// finish). Each mode freezes a rich, story-telling frame: the grid
// under the countdown lights, a mid-pack boost on the home straight,
// a full-lock drift trailing smoke, and the finish podium. No random
// numbers: scenery, particles and rival placement are all seeded, so
// the same URL always renders the same frame.

import { N, nearestAnywhere, pointAt, seeded } from './track.js';
import { placeOnGrid } from './ai-racers.js';
import { spawnConfetti } from './kart-physics.js';

export const SHOT_NAMES = ['start', 'race', 'drift', 'finish'];

function poseKart(kart, index, lateral, speed, lap = 2) {
  const p = pointAt(index, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.index = ((Math.round(index) % N) + N) % N;
  kart.progress = (lap - 1) * N + index;
  kart.lap = lap;
  kart.steer = 0; kart.throttle = 1;
  kart.drifting = false; kart.driftCharge = 0; kart.boostTime = 0;
  kart.finished = false;
}

function flameTrail(state, kart, count, rnd) {
  const back = kart.angle + Math.PI;
  for (let i = 0; i < count; i++) {
    const d = 30 + i * 13;
    state.particles.push({
      kind: 'flame',
      x: kart.x + Math.cos(back) * d + (rnd() - 0.5) * 14,
      y: kart.y + Math.sin(back) * d + (rnd() - 0.5) * 14,
      vx: 0, vy: 0, life: 0.3 - i * 0.018, maxLife: 0.3,
      r: 15 - i * 0.7, hue: i % 2 ? '#37c8ff' : '#ffb03a',
    });
  }
}

function smokeTrail(state, kart, count, rnd) {
  // Smoke puffs laid back along the drift arc, growing and fading.
  for (let i = 0; i < count; i++) {
    const back = kart.angle + Math.PI + i * 0.045;
    const d = 26 + i * 17;
    state.particles.push({
      kind: 'smoke',
      x: kart.x + Math.cos(back) * d + (rnd() - 0.5) * 22,
      y: kart.y + Math.sin(back) * d + (rnd() - 0.5) * 22,
      vx: 0, vy: 0, life: 0.65 - i * 0.03, maxLife: 0.65,
      r: 10 + i * 2.6,
    });
  }
}

export function applyShot(state, name) {
  const { karts, player } = state;
  const rnd = seeded(1234);
  state.particles.length = 0;
  state.message = '';
  state.frozen = true;

  if (name === 'start') {
    placeOnGrid(karts);
    state.phase = 'countdown';
    state.countdown = 1.7; // two red lights lit
    state.raceTime = 0;
    state.camera.x = 900; state.camera.y = 1405; state.camera.zoom = 0.94;
  }

  if (name === 'race') {
    // Cover shot: lap 2 on the home straight, boosting past the tents
    // and grandstand in 2nd, hunting MIA down with the pack behind.
    const spots = [
      [62, -24, 640], [84, 34, 545], [47, 48, 555], [38, -58, 540],
      [26, 18, 530], [15, -40, 518], [4, 44, 505], [-8, -14, 492],
    ];
    karts.forEach((kart, i) => poseKart(kart, ...spots[i]));
    player.boostTime = 1.0;
    player.bestLap = 15.9; player.lastLap = 16.4; player.lapStart = 16.4;
    karts[2].steer = -0.5; karts[3].steer = 0.4;
    flameTrail(state, player, 11, rnd);
    smokeTrail(state, karts[3], 5, rnd);
    state.phase = 'race';
    state.raceTime = 33.1;
    state.message = 'BOOST!';
    state.messageColor = '#37c8ff';
    state.camera.x = player.x + 150; state.camera.y = player.y - 60;
    state.camera.zoom = 0.96;
  }

  if (name === 'drift') {
    // Full-lock drift through the top-left hairpin, charge nearly full.
    const hairpin = nearestAnywhere(430, 470).index;
    poseKart(player, hairpin, 6, 445, 3);
    player.angle += 0.58; // nose swung across the direction of travel
    player.steer = 1;
    player.drifting = true;
    player.driftCharge = 0.92;
    player.bestLap = 15.6; player.lastLap = 16.1;
    const rivals = [[-24, -52, 470], [-48, 36, 455], [-78, -14, 440],
      [-112, 44, 428], [-148, -44, 415], [-186, 12, 402], [-224, -20, 390]];
    rivals.forEach(([off, lat, spd], i) => poseKart(karts[i + 1], hairpin + off, lat, spd, 3));
    karts[1].drifting = true; karts[1].steer = 0.8; karts[1].angle += 0.4;
    smokeTrail(state, player, 15, rnd);
    smokeTrail(state, karts[1], 8, rnd);
    state.phase = 'race';
    state.raceTime = 44.3;
    state.message = 'DRIFT BOOST!';
    state.messageColor = '#ffb03a';
    state.camera.x = player.x + 40; state.camera.y = player.y + 30;
    state.camera.zoom = 1.0;
  }

  if (name === 'finish') {
    // The podium: you took the flag, confetti over the start gantry.
    const spots = [[26, 0], [2, 40], [-16, -42], [-38, 26],
      [-62, -30], [-88, 38], [-116, -16], [-146, 20]];
    karts.forEach((kart, i) => poseKart(kart, spots[i][0], spots[i][1], 300, 4));
    const times = [47.8, 48.7, 49.2, 49.6, 50.3, 50.9, 51.8, 52.4];
    karts.forEach((kart, i) => {
      kart.finished = true;
      kart.finishTime = times[i];
      kart.bestLap = 15.5 + i * 0.16;
    });
    state.phase = 'finish';
    state.raceTime = 47.8;
    const gantry = pointAt(0, 0);
    spawnConfetti(state.particles, gantry.x - 90, gantry.y - 60, 150, rnd);
    spawnConfetti(state.particles, player.x - 60, player.y - 40, 80, rnd);
    for (const p of state.particles) p.r *= 1.6;
    // Confetti hangs mid-air in the frozen frame: settle it once.
    for (const p of state.particles) {
      p.x += p.vx * 0.38; p.y += p.vy * 0.38 + 46; p.vy *= 0.3;
    }
    state.camera.x = 980; state.camera.y = 1410; state.camera.zoom = 0.94;
  }
  return state;
}
