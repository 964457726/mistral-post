// Rendering the coast: sky, procedural terrain mesh, sea, settlements,
// lighthouses, runways, gates, targets, weather. A hand-rolled perspective
// projection (no engine, no assets) keeps the whole game in text files.
import { clamp, lerp, TAU, hash, terrainH, PLACES, RUNWAYS, WEATHER } from './world.js';
import { currentStep, objectivePoint, birdPosition } from './flight-model.js';

function rgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function mix(a, b, t) {
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}
function shade(hex, f) {
  const c = rgb(hex);
  return `rgb(${Math.round(clamp(c[0] * f, 0, 255))},${Math.round(clamp(c[1] * f, 0, 255))},${Math.round(clamp(c[2] * f, 0, 255))})`;
}

/** Camera + projection for one frame. Chase view sits behind and above. */
export function makeView(W, H, state, camera) {
  const p = state.plane;
  const view = {
    W, H, cx: W / 2,
    horizon: H * 0.47 + p.pitch * H * 0.62,
    focal: H * 0.92,
    camY: p.y + (camera === 'cockpit' ? 3 : 17),
    heading: p.heading, roll: p.roll, px: p.x, pz: p.z,
    shakeX: (Math.random() - 0.5) * state.shake * 14,
    shakeY: (Math.random() - 0.5) * state.shake * 11,
  };
  view.project = (x, y, z) => {
    const dx = x - view.px, dz = z - view.pz;
    const sin = Math.sin(view.heading), cos = Math.cos(view.heading);
    const forward = dx * sin + dz * cos;
    if (forward < 9) return null;
    const right = dx * cos - dz * sin;
    let sx = view.cx + (right / forward) * view.focal;
    let sy = view.horizon + ((view.camY - y) / forward) * view.focal;
    // Bank the world the other way: the horizon tilts, the plane stays put.
    const rx = sx - view.cx, ry = sy - view.horizon;
    const cr = Math.cos(-view.roll), sr = Math.sin(-view.roll);
    sx = view.cx + rx * cr - ry * sr + view.shakeX;
    sy = view.horizon + rx * sr + ry * cr + view.shakeY;
    return { x: sx, y: sy, dist: forward, scale: view.focal / forward };
  };
  return view;
}

