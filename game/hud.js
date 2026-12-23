// hud.js — everything drawn over the race in screen space: position
// and lap panels, race clock, live standings, minimap, speedometer,
// drift-charge meter, countdown lights, centre banners and the
// finish podium with the full classification.

import { CENTRE, WORLD, roundRect } from './track.js';
import { TOTAL_LAPS, formatTime, ordinal, standings } from './ai-racers.js';
import { kartSpeedKmh } from './render.js';

const INK = '#ffffff';
const PANEL = 'rgba(16,28,42,0.78)';
const ACCENT = '#ffcf3f';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// The full racing HUD. `view` is main.js's state snapshot.
export function drawHUD(ctx, view) {
  const { w, h, karts, player, raceTime, position } = view;

  // Position + lap, top-left: the two numbers a racer glances at.
  panel(ctx, 18, 16, 196, 104);
  text(ctx, ordinal(position), 36, 58, 54, ACCENT);
  text(ctx, 'of 8', 138, 66, 22, 'rgba(255,255,255,0.75)');
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 36, 102, 24);

  // Race clock and lap times, top-centre.
  panel(ctx, w / 2 - 150, 16, 300, 64);
  text(ctx, formatTime(raceTime), w / 2, 40, 34, INK, 'center');
  const lapInfo = player.bestLap
    ? `BEST ${formatTime(player.bestLap)}   LAST ${formatTime(player.lastLap)}`
    : '3 LAPS · FIRST TO THE FLAG WINS';
  text(ctx, lapInfo, w / 2, 66, 14, 'rgba(255,255,255,0.8)', 'center', 700);

  drawMinimap(ctx, w - 262, 16, 244, 176, karts, player);
  drawStandings(ctx, 18, h - 268, karts, player);
  drawSpeedometer(ctx, w - 128, h - 108, player);
  if (player.driftCharge > 0.02 || player.drifting) drawDriftMeter(ctx, w, h, player);
  if (view.message) drawBanner(ctx, w, h, view.message, view.messageColor);
  if (player.offTrack && view.phase === 'race') {
    text(ctx, 'OFF TRACK — GRASS IS SLOW!', w / 2, h - 148, 24, '#ffb03a', 'center', 900);
  }
}

function drawStandings(ctx, x, y, karts, player) {
  panel(ctx, x, y, 168, 252);
  text(ctx, 'STANDINGS', x + 16, y + 24, 15, ACCENT, 'left', 900);
  standings(karts).forEach((kart, i) => {
    const rowY = y + 54 + i * 25;
    if (kart === player) {
      ctx.fillStyle = 'rgba(255,207,63,0.22)';
      roundRect(ctx, x + 8, rowY - 11, 152, 22, 7); ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 18, rowY, 16, 'rgba(255,255,255,0.75)');
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(x + 44, rowY, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, kart.name, x + 60, rowY, 17, kart === player ? ACCENT : INK);
    if (kart.finished) text(ctx, '🏁', x + 146, rowY, 14, INK, 'right');
  });
}

