// render.js — drawing the karts themselves (body, wheels, driver,
// name plate, boost flames) and the particle layer, in world space
// under the camera transform that main.js sets up.

import { roundRect } from './track.js';
import { forwardSpeed } from './kart-physics.js';

// Draw one top-down kart centred on its position, nose along +x in
// local space. The player kart gets a bouncing marker arrow and a
// white outline so you can always find yourself in the pack.
export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Soft shadow first, offset down-right like the trees.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(5, 9, 30, 19, kart.angle, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(kart.angle);
  const squash = 1 + kart.squash * 0.08;
  ctx.scale(squash, 2 - squash > 0 ? 1 / squash : 1);

  // Wheels: chunky rears, smaller fronts that visibly steer.
  ctx.fillStyle = '#1c1f24';
  for (const [wx, wy, w, h] of [[-17, -20, 15, 10], [-17, 10, 15, 10]]) {
    roundRect(ctx, wx, wy, w, h, 4); ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(16, side * 16);
    ctx.rotate(kart.steer * 0.42);
    roundRect(ctx, -6, -4.5, 12, 9, 3.5); ctx.fill();
    ctx.restore();
  }
  // Hub caps.
  ctx.fillStyle = '#cfd6dd';
  for (const [hx, hy] of [[-10, -15], [-10, 15], [16, -16], [16, 16]]) {
    ctx.beginPath(); ctx.arc(hx, hy, 3, 0, Math.PI * 2); ctx.fill();
  }

  // Body: tapered nose cone, side pods and a rear wing.
  ctx.fillStyle = kart.dark;
  roundRect(ctx, -27, -21, 12, 42, 5); ctx.fill(); // rear wing
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(24, -13, 6, -14);
  ctx.lineTo(-16, -16);
  ctx.quadraticCurveTo(-25, -15, -25, -6);
  ctx.lineTo(-25, 6);
  ctx.quadraticCurveTo(-25, 15, -16, 16);
  ctx.lineTo(6, 14);
  ctx.quadraticCurveTo(24, 13, 30, 0);
  ctx.closePath();
  ctx.fill();
  if (kart.player) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Racing stripe and side pods.
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.moveTo(29, 0); ctx.lineTo(4, -4.5); ctx.lineTo(4, 4.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.dark;
  roundRect(ctx, -14, -19, 20, 7, 3); ctx.fill();
  roundRect(ctx, -14, 12, 20, 7, 3); ctx.fill();

  // Seat and driver: suit shoulders, arms to the wheel, helmet.
  ctx.fillStyle = '#26303a';
  roundRect(ctx, -18, -10, 17, 20, 6); ctx.fill();
  ctx.strokeStyle = kart.dark;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(5, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6, 8); ctx.lineTo(5, 6); ctx.stroke();
  ctx.fillStyle = '#1c1f24';
  ctx.beginPath(); ctx.arc(7, 0, 6.5, 0, Math.PI * 2); ctx.fill(); // wheel
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-8, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-8, 0, 9.5, -0.7, 0.7); ctx.fill(); // helmet stripe
  ctx.fillStyle = 'rgba(20,30,45,0.85)';
  ctx.beginPath(); ctx.arc(-4.5, 0, 5.5, -1.1, 1.1); ctx.fill(); // visor

  // Exhaust pipes; flames are particles, drawn under the kart layer.
  ctx.fillStyle = '#8b949e';
  ctx.fillRect(-30, -9, 6, 5);
  ctx.fillRect(-30, 4, 6, 5);
  ctx.restore();

  drawNamePlate(ctx, kart, time);
}

function drawNamePlate(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y - 40);
  if (kart.player) {
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffcf3f';
    ctx.strokeStyle = '#17324f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -6 + bob); ctx.lineTo(-10, -20 + bob); ctx.lineTo(10, -20 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.font = '800 13px system-ui, sans-serif';
  const w = ctx.measureText(kart.name).width + 14;
  ctx.fillStyle = kart.player ? 'rgba(23,50,79,0.92)' : 'rgba(20,26,34,0.72)';
  roundRect(ctx, -w / 2, -11, w, 19, 9); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-w / 2 + 10, -1.5, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(kart.name, -w / 2 + 18, -1);
  ctx.restore();
}

// Particles under the karts: drift smoke puffs, boost flames and the
// finish-line confetti.
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const fade = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(240,244,248,${0.42 * fade})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.hue;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * fade + 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, (p.r * fade + 2) * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin * p.life);
      ctx.globalAlpha = Math.min(1, fade * 1.6);
      ctx.fillStyle = p.hue;
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}

// Speed lines at the screen edges while boosting, for that rush feel.
export function drawSpeedLines(ctx, w, h, strength, time) {
  if (strength <= 0) return;
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * strength})`;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const y = ((i * 137 + time * 900) % h);
    const len = 60 + (i % 4) * 36;
    const x = side < 0 ? 18 : w - 18;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - side * len * 0.24, y + len * 0.12);
    ctx.stroke();
  }
  ctx.restore();
}

export function kartSpeedKmh(kart) {
  return Math.round(Math.abs(forwardSpeed(kart)) * 0.2);
}