function drawSky(ctx, view, state) {
  const w = WEATHER[state.mission.weather];
  const grad = ctx.createLinearGradient(0, 0, 0, view.horizon + view.H * 0.25);
  grad.addColorStop(0, w.sky[0]);
  grad.addColorStop(0.62, w.sky[1]);
  grad.addColorStop(1, w.sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.W, view.H);
  ctx.fillStyle = shade('#1d5a7d', Math.max(w.light, 0.4)); // sea beyond the mesh
  ctx.fillRect(0, view.horizon, view.W, view.H - view.horizon);

  if (state.mission.weather === 'night') {
    ctx.fillStyle = 'rgba(255,255,240,0.85)';
    for (let i = 0; i < 130; i++) {
      const sx = ((hash(i, 3) * 1.4 - view.heading / TAU) % 1 + 1) % 1 * view.W;
      const sy = hash(i, 5) * view.horizon * 0.92;
      ctx.globalAlpha = 0.35 + hash(i, 7) * 0.65;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Sun (or moon) fixed over the eastern sea; it slides as you turn.
  const sunAz = 1.25;
  let rel = sunAz - view.heading;
  while (rel > Math.PI) rel -= TAU;
  while (rel < -Math.PI) rel += TAU;
  if (Math.abs(rel) < 1.25) {
    const sx = view.cx + Math.tan(rel) * view.focal;
    const sy = view.horizon - w.sun * view.H * 0.42;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, view.H * 0.34);
    const warm = state.mission.weather === 'night' ? '210,225,255' : '255,190,110';
    glow.addColorStop(0, `rgba(${warm},0.85)`);
    glow.addColorStop(0.18, `rgba(${warm},0.35)`);
    glow.addColorStop(1, `rgba(${warm},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(sx - view.H * 0.34, sy - view.H * 0.34, view.H * 0.68, view.H * 0.68);
    ctx.fillStyle = state.mission.weather === 'night' ? '#e8eef7' : '#fff3d6';
    ctx.beginPath();
    ctx.arc(sx, sy, state.mission.weather === 'night' ? 17 : 26, 0, TAU);
    ctx.fill();
  }
  // Two far ridges, so the horizon is never a straight line.
  for (const [amp, alpha, seed] of [[0.11, 0.26, 11], [0.07, 0.38, 23]]) {
    ctx.fillStyle = shade(w.sky[0], 0.75);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(0, view.horizon + 2);
    for (let sx = 0; sx <= view.W; sx += 26) {
      const a = view.heading + (sx - view.cx) / view.focal;
      const hgt = (Math.sin(a * 5 + seed) * 0.5 + Math.sin(a * 11 + seed * 2) * 0.3 + 0.8) * amp * view.H;
      ctx.lineTo(sx, view.horizon - hgt + view.shakeY);
    }
    ctx.lineTo(view.W, view.horizon + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const PALETTE = {
  deep: '#1a4a6e', sea: '#256f8c', shallow: '#43979b', sand: '#e3cd96',
  grass: '#6f9e57', meadow: '#8fae54', forest: '#3d6b45', rock: '#7a7268', snow: '#eef2f0',
};
function groundColour(h, variation, light) {
  let base;
  if (h < -26) base = PALETTE.deep;
  else if (h < -4) base = PALETTE.sea;
  else if (h < 1.5) base = PALETTE.shallow;
  else if (h < 7) base = PALETTE.sand;
  else if (h < 110) base = variation > 0.5 ? PALETTE.grass : PALETTE.meadow;
  else if (h < 320) base = PALETTE.forest;
  else if (h < 520) base = PALETTE.rock;
  else base = PALETTE.snow;
  return shade(base, light * (0.955 + variation * 0.09));
}

function drawTerrain(ctx, view, state) {
  const w = WEATHER[state.mission.weather];
  const fogColour = rgb(w.sky[2]);
  const p = state.plane;
  const sin = Math.sin(view.heading), cos = Math.cos(view.heading);
  const ROWS = 36, COLS = 34;
  const rows = [];
  for (let r = 0; r <= ROWS; r++) {
    const dist = 30 * Math.pow(1.215, r); // exponential steps to the horizon
    const half = dist * 1.55 + 80;
    const row = [];
    for (let c = 0; c <= COLS; c++) {
      const lat = -half + (2 * half * c) / COLS;
      const x = p.x + sin * dist + cos * lat;
      const z = p.z + cos * dist - sin * lat;
      const h = terrainH(x, z);
      row.push({ x, z, h, pt: view.project(x, Math.max(h, 0), z), dist });
    }
    rows.push(row);
  }
  for (let r = ROWS - 1; r >= 0; r--) {
    for (let c = 0; c < COLS; c++) {
      const a = rows[r][c], b = rows[r][c + 1], d = rows[r + 1][c + 1], e = rows[r + 1][c];
      if (!a.pt || !b.pt || !d.pt || !e.pt) continue;
      const h = (a.h + b.h + d.h + e.h) / 4;
      const variation = hash(Math.round(a.x / 180), Math.round(a.z / 180));
      const slope = clamp(1 - Math.abs(d.h - a.h) / 260, 0.72, 1.06);
      let colour = groundColour(h, h < 0 ? 0.5 : variation, w.light * slope);
      const fogT = clamp(a.dist / w.fog, 0, 1);
      if (fogT > 0.03) colour = mix(colour.match(/\d+/g).map(Number), fogColour, Math.min(fogT * fogT, 0.82));
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(a.pt.x, Math.min(a.pt.y, view.H + 160));
      ctx.lineTo(b.pt.x, Math.min(b.pt.y, view.H + 160));
      ctx.lineTo(d.pt.x, d.pt.y);
      ctx.lineTo(e.pt.x, e.pt.y);
      ctx.closePath();
      ctx.fill();
      // Sun glitter on the water, close in.
      if (h < 0 && a.dist < 2600 && variation > 0.86) {
        ctx.fillStyle = `rgba(255,240,200,${0.16 * w.light})`;
        ctx.fill();
      }
    }
  }
}

function drawRunways(ctx, view, state) {
  const w = WEATHER[state.mission.weather];
  for (const r of RUNWAYS) {
    const sin = Math.sin(r.heading), cos = Math.cos(r.heading);
    const corner = (along, across) => view.project(
      r.x + sin * along + cos * across, r.y + 1.5, r.z + cos * along - sin * across);
    const pts = [corner(-r.len / 2, -r.width / 2), corner(-r.len / 2, r.width / 2),
                 corner(r.len / 2, r.width / 2), corner(r.len / 2, -r.width / 2)];
    if (pts.some(pt => !pt)) continue;
    ctx.fillStyle = shade('#3c4148', Math.max(w.light, 0.45));
    ctx.beginPath();
    pts.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
    ctx.closePath();
    ctx.fill();
    // Centreline dashes and edge lights: the strip reads from a long way off.
    ctx.strokeStyle = 'rgba(246,236,215,0.9)';
    for (let along = -r.len / 2 + 40; along < r.len / 2 - 20; along += 90) {
      const a = corner(along, 0), b = corner(along + 42, 0);
      if (!a || !b) continue;
      ctx.lineWidth = Math.max(1, a.scale * 2.4);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.fillStyle = '#ffb454';
    for (let along = -r.len / 2; along <= r.len / 2; along += 110) {
      for (const side of [-1, 1]) {
        const pt = corner(along, side * r.width / 2);
        if (pt) { ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(pt.scale * 2.2, 1, 5), 0, TAU); ctx.fill(); }
      }
    }
    label(ctx, corner(0, r.width), r.name, w.light);
  }
}

function label(ctx, pt, text, light = 1) {
  if (!pt || pt.dist > 9000) return;
  ctx.font = '600 13px Georgia, serif';
  const width = ctx.measureText(text).width + 14;
  ctx.fillStyle = 'rgba(10,24,38,0.55)';
  ctx.beginPath();
  ctx.roundRect(pt.x - width / 2, pt.y - 26, width, 19, 5);
  ctx.fill();
  ctx.fillStyle = `rgba(246,236,215,${0.55 + light * 0.45})`;
  ctx.textAlign = 'center';
  ctx.fillText(text, pt.x, pt.y - 12);
}

function drawPlaces(ctx, view, state) {
  const w = WEATHER[state.mission.weather];
  for (const place of PLACES) {
    const base = view.project(place.x, place.y, place.z);
    if (!base || base.dist > 11000) continue;
    if (place.kind === 'lighthouse') {
      const top = view.project(place.x, place.y + 46, place.z);
      if (!top) continue;
      const halfW = clamp(base.scale * 7, 1.5, 26);
      for (let band = 0; band < 5; band++) {
        const y0 = lerp(base.y, top.y, band / 5), y1 = lerp(base.y, top.y, (band + 1) / 5);
        const w0 = halfW * (1 - band * 0.09), w1 = halfW * (1 - (band + 1) * 0.09);
        ctx.fillStyle = shade(band % 2 ? '#f2ead8' : '#c94f38', Math.max(w.light, 0.4));
        ctx.beginPath();
        ctx.moveTo(base.x - w0, y0); ctx.lineTo(base.x + w0, y0);
        ctx.lineTo(base.x + w1, y1); ctx.lineTo(base.x - w1, y1);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(top.x, top.y - 3, clamp(base.scale * 4, 2, 9), 0, TAU); ctx.fill();
      if (w.light < 0.92) { // the beam sweeps, as beams do
        const a = state.time * 0.55 + place.x;
        const reach = view.H * 0.55;
        const grad = ctx.createLinearGradient(top.x, top.y, top.x + Math.cos(a) * reach, top.y + Math.sin(a) * reach * 0.22);
        grad.addColorStop(0, 'rgba(255,217,138,0.5)');
        grad.addColorStop(1, 'rgba(255,217,138,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y - 3);
        ctx.lineTo(top.x + Math.cos(a) * reach, top.y + Math.sin(a) * reach * 0.22 - 26);
        ctx.lineTo(top.x + Math.cos(a) * reach, top.y + Math.sin(a) * reach * 0.22 + 26);
        ctx.closePath(); ctx.fill();
      }
    } else {
      // A village: whitewashed houses, slate roofs, one tall abbey tower.
      const houses = place.kind === 'port' ? 16 : place.kind === 'strip' ? 4 : 11;
      for (let i = 0; i < houses; i++) {
        const hx = place.x + (hash(i, place.z) - 0.5) * 620;
        const hz = place.z + (hash(i + 30, place.z) - 0.5) * 620;
        const hy = Math.max(terrainH(hx, hz), 1);
        const pt = view.project(hx, hy, hz);
        if (!pt) continue;
        const s = clamp(pt.scale, 0.02, 2.4);
        const bw = 26 * s, bh = (place.name.includes('Abbey') && i === 0 ? 74 : 17 + hash(i, 9) * 10) * s;
        ctx.fillStyle = shade('#efe6d0', Math.max(w.light, 0.42));
        ctx.fillRect(pt.x - bw / 2, pt.y - bh, bw, bh);
        ctx.fillStyle = shade(i % 3 ? '#5a4a52' : '#a5503c', Math.max(w.light, 0.42));
        ctx.beginPath();
        ctx.moveTo(pt.x - bw * 0.62, pt.y - bh);
        ctx.lineTo(pt.x, pt.y - bh - 11 * s);
        ctx.lineTo(pt.x + bw * 0.62, pt.y - bh);
        ctx.closePath(); ctx.fill();
        if (w.light < 0.75) { // lit windows
          ctx.fillStyle = 'rgba(255,196,96,0.95)';
          ctx.fillRect(pt.x - bw * 0.22, pt.y - bh * 0.55, Math.max(1.6, bw * 0.16), Math.max(1.6, bh * 0.2));
        }
      }
    }
    label(ctx, base, place.name, w.light);
  }
}

function drawTreesAndBoats(ctx, view, state) {
  const w = WEATHER[state.mission.weather];
  const p = state.plane;
  const step = 300, radius = 2700;
  const gx = Math.round(p.x / step), gz = Math.round(p.z / step);
  for (let i = -9; i <= 9; i++) {
    for (let j = -9; j <= 9; j++) {
      const x = (gx + i) * step + hash(gx + i, gz + j) * 190;
      const z = (gz + j) * step + hash(gz + j, gx + i) * 190;
      const h = terrainH(x, z);
      if (h < 6 || h > 330 || hash(i * 3 + gx, j * 5 + gz) < 0.42) continue;
      const pt = view.project(x, h, z);
      if (!pt || pt.dist > radius) continue;
      const s = clamp(pt.scale * 26, 1, 30);
      ctx.fillStyle = shade('#2c5535', Math.max(w.light, 0.4));
      ctx.beginPath();
      ctx.moveTo(pt.x - s * 0.42, pt.y);
      ctx.lineTo(pt.x, pt.y - s * 1.7);
      ctx.lineTo(pt.x + s * 0.42, pt.y);
      ctx.closePath(); ctx.fill();
    }
  }
  for (let i = 0; i < 22; i++) { // herring boats working the sound
    const z = hash(i, 41) * 42000;
    const x = Math.sin(z * 0.00035) * 2600 + (hash(i, 43) - 0.5) * 9000;
    if (terrainH(x, z) > -4) continue;
    const pt = view.project(x, 0, z);
    if (!pt || pt.dist > 7000) continue;
    const s = clamp(pt.scale * 20, 1, 22);
    ctx.fillStyle = shade('#7a4a34', Math.max(w.light, 0.45));
    ctx.beginPath();
    ctx.moveTo(pt.x - s, pt.y); ctx.lineTo(pt.x + s, pt.y);
    ctx.lineTo(pt.x + s * 0.6, pt.y + s * 0.32); ctx.lineTo(pt.x - s * 0.6, pt.y + s * 0.32);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade('#f2ead8', Math.max(w.light, 0.5));
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - s * 1.7); ctx.lineTo(pt.x, pt.y); ctx.lineTo(pt.x + s * 0.8, pt.y);
    ctx.closePath(); ctx.fill();
  }
}

function drawClouds(ctx, view, state) {
  const w = WEATHER[state.mission.weather];
  const sorted = [...state.clouds]
    .map(c => ({ c, pt: view.project(c.x, c.y, c.z) }))
    .filter(o => o.pt && o.pt.dist > 850 && o.pt.dist < 16000)
    .sort((a, b) => b.pt.dist - a.pt.dist);
  for (const { c, pt } of sorted) {
    const r = clamp(c.r * pt.scale, 6, 215);
    const dark = state.mission.weather === 'storm';
    ctx.fillStyle = dark ? 'rgba(52,64,78,0.58)' : `rgba(255,252,246,${0.34 + w.light * 0.34})`;
    for (let i = 0; i < c.puffs; i++) {
      const ox = (hash(i, c.z) - 0.5) * r * 1.25;
      const oy = (hash(i + 9, c.z) - 0.5) * r * 0.36;
      ctx.beginPath();
      ctx.ellipse(pt.x + ox, pt.y + oy, r * (0.26 + hash(i + 4, c.z) * 0.2), r * (0.19 + hash(i + 6, c.z) * 0.12), 0, 0, TAU);
      ctx.fill();
    }
    if (!dark) {
      ctx.fillStyle = 'rgba(120,140,165,0.13)';
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + r * 0.16, r * 0.95, r * 0.2, 0, 0, TAU);
      ctx.fill();
    }
  }
}

function drawGate(ctx, view, state, step, isCurrent) {
  const centre = view.project(step.x, step.y, step.z);
  if (!centre) return;
  const rPx = step.r * centre.scale;
  if (rPx < 3) return;
  const pulse = 1 + Math.sin(state.time * 3) * 0.02;
  ctx.save();
  ctx.globalAlpha = isCurrent ? 1 : 0.4;
  ctx.strokeStyle = 'rgba(255,180,84,0.35)';
  ctx.lineWidth = clamp(rPx * 0.16, 2, 22);
  ctx.beginPath(); ctx.arc(centre.x, centre.y, rPx * pulse, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ffb454';
  ctx.lineWidth = clamp(rPx * 0.055, 1.5, 9);
  ctx.beginPath(); ctx.arc(centre.x, centre.y, rPx * pulse, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = clamp(rPx * 0.02, 1, 3.5);
  ctx.beginPath(); ctx.arc(centre.x, centre.y, rPx * 0.93 * pulse, 0, TAU); ctx.stroke();
  // Chevrons march around the ring so it reads as a gate, not a moon.
  ctx.fillStyle = '#ffb454';
  for (let i = 0; i < 8; i++) {
    const a = state.time * 0.7 + (i / 8) * TAU;
    const cx = centre.x + Math.cos(a) * rPx * pulse;
    const cy = centre.y + Math.sin(a) * rPx * pulse;
    const s = clamp(rPx * 0.09, 2, 13);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.7); ctx.lineTo(-s * 0.7, s * 0.7);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  if (isCurrent) label(ctx, { ...centre, y: centre.y - rPx - 14 }, `gate · ${Math.round(centre.dist)} m`);
}

function drawTarget(ctx, view, state) {
  const point = objectivePoint(state);
  const step = currentStep(state);
  if (!point || !step || step.t === 'gate') return;
  const groundY = Math.max(terrainH(point.x, point.z), 0);
  const base = view.project(point.x, groundY + 2, point.z);
  if (!base) return;
  const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
  // Light column, so the objective is findable in fog and dark.
  const top = view.project(point.x, groundY + 420, point.z);
  if (top) {
    const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
    grad.addColorStop(0, `rgba(255,180,84,${0.4 * pulse})`);
    grad.addColorStop(1, 'rgba(255,180,84,0)');
    ctx.fillStyle = grad;
    const halfW = clamp(base.scale * 55, 2, 60);
    ctx.beginPath();
    ctx.moveTo(base.x - halfW, base.y); ctx.lineTo(base.x + halfW, base.y);
    ctx.lineTo(top.x + halfW * 0.3, top.y); ctx.lineTo(top.x - halfW * 0.3, top.y);
    ctx.closePath(); ctx.fill();
  }
  // Pulsing ground ring.
  ctx.strokeStyle = '#ffb454';
  ctx.lineWidth = clamp(base.scale * 5, 1.5, 7);
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * TAU;
    const pt = view.project(point.x + Math.cos(a) * 130, groundY + 3, point.z + Math.sin(a) * 130);
    if (!pt) continue;
    i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y);
  }
  ctx.stroke();
  const names = { drop: 'drop zone', douse: 'fire front', scoop: 'scoop here',
                  beacon: 'low pass', land: step.place || 'land' };
  label(ctx, base, `${names[step.t] || 'objective'} · ${Math.round(base.dist)} m`);

  if (step.t === 'douse') { // the fire itself: flame cones and smoke
    for (let i = 0; i < 26; i++) {
      const fx = point.x + (hash(i, 61) - 0.5) * 420;
      const fz = point.z + (hash(i, 67) - 0.5) * 420;
      const fy = Math.max(terrainH(fx, fz), 0);
      const pt = view.project(fx, fy, fz);
      if (!pt) continue;
      const s = clamp(pt.scale * (34 + Math.sin(state.time * 9 + i * 2) * 10), 2, 90);
      ctx.fillStyle = i % 3 ? 'rgba(232,110,40,0.85)' : 'rgba(255,196,64,0.9)';
      ctx.beginPath();
      ctx.moveTo(pt.x - s * 0.4, pt.y);
      ctx.quadraticCurveTo(pt.x, pt.y - s * 1.9, pt.x + s * 0.4, pt.y);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(60,58,60,0.17)';
    for (let i = 0; i < 7; i++) {
      const pt = view.project(point.x + i * 60, groundY + 180 + i * 130, point.z + i * 24);
      if (!pt) continue;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, clamp(pt.scale * 95, 4, 105), clamp(pt.scale * 44, 3, 50), 0, 0, TAU);
      ctx.fill();
    }
  }
}

function drawCratesParticlesBirds(ctx, view, state) {
  for (const crate of state.crates) {
    const pt = view.project(crate.x, crate.y, crate.z);
    if (!pt) continue;
    const s = clamp(pt.scale * 9, 2, 30);
    if (!crate.landed && crate.age > 0.9) { // parachute
      ctx.strokeStyle = 'rgba(246,236,215,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pt.x - s * 1.5, pt.y - s * 2.1); ctx.lineTo(pt.x, pt.y);
      ctx.moveTo(pt.x + s * 1.5, pt.y - s * 2.1); ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.fillStyle = '#d9553f';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - s * 2.1, s * 1.5, Math.PI, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#8a6b3f';
    ctx.fillRect(pt.x - s / 2, pt.y - s / 2, s, s);
    ctx.strokeStyle = '#5d4726';
    ctx.strokeRect(pt.x - s / 2, pt.y - s / 2, s, s);
  }
  for (const particle of state.particles) {
    const pt = view.project(particle.x, particle.y, particle.z);
    if (!pt) continue;
    ctx.fillStyle = particle.kind === 'water' ? 'rgba(150,210,240,0.75)' : 'rgba(240,250,255,0.8)';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, clamp(pt.scale * 7, 1, 9), 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,32,44,0.85)';
  ctx.lineWidth = 2;
  for (const flock of state.birds) {
    for (let i = 0; i < flock.count; i++) {
      const b = birdPosition(flock, i, state.time);
      const pt = view.project(b.x, b.y, b.z);
      if (!pt || pt.dist > 2600) continue;
      const s = clamp(pt.scale * 7, 1.5, 15);
      const flap = Math.sin(state.time * 9 + i * 1.3) * s * 0.55;
      ctx.beginPath();
      ctx.moveTo(pt.x - s, pt.y - flap);
      ctx.quadraticCurveTo(pt.x, pt.y + s * 0.3, pt.x + s, pt.y - flap);
      ctx.stroke();
    }
  }
}

function drawWeather(ctx, view, state) {
  const w = WEATHER[state.mission.weather];
  if (w.rain) {
    ctx.strokeStyle = 'rgba(200,220,235,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const slant = state.wind.speed * 0.7;
    for (let i = 0; i < 150; i++) {
      const x = (hash(i, Math.floor(state.time * 9)) * view.W + state.time * slant * 22) % view.W;
      const y = (hash(i, 99) * view.H + state.time * 780) % view.H;
      ctx.moveTo(x, y);
      ctx.lineTo(x - slant * 0.55, y + 17);
    }
    ctx.stroke();
  }
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(235,242,255,${state.flash * 0.45})`;
    ctx.fillRect(0, 0, view.W, view.H);
  }
  if (state.mission.weather === 'fog') {
    const grad = ctx.createLinearGradient(0, view.horizon - view.H * 0.2, 0, view.H);
    grad.addColorStop(0, 'rgba(190,205,208,0.25)');
    grad.addColorStop(1, 'rgba(190,205,208,0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, view.W, view.H);
  }
}

/** Draw everything behind the aircraft, back to front. */
export function drawCoast(ctx, view, state) {
  drawSky(ctx, view, state);
  drawTerrain(ctx, view, state);
  drawRunways(ctx, view, state);
  drawTreesAndBoats(ctx, view, state);
  drawPlaces(ctx, view, state);
  drawTarget(ctx, view, state);
  state.mission.steps.forEach((step, i) => {
    if (step.t === 'gate' && i >= state.stepIndex) {
      drawGate(ctx, view, state, step, i === state.stepIndex);
    }
  });
  drawCratesParticlesBirds(ctx, view, state);
  drawClouds(ctx, view, state);
  drawWeather(ctx, view, state);
}
