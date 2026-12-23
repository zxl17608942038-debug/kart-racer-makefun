// track.js — the Sunnyvale circuit: a closed Catmull-Rom spline, its
// painted surface (curbs, asphalt, start line, boost pads), the scenery
// around it (grass, trees, grandstand, tents, tire walls) and the
// geometry queries the karts need (nearest centreline point, off-track).

export const WORLD = { w: 2600, h: 1850 };
export const TRACK_HALF = 118; // half the asphalt width, world units
export const SAMPLES = 720; // centreline samples around the whole lap

// Control points of the circuit, driven in order. The lap starts on the
// long bottom straight, climbs the right side, loops the hairpin at the
// top-left and dives back down through the infield esses.
const CONTROL = [
  [520, 1460], [1120, 1510], [1720, 1460], [2160, 1260], [2260, 920],
  [2010, 660], [2160, 360], [1760, 205], [1260, 330], [900, 185],
  [540, 310], [345, 610], [650, 855], [420, 1110],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline, rotated so sample 0 sits on the start
// line (bottom straight, x ~ 980). Each sample carries its tangent and
// left-hand normal so karts, curbs and the minimap share one geometry.
function buildCentreline() {
  const raw = [];
  const per = Math.floor(SAMPLES / CONTROL.length);
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i + CONTROL.length - 1) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) raw.push(catmull(p0, p1, p2, p3, j / per));
  }
  let start = 0, best = Infinity;
  raw.forEach(([x, y], i) => {
    const d = (x - 980) ** 2 + (y - 1495) ** 2;
    if (d < best) { best = d; start = i; }
  });
  const pts = raw.slice(start).concat(raw.slice(0, start));
  return pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i + pts.length - 1) % pts.length];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, angle: Math.atan2(ty, tx) };
  });
}

export const CENTRE = buildCentreline();
export const N = CENTRE.length;

// Sample at a fractional lap position (wraps), with a lateral offset.
export function pointAt(indexFloat, lateral = 0) {
  const i = ((Math.floor(indexFloat) % N) + N) % N;
  const f = indexFloat - Math.floor(indexFloat);
  const a = CENTRE[i], b = CENTRE[(i + 1) % N];
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f;
  return { x: x + nx * lateral, y: y + ny * lateral, angle: a.angle, nx, ny };
}

