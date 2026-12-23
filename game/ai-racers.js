// ai-racers.js — the seven rival drivers and race bookkeeping: who is
// ahead (unwrapped centreline progress), lap counting, live standings
// and the final classification. AI karts chase a lookahead point on the
// racing line, brake for bends and drift the hairpins like the player.

import { N, bendAhead, pointAt } from './track.js';
import { forwardSpeed } from './kart-physics.js';

// The grid: you plus seven named rivals, each with a kart colour, a
// helmet colour and a skill level (top-speed factor + cornering nerve).
export const ROSTER = [
  { name: 'YOU', color: '#e23b3b', dark: '#8f1d1d', helmet: '#ffffff', skill: 1, player: true },
  { name: 'MIA', color: '#ff8fb3', dark: '#c2547c', helmet: '#17324f', skill: 0.985 },
  { name: 'LEO', color: '#3fa7ff', dark: '#1d5f9e', helmet: '#ffcf3f', skill: 0.975 },
  { name: 'ZOE', color: '#7ee081', dark: '#3d9142', helmet: '#e23b3b', skill: 0.965 },
  { name: 'MAX', color: '#ff8c42', dark: '#b85a1e', helmet: '#26303a', skill: 0.955 },
  { name: 'IVY', color: '#c39bff', dark: '#7d54c4', helmet: '#ffffff', skill: 0.945 },
  { name: 'SAM', color: '#ffd94d', dark: '#c9a227', helmet: '#3fa7ff', skill: 0.935 },
  { name: 'REX', color: '#4dd0c4', dark: '#23857c', helmet: '#ff8c42', skill: 0.925 },
];

export const TOTAL_LAPS = 3;

// Place every kart on its grid slot behind the start line.
export function placeOnGrid(karts) {
  karts.forEach((kart, slot) => {
    const row = Math.floor(slot / 2), col = slot % 2;
    const p = pointAt(-14 - row * 17, col === 0 ? -52 : 52);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = 0; kart.vy = 0;
    kart.index = ((Math.round(-14 - row * 17) % N) + N) % N;
    kart.progress = -14 - row * 17;
    kart.lap = 1; kart.finished = false; kart.finishTime = 0;
    kart.bestLap = 0; kart.lastLap = 0; kart.lapStart = 0;
    kart.driftCharge = 0; kart.boostTime = 0; kart.drifting = false;
    kart.lineOffset = (slot % 3 - 1) * 34;
    kart.wobble = slot * 1.7;
  });
}

// Drive one AI kart for a step: aim at a point ahead on the line,
// offset by the driver's personal line, and manage speed by curvature.
export function driveAI(kart, dt, raceTime, playerProgress) {
  const speed = Math.max(0, forwardSpeed(kart));
  const lookahead = 15 + speed * 0.045;
  const sway = Math.sin(raceTime * 0.45 + kart.wobble) * 26;
  const target = pointAt(kart.index + lookahead, kart.lineOffset + sway);
  let want = Math.atan2(target.y - kart.y, target.x - kart.x) - kart.angle;
  while (want > Math.PI) want -= Math.PI * 2;
  while (want < -Math.PI) want += Math.PI * 2;
  kart.steer = Math.max(-1, Math.min(1, want * 2.4));

  // Corner speed from the bend ahead, scaled by skill. A gentle rubber
  // band keeps the pack honest without ever feeling scripted.
  const bend = bendAhead(kart.index, 52);
  let cornerSpeed = 560 * kart.skill * Math.max(0.42, 1 - bend * 0.62);
  const gap = (playerProgress - kart.progress) / N; // laps behind player
  cornerSpeed *= 1 + Math.max(-0.045, Math.min(0.06, gap * 0.35));
  kart.throttle = speed < cornerSpeed ? 1 : speed > cornerSpeed + 70 ? -0.7 : 0.25;

  // Drift the tight ones, then cash the charge in on exit.
  const wantDrift = bend > 0.62 && speed > 300 && Math.abs(kart.steer) > 0.45;
  if (wantDrift && !kart.drifting) kart.drifting = true;
  if (kart.drifting && (bend < 0.3 || kart.driftCharge >= 0.98)) {
    kart.drifting = false;
    kart.releaseDrift = true; // main loop converts charge into boost
  }
  return kart;
}

// Unwrap each kart's centreline index into total race progress and
// count laps as the start line is crossed. Returns lap/finish events.
export function updateProgress(karts, raceTime, events) {
  for (const kart of karts) {
    const prevLapIndex = Math.floor(kart.progress / N);
    // Re-anchor progress to the nearest equivalent of the raw index so
    // small back-and-forth over the line never double-counts a lap.
    let candidate = prevLapIndex * N + kart.index;
    if (candidate - kart.progress > N / 2) candidate -= N;
    if (kart.progress - candidate > N / 2) candidate += N;
    kart.progress = candidate;

    const lapNow = Math.floor(kart.progress / N) + 1;
    if (lapNow > kart.lap && !kart.finished) {
      kart.lastLap = raceTime - kart.lapStart;
      if (!kart.bestLap || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
      kart.lapStart = raceTime;
      kart.lap = lapNow;
      if (kart.lap > TOTAL_LAPS) {
        kart.finished = true;
        kart.finishTime = raceTime;
        events.push({ type: 'finish', kart });
      } else {
        events.push({ type: 'lap', kart, lap: kart.lap });
      }
    }
  }
}

// Live order: finished karts by time, the rest by progress.
export function standings(karts) {
  return [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function positionOf(karts, kart) {
  return standings(karts).indexOf(kart) + 1;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

export function formatTime(seconds) {
  if (!seconds || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