function drawMinimap(ctx, x, y, w, h, karts, player) {
  panel(ctx, x, y, w, h);
  text(ctx, 'SUNNYVALE CIRCUIT', x + w / 2, y + 18, 13, ACCENT, 'center', 900);
  const sx = (w - 36) / WORLD.w, sy = (h - 52) / WORLD.h;
  const s = Math.min(sx, sy);
  const ox = x + (w - WORLD.w * s) / 2, oy = y + 34 + (h - 44 - WORLD.h * s) / 2;
  ctx.beginPath();
  CENTRE.forEach((p, i) => {
    const px = ox + p.x * s, py = oy + p.y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#3d4148';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Start line tick.
  ctx.fillStyle = ACCENT;
  ctx.fillRect(ox + CENTRE[0].x * s - 2, oy + CENTRE[0].y * s - 6, 4, 12);
  for (const kart of karts) {
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart === player ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart === player ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.arc(ox + kart.x * s, oy + kart.y * s, kart === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawSpeedometer(ctx, cx, cy, player) {
  const kmh = kartSpeedKmh(player);
  const ratio = Math.min(1, kmh / 155);
  ctx.fillStyle = PANEL;
  ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.stroke();
  const start = Math.PI * 0.75, sweep = Math.PI * 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, 58, start, start + sweep); ctx.stroke();
  ctx.strokeStyle = player.boostTime > 0 ? '#37c8ff' : ACCENT;
  ctx.beginPath(); ctx.arc(cx, cy, 58, start, start + sweep * ratio); ctx.stroke();
  text(ctx, `${kmh}`, cx, cy - 6, 46, INK, 'center', 900);
  text(ctx, 'km/h', cx, cy + 28, 16, 'rgba(255,255,255,0.75)', 'center', 700);
  if (player.boostTime > 0) text(ctx, 'BOOST!', cx, cy - 46, 17, '#37c8ff', 'center', 900);
}

function drawDriftMeter(ctx, w, h, player) {
  const bw = 300, x = w / 2 - bw / 2, y = h - 64;
  panel(ctx, x - 14, y - 30, bw + 28, 62);
  text(ctx, player.driftCharge >= 0.35 ? 'RELEASE SPACE — BOOST READY!' : 'DRIFTING… CHARGING BOOST',
    w / 2, y - 12, 16, player.driftCharge >= 0.35 ? '#37c8ff' : ACCENT, 'center', 900);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x, y + 2, bw, 16, 8); ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + bw, 0);
  grad.addColorStop(0, '#ffb03a');
  grad.addColorStop(1, '#37c8ff');
  ctx.fillStyle = grad;
  if (player.driftCharge > 0) {
    roundRect(ctx, x, y + 2, bw * player.driftCharge, 16, 8); ctx.fill();
  }
}

// Big centre banner for GO!, FINAL LAP!, BOOST! and friends.
export function drawBanner(ctx, w, h, message, color = ACCENT, size = 74) {
  ctx.save();
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(16,28,42,0.85)';
  ctx.strokeText(message, w / 2, h * 0.30);
  ctx.fillStyle = color;
  ctx.fillText(message, w / 2, h * 0.30);
  ctx.restore();
}

// Countdown: title, three red lights that fill, then green + GO!
export function drawCountdown(ctx, w, h, t) {
  // t counts 3.2 -> 0; lights light at 3, 2, 1 seconds remaining.
  ctx.fillStyle = 'rgba(10,20,34,0.45)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, 'TURBO KART GP', w / 2, 146, 84, ACCENT, 'center', 900);
  text(ctx, '8 racers · 3 laps · drift to charge your boost', w / 2, 202, 27, INK, 'center', 700);
  const lit = t > 2.2 ? 1 : t > 1.2 ? 2 : t > 0.2 ? 3 : 3;
  const green = t <= 0.2;
  panel(ctx, w / 2 - 170, 238, 340, 108);
  for (let i = 0; i < 3; i++) {
    const cx = w / 2 - 100 + i * 100, cy = 292;
    ctx.fillStyle = '#101c2a';
    ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2); ctx.fill();
    const on = green || i < lit;
    ctx.fillStyle = on ? (green ? '#39e75f' : '#e23b3b') : 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(cx, cy, 31, 0, Math.PI * 2); ctx.fill();
    if (on) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(cx - 10, cy - 11, 10, 0, Math.PI * 2); ctx.fill();
    }
  }
  text(ctx, green ? 'GO!' : 'READY…', w / 2, 414, 58, green ? '#39e75f' : INK, 'center', 900);
  panel(ctx, w / 2 - 430, h - 158, 860, 52);
  text(ctx, '↑ / W drive · ← → steer · SPACE drift · cyan pads = boost', w / 2, h - 131, 23, INK, 'center', 700);
}

export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,20,34,0.55)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, 'PAUSED', w / 2, h / 2 - 40, 76, ACCENT, 'center', 900);
  text(ctx, 'P or Esc to resume · R to restart the race', w / 2, h / 2 + 30, 26, INK, 'center', 700);
}