// Nearest centreline sample to (x, y), searching a window around a hint
// index so a kart can never teleport its progress across the infield.
export function nearestIndex(x, y, hint = 0, window = 90) {
  let best = hint, bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % N) + N) % N;
    const d = (CENTRE[i].x - x) ** 2 + (CENTRE[i].y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function nearestAnywhere(x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < N; i += 2) {
    const d = (CENTRE[i].x - x) ** 2 + (CENTRE[i].y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Curvature ahead of an index: how hard the road bends in the next
// stretch. The AI brakes for it; the player feels it through the wheel.
export function bendAhead(index, span = 46) {
  const a = CENTRE[((index % N) + N) % N].angle;
  const b = CENTRE[(((index + span) % N) + N) % N].angle;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

// Boost pads: glowing chevron strips laid on the racing line.
export const BOOST_PADS = [70, 205, 330, 470, 585].map((index) => ({
  index, ...pointAt(index, index % 2 ? -34 : 30),
}));

// Deterministic pseudo-random for scenery so every frame (and every
// screenshot) shows the same circuit furniture in the same places.
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Scenery placed once: trees and flower patches keep off the asphalt,
// tire stacks guard the outside of the fast corners.
function buildScenery() {
  const rnd = seeded(20261223);
  const trees = [], flowers = [], tires = [], speckles = [];
  for (let tries = 0; tries < 900 && trees.length < 150; tries++) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    if (nearestAnywhere(x, y).dist < TRACK_HALF + 55) continue;
    trees.push({ x, y, r: 22 + rnd() * 30, tone: rnd() });
  }
  for (let tries = 0; tries < 500 && flowers.length < 90; tries++) {
    const x = 40 + rnd() * (WORLD.w - 80), y = 40 + rnd() * (WORLD.h - 80);
    if (nearestAnywhere(x, y).dist < TRACK_HALF + 26) continue;
    flowers.push({ x, y, c: ['#ffd94d', '#ff8fb3', '#ffffff', '#c39bff'][Math.floor(rnd() * 4)] });
  }
  for (const idx of [128, 196, 268, 352, 438, 520, 618]) {
    for (let k = -3; k <= 3; k++) {
      const p = pointAt(idx + k * 3.2, TRACK_HALF + 34);
      tires.push({ x: p.x, y: p.y, red: (k + 3) % 2 === 0 });
    }
  }
  for (let i = 0; i < 700; i++) {
    const idx = rnd() * N, lat = (rnd() * 2 - 1) * (TRACK_HALF - 14);
    const p = pointAt(idx, lat);
    speckles.push({ x: p.x, y: p.y, r: 1 + rnd() * 2.4, light: rnd() > 0.5 });
  }
  return { trees, flowers, tires, speckles };
}
export const SCENERY = buildScenery();

function pathCentreline(ctx) {
  ctx.beginPath();
  CENTRE.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

// Paint the whole circuit in world space. The camera transform is
// already applied by the caller; culling is unnecessary at this size.
export function drawTrack(ctx, time) {
  // Grass with mowing stripes and soft darker patches.
  ctx.fillStyle = '#57a83e';
  ctx.fillRect(-400, -400, WORLD.w + 800, WORLD.h + 800);
  ctx.save();
  ctx.translate(WORLD.w / 2, WORLD.h / 2);
  ctx.rotate(-0.32);
  for (let i = -14; i < 14; i++) {
    if (i % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fillRect(i * 170, -WORLD.h, 170, WORLD.h * 2);
  }
  ctx.restore();
  const rnd = seeded(77);
  ctx.fillStyle = 'rgba(30,90,25,0.16)';
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.ellipse(rnd() * WORLD.w, rnd() * WORLD.h, 90 + rnd() * 190, 50 + rnd() * 90, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gravel apron, then red/white curbs as alternating edge segments.
  ctx.lineJoin = 'round';
  pathCentreline(ctx);
  ctx.strokeStyle = '#d9c9a3';
  ctx.lineWidth = TRACK_HALF * 2 + 52;
  ctx.stroke();
  for (const side of [-1, 1]) {
    for (let i = 0; i < N; i += 6) {
      const a = pointAt(i, side * (TRACK_HALF + 9));
      const b = pointAt(i + 6, side * (TRACK_HALF + 9));
      ctx.strokeStyle = (i / 6) % 2 === 0 ? '#e23b3b' : '#f7f3e8';
      ctx.lineWidth = 19;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }

  // Asphalt with a subtle two-tone band and speckle texture.
  pathCentreline(ctx);
  ctx.strokeStyle = '#3d4148';
  ctx.lineWidth = TRACK_HALF * 2;
  ctx.stroke();
  pathCentreline(ctx);
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = TRACK_HALF * 1.25;
  ctx.stroke();
  for (const s of SCENERY.speckles) {
    ctx.fillStyle = s.light ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  // Dashed centre line.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 30]);
  pathCentreline(ctx);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx);
  drawBoostPads(ctx, time);
  drawScenery(ctx);
  drawGrandstand(ctx);
  drawGantry(ctx);
}

function drawStartLine(ctx) {
  const c = CENTRE[0];
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  const sq = 18, rows = 3, cols = Math.floor((TRACK_HALF * 2) / sq);
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < cols; i++) {
      ctx.fillStyle = (r + i) % 2 ? '#15181d' : '#f7f3e8';
      ctx.fillRect(-rows * sq / 2 + r * sq, -TRACK_HALF + i * sq, sq, sq);
    }
  }
  ctx.restore();
  // Painted grid slots behind the line, two columns of four, each
  // aligned to the centreline so slots follow the road's curve.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const p = pointAt(-14 - row * 17, col === 0 ? -52 : 52);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-36, -31, 72, 62);
    ctx.restore();
  }
}

function drawBoostPads(ctx, time) {
  for (const pad of BOOST_PADS) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.72 + 0.28 * Math.sin(time * 6 + pad.index);
    ctx.fillStyle = `rgba(0,210,255,${0.30 * pulse})`;
    roundRect(ctx, -42, -46, 84, 92, 14); ctx.fill();
    ctx.strokeStyle = `rgba(140,240,255,${pulse})`;
    ctx.lineWidth = 4;
    for (const off of [-24, 2, 28]) {
      ctx.beginPath();
      ctx.moveTo(off - 13, -30); ctx.lineTo(off + 13, 0); ctx.lineTo(off - 13, 30);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawScenery(ctx) {
  for (const f of SCENERY.flowers) {
    ctx.fillStyle = f.c;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(k * 2.4) * 7, f.y + Math.sin(k * 2.4) * 7, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const t of SCENERY.tires) {
    ctx.fillStyle = t.red ? '#d63a35' : '#f2ede0';
    ctx.beginPath(); ctx.arc(t.x, t.y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b2e33';
    ctx.beginPath(); ctx.arc(t.x, t.y, 8.5, 0, Math.PI * 2); ctx.fill();
  }
  // Pit tents on the infield near the start straight.
  const tents = [[760, 1245, '#ffcf3f'], [900, 1215, '#3fa7ff'], [1045, 1245, '#ff6b9d'], [1190, 1215, '#7ee081']];
  for (const [x, y, c] of tents) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(x + 8, y + 26, 62, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(x - 58, y + 24); ctx.lineTo(x, y - 42); ctx.lineTo(x + 58, y + 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.moveTo(x - 19, y + 24); ctx.lineTo(x, y - 42); ctx.lineTo(x + 19, y + 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#26303a';
    ctx.fillRect(x - 13, y + 2, 26, 22);
  }
  for (const t of SCENERY.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath(); ctx.ellipse(t.x + t.r * 0.35, t.y + t.r * 0.5, t.r * 0.95, t.r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6d4a2f';
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r * 0.16, 0, Math.PI * 2); ctx.fill();
    const greens = ['#2e7d32', '#388e3c', '#43a047', '#2f6b2f'];
    for (let k = 0; k < 5; k++) {
      const a = k * 1.256 + t.tone * 3;
      ctx.fillStyle = greens[(k + Math.floor(t.tone * 4)) % 4];
      ctx.beginPath();
      ctx.arc(t.x + Math.cos(a) * t.r * 0.42, t.y + Math.sin(a) * t.r * 0.42, t.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,220,0.20)';
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.3, t.r * 0.4, 0, Math.PI * 2); ctx.fill();
  }
}

// The main grandstand faces the start straight from the south side,
// full of a dotted crowd under a striped roof.
function drawGrandstand(ctx) {
  const x = 700, y = 1695, w = 620, h = 118;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(x + 10, y + 14, w, h);
  ctx.fillStyle = '#e8e2d2';
  ctx.fillRect(x, y, w, h);
  const rnd = seeded(4242);
  const crowd = ['#e23b3b', '#3fa7ff', '#ffcf3f', '#7ee081', '#ff8fb3', '#ffffff', '#ff8c42'];
  for (let row = 0; row < 5; row++) {
    ctx.fillStyle = row % 2 ? '#cfc7ae' : '#ddd5bd';
    ctx.fillRect(x + 8, y + 34 + row * 16, w - 16, 14);
    for (let i = 0; i < 56; i++) {
      ctx.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
      ctx.beginPath();
      ctx.arc(x + 20 + i * 10.6 + rnd() * 4, y + 41 + row * 16, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#e23b3b' : '#f7f3e8';
    ctx.fillRect(x + i * (w / 10), y, w / 10, 26);
  }
  ctx.fillStyle = '#17324f';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ TURBO KART GP ★', x + w / 2, y + 20);
}

// Start gantry: two posts and a banner arching over the line, with
// bunting flags strung across.
function drawGantry(ctx) {
  const c = CENTRE[0];
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  ctx.fillStyle = '#26303a';
  ctx.fillRect(-13, -TRACK_HALF - 44, 26, 34);
  ctx.fillRect(-13, TRACK_HALF + 10, 26, 34);
  ctx.fillStyle = '#17324f';
  roundRect(ctx, -30, -TRACK_HALF - 16, 60, TRACK_HALF * 2 + 32, 12); ctx.fill();
  ctx.strokeStyle = '#ffcf3f';
  ctx.lineWidth = 4;
  roundRect(ctx, -30, -TRACK_HALF - 16, 60, TRACK_HALF * 2 + 32, 12); ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TURBO KART GP', 0, 12);
  ctx.restore();
  const flags = ['#e23b3b', '#ffcf3f', '#3fa7ff', '#7ee081', '#ff8fb3'];
  for (let i = 0; i < 13; i++) {
    const fy = -TRACK_HALF + 12 + i * ((TRACK_HALF * 2 - 24) / 12);
    ctx.fillStyle = flags[i % flags.length];
    ctx.beginPath();
    ctx.moveTo(38, fy); ctx.lineTo(38, fy + 17); ctx.lineTo(62, fy + 8.5);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
