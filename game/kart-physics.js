// kart-physics.js — arcade kart handling: velocity split into forward
// and sideways parts, grip that lets go when you drift, boost pads and
// drift-charge boosts, grass slowdown, and the particle pool for drift
// smoke, boost flames and confetti.

import { BOOST_PADS, TRACK_HALF, nearestIndex } from './track.js';

export const TUNING = {
  accel: 430, // px/s^2 under power
  brake: 620,
  reverseMax: 150,
  topSpeed: 560, // px/s on asphalt (~112 km/h on the HUD)
  boostSpeed: 760,
  grassTop: 235,
  turnRate: 2.55, // rad/s at full lock and speed
  grip: 7.5, // how fast sideways velocity is killed, per second
  driftGrip: 1.15,
};

export function createKart(def, slot) {
  return {
    ...def,
    slot,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    steer: 0, throttle: 0, drifting: false, driftCharge: 0,
    boostTime: 0, offTrack: false, finished: false, finishTime: 0,
    index: 0, progress: -slot, lap: 1, lapStart: 0, bestLap: 0, lastLap: 0,
    wheelSpin: 0, squash: 0,
  };
}

export function speedOf(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
}

// One physics step for any kart (player or AI): the driver modules only
// set steer/throttle/drift intent; this turns intent into motion.
export function stepKart(kart, dt, particles, events) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;

  const near = nearestIndex(kart.x, kart.y, kart.index);
  kart.index = near.index;
  kart.offTrack = near.dist > TRACK_HALF - 6;

  // Steering bites harder with speed, and a drift swings the nose
  // further while the kart keeps sliding along its old heading.
  const speedFactor = Math.min(1, Math.abs(fwd) / 240);
  const driftBonus = kart.drifting ? 1.45 : 1;
  kart.angle += kart.steer * TUNING.turnRate * driftBonus * speedFactor * dt * (fwd < 0 ? -1 : 1);

  const boosting = kart.boostTime > 0;
  if (boosting) kart.boostTime -= dt;
  let top = boosting ? TUNING.boostSpeed : TUNING.topSpeed;
  if (kart.offTrack && !boosting) top = TUNING.grassTop;

  if (kart.throttle > 0) {
    const power = boosting ? TUNING.accel * 1.9 : TUNING.accel;
    fwd += power * kart.throttle * dt * (fwd < top ? 1 : 0.12);
  } else if (kart.throttle < 0) {
    if (fwd > 12) fwd -= TUNING.brake * dt;
    else fwd = Math.max(-TUNING.reverseMax, fwd + TUNING.accel * 0.55 * kart.throttle * dt);
  }
  // Drag: gentle on asphalt, hungry on grass, plus a soft top-speed cap.
  const drag = kart.offTrack ? 1.5 : 0.32;
  fwd -= fwd * drag * dt * (Math.abs(fwd) > top ? 2.6 : 1);
  if (kart.drifting) fwd -= fwd * 0.16 * dt;

  // Grip: sideways velocity decays; drifting lets it live, which is
  // what makes the kart travel sideways and charge the boost.
  const grip = kart.drifting ? TUNING.driftGrip : TUNING.grip;
  lat *= Math.exp(-grip * dt);
  if (kart.drifting && Math.abs(fwd) > 200) {
    kart.driftCharge = Math.min(1, kart.driftCharge + dt * 0.55);
    spawnSmoke(kart, particles);
  }

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += fwd * dt * 0.06;
  kart.squash *= Math.exp(-6 * dt);

  if (boosting) spawnFlames(kart, particles);
  checkBoostPads(kart, events);
}

// Releasing a charged drift fires the boost — the core skill move.
export function releaseDrift(kart, events) {
  if (kart.driftCharge > 0.35) {
    kart.boostTime = Math.max(kart.boostTime, 0.7 + kart.driftCharge * 1.1);
    kart.squash = 1;
    if (events) events.push({ type: 'driftBoost', kart, charge: kart.driftCharge });
  }
  kart.driftCharge = 0;
}

function checkBoostPads(kart, events) {
  for (const pad of BOOST_PADS) {
    const d2 = (kart.x - pad.x) ** 2 + (kart.y - pad.y) ** 2;
    if (d2 < 52 * 52 && kart.boostTime < 0.9) {
      kart.boostTime = 1.15;
      kart.squash = 1;
      if (events) events.push({ type: 'padBoost', kart });
    }
  }
}

// Soft kart-to-kart contact: push overlapping karts apart and trade a
// little speed, so the pack jostles instead of ghosting through.
export function separateKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 46) {
        const push = (46 - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        a.squash = Math.max(a.squash, 0.5);
        b.squash = Math.max(b.squash, 0.5);
      }
    }
  }
}

// --- particles -------------------------------------------------------

export function createParticles() {
  return [];
}

function spawnSmoke(kart, particles) {
  const back = kart.angle + Math.PI;
  for (const side of [-1, 1]) {
    particles.push({
      kind: 'smoke',
      x: kart.x + Math.cos(back) * 20 - Math.sin(kart.angle) * side * 17,
      y: kart.y + Math.sin(back) * 20 + Math.cos(kart.angle) * side * 17,
      vx: -kart.vx * 0.12 + (Math.random() - 0.5) * 40,
      vy: -kart.vy * 0.12 + (Math.random() - 0.5) * 40,
      life: 0.65, maxLife: 0.65, r: 7 + Math.random() * 8,
    });
  }
}

function spawnFlames(kart, particles) {
  const back = kart.angle + Math.PI;
  particles.push({
    kind: 'flame',
    x: kart.x + Math.cos(back) * 26 + (Math.random() - 0.5) * 10,
    y: kart.y + Math.sin(back) * 26 + (Math.random() - 0.5) * 10,
    vx: Math.cos(back) * 260 - kart.vx * 0.25,
    vy: Math.sin(back) * 260 - kart.vy * 0.25,
    life: 0.3, maxLife: 0.3, r: 11 + Math.random() * 9,
    hue: Math.random() > 0.5 ? '#37c8ff' : '#ffb03a',
  });
}

export function spawnConfetti(particles, x, y, count, rnd = Math.random) {
  const colors = ['#e23b3b', '#ffcf3f', '#3fa7ff', '#7ee081', '#ff8fb3', '#ffffff'];
  for (let i = 0; i < count; i++) {
    particles.push({
      kind: 'confetti', x, y,
      vx: (rnd() - 0.5) * 520, vy: -140 - rnd() * 340,
      life: 1.6 + rnd(), maxLife: 2.4, r: 4 + rnd() * 5,
      hue: colors[Math.floor(rnd() * colors.length)], spin: rnd() * 9,
    });
  }
}

export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'smoke') { p.r += 26 * dt; p.vx *= 0.94; p.vy *= 0.94; }
    if (p.kind === 'confetti') { p.vy += 330 * dt; p.vx *= 0.985; }
  }
}