// Finish screen: podium blocks for the top three (their karts are
// drawn by main.js in world space behind this panel in shot mode; in
// the live game the panel carries coloured kart chips), then the full
// classification table with times and best laps.
export function drawResults(ctx, view) {
  const { w, h, karts, player, position } = view;
  ctx.fillStyle = 'rgba(10,20,34,0.62)';
  ctx.fillRect(0, 0, w, h);
  const order = standings(karts);
  const won = position === 1;
  text(ctx, won ? '★ YOU WIN! ★' : `FINISHED ${ordinal(position).toUpperCase()}`,
    w / 2, 78, 76, won ? ACCENT : INK, 'center', 900);
  text(ctx, won ? 'Champion of the Sunnyvale Circuit!' : 'So close — drift earlier, boost harder, race again!',
    w / 2, 132, 26, INK, 'center', 700);

  // Podium: 2nd left, 1st centre and tallest, 3rd right.
  const podium = [
    { kart: order[1], x: w / 2 - 500, top: 356, label: '2' },
    { kart: order[0], x: w / 2 - 285, top: 288, label: '1' },
    { kart: order[2], x: w / 2 - 70, top: 398, label: '3' },
  ];
  for (const step of podium) {
    if (!step.kart) continue;
    const bw = 210, bh = 586 - step.top;
    ctx.fillStyle = step.label === '1' ? '#f2c94c' : step.label === '2' ? '#c7d0d9' : '#d99a5b';
    roundRect(ctx, step.x, step.top, bw, bh, 10); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(step.x, step.top, bw, 16);
    text(ctx, step.label, step.x + bw / 2, step.top + 62, 64, 'rgba(16,28,42,0.85)', 'center', 900);
    // Kart chip + name above the block.
    ctx.fillStyle = step.kart.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(step.x + bw / 2, step.top - 52, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    text(ctx, step.kart.name.slice(0, 1), step.x + bw / 2, step.top - 50, 34, '#ffffff', 'center', 900);
    text(ctx, step.kart.name, step.x + bw / 2, step.top - 108, 30,
      step.kart === player ? ACCENT : INK, 'center', 900);
    if (step.label === '1') drawTrophy(ctx, step.x + bw / 2 + 86, step.top - 78);
  }

  // Classification table, right of the podium on wide screens.
  const tx = w - 430, ty = 196;
  panel(ctx, tx, ty, 392, 372);
  text(ctx, 'FINAL CLASSIFICATION', tx + 196, ty + 32, 20, ACCENT, 'center', 900);
  order.forEach((kart, i) => {
    const rowY = ty + 76 + i * 38;
    if (kart === player) {
      ctx.fillStyle = 'rgba(255,207,63,0.22)';
      roundRect(ctx, tx + 12, rowY - 16, 368, 32, 8); ctx.fill();
    }
    text(ctx, `${i + 1}.`, tx + 34, rowY, 21, 'rgba(255,255,255,0.8)');
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(tx + 72, rowY, 10, 0, Math.PI * 2); ctx.fill();
    text(ctx, kart.name, tx + 94, rowY, 22, kart === player ? ACCENT : INK);
    const time = kart.finished ? formatTime(kart.finishTime) : `+${(order[0].progress - kart.progress) / 9 | 0}m`;
    text(ctx, time, tx + 368, rowY, 21, INK, 'right');
  });
  panel(ctx, w / 2 - 400, h - 82, 800, 52);
  text(ctx, 'Press ENTER or tap RACE AGAIN for a rematch', w / 2, h - 55, 25, INK, 'center', 800);
}

function drawTrophy(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ffcf3f';
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-20, -26); ctx.lineTo(20, -26); ctx.lineTo(16, 4);
  ctx.quadraticCurveTo(12, 18, 0, 18);
  ctx.quadraticCurveTo(-12, 18, -16, 4);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(-24, -14, 10, Math.PI * 0.4, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(24, -14, 10, -Math.PI * 0.5, Math.PI * 0.6); ctx.stroke();
  ctx.fillRect(-4, 18, 8, 10);
  ctx.fillRect(-15, 28, 30, 7);
  text(ctx, '★', 0, -8, 22, '#b8860b', 'center', 900);
  ctx.restore();
}
