// Instruments that look flown rather than drawn: brass-rimmed dials for
// speed, altitude, heading and climb, a compass tape, fuel and hull bars,
// gear and flap lamps, a coast minimap and an objective pointer.
import { clamp, TAU, PLACES, terrainH } from './world.js';
import { objectivePoint } from './flight-model.js';

const FACE = '#16222e', RIM = '#b49b6d', INK = '#f6ecd7', AMBER = '#ffb454';

function dial(ctx, x, y, r, label, value, min, max, unit, redFrom = null) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = RIM;
  ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, TAU); ctx.fill();
  ctx.fillStyle = FACE;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * (i / 10);
    const inner = i % 5 === 0 ? r * 0.72 : r * 0.82;
    ctx.strokeStyle = redFrom !== null && min + (max - min) * (i / 10) >= redFrom ? '#ff6a55' : INK;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const t = clamp((value - min) / (max - min), 0, 1);
  const a = a0 + (a1 - a0) * t;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-Math.cos(a) * r * 0.18, -Math.sin(a) * r * 0.18);
  ctx.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
  ctx.stroke();
  ctx.fillStyle = RIM;
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU); ctx.fill();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = '700 11px Georgia, serif';
  ctx.fillText(label, 0, r * 0.52);
  ctx.font = '700 15px ui-monospace, monospace';
  ctx.fillText(`${Math.round(value)}`, 0, r * 0.52 + 17);
  ctx.font = '10px Georgia, serif';
  ctx.fillStyle = 'rgba(246,236,215,0.7)';
  ctx.fillText(unit, 0, -r * 0.42);
  ctx.restore();
}

function bar(ctx, x, y, w, label, frac, colour) {
  ctx.fillStyle = 'rgba(246,236,215,0.85)';
  ctx.font = '700 11px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = 'rgba(10,24,38,0.75)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 4); ctx.fill();
  ctx.fillStyle = frac < 0.22 ? '#ff6a55' : colour;
  if (frac > 0.01) {
    ctx.beginPath(); ctx.roundRect(x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), 9, 3); ctx.fill();
  }
}

function compassTape(ctx, W, heading) {
  const w = Math.min(430, W * 0.42), x = W / 2 - w / 2, y = 86;
  ctx.fillStyle = 'rgba(10,24,38,0.62)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 30, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,84,0.5)';
  ctx.stroke();
  const deg = ((heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const value = ((Math.round(deg / 15) * 15 + d) % 360 + 360) % 360;
    const offset = ((value - deg + 540) % 360) - 180;
    const sx = W / 2 + offset * (w / 130);
    if (sx < x + 8 || sx > x + w - 8) continue;
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    ctx.fillStyle = names[value] ? AMBER : 'rgba(246,236,215,0.75)';
    ctx.font = names[value] ? '700 15px Georgia, serif' : '11px ui-monospace, monospace';
    if (names[value] || value % 30 === 0) ctx.fillText(names[value] || String(value / 10).padStart(2, '0'), sx, y + 20);
  }
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, y + 30); ctx.lineTo(W / 2 + 7, y + 30); ctx.lineTo(W / 2, y + 20);
  ctx.closePath(); ctx.fill();
}

function minimap(ctx, W, state, radarLevel) {
  const r = 76, cx = W - r - 18, cy = r + 18;
  const range = 9000 + radarLevel * 4500;
  const p = state.plane;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
  ctx.fillStyle = 'rgba(23,69,107,0.88)';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  // The island spine, drawn from the same terrain the pilot flies over.
  ctx.fillStyle = 'rgba(111,158,87,0.95)';
  for (let gz = -14; gz <= 14; gz++) {
    for (let gx = -14; gx <= 14; gx++) {
      const wx = p.x + gx * range / 14, wz = p.z + gz * range / 14;
      if (terrainH(wx, wz) <= 0) continue;
      ctx.fillRect(cx + gx * r / 14 - r / 28, cy - gz * r / 14 - r / 28, r / 14 + 1, r / 14 + 1);
    }
  }
  const plot = (x, z) => [cx + (x - p.x) / range * r, cy - (z - p.z) / range * r];
  ctx.fillStyle = INK;
  for (const place of PLACES) {
    const [sx, sy] = plot(place.x, place.z);
    if (Math.hypot(sx - cx, sy - cy) > r - 4) continue;
    ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, TAU); ctx.fill();
  }
  const point = objectivePoint(state);
  if (point) {
    let [sx, sy] = plot(point.x, point.z);
    const d = Math.hypot(sx - cx, sy - cy);
    if (d > r - 9) { sx = cx + (sx - cx) / d * (r - 9); sy = cy + (sy - cy) / d * (r - 9); }
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(sx, sy, 5 + Math.sin(state.time * 5) * 1.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(sx, sy, 9, 0, TAU); ctx.stroke();
  }
  // Own ship, pointing where she points.
  ctx.translate(cx, cy);
  ctx.rotate(p.heading);
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = RIM;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '700 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r - 5);
  if (radarLevel > 0 && state.mission.weather === 'storm') {
    ctx.fillStyle = 'rgba(255,106,85,0.9)';
    ctx.font = '11px Georgia, serif';
    ctx.fillText('storm cells', cx, cy + r + 16);
  }
}

function objectivePointer(ctx, W, H, state) {
  const point = objectivePoint(state);
  if (!point) return;
  const p = state.plane;
  const bearing = Math.atan2(point.x - p.x, point.z - p.z);
  let rel = bearing - p.heading;
  while (rel > Math.PI) rel -= TAU;
  while (rel < -Math.PI) rel += TAU;
  const dist = Math.hypot(point.x - p.x, point.z - p.z);
  // Arrow on a ring around the aircraft: turn toward the amber point.
  const cx = W / 2, cy = H * 0.62, r = Math.min(W, H) * 0.3;
  const sx = cx + Math.sin(rel) * r, sy = cy - Math.cos(rel) * r * 0.62;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rel);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(10,24,38,0.6)';
  ctx.font = '700 13px ui-monospace, monospace';
  ctx.textAlign = 'center';
  const text = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
  const width = ctx.measureText(text).width + 14;
  ctx.beginPath(); ctx.roundRect(sx - width / 2, sy + 12, width, 20, 5); ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillText(text, sx, sy + 27);
}

/** The whole instrument layer for one frame. */
export function drawInstruments(ctx, W, H, state, career) {
  const p = state.plane;
  compassTape(ctx, W, p.heading);
  minimap(ctx, W, state, career.upgrades.radar);
  objectivePointer(ctx, W, H, state);

  // Score and clock, top left.
  ctx.fillStyle = 'rgba(10,24,38,0.62)';
  ctx.beginPath(); ctx.roundRect(14, 14, 196, 58, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,84,0.5)';
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.font = '700 19px ui-monospace, monospace';
  ctx.fillText(`SCORE ${state.score}`, 26, 40);
  const mins = Math.max(0, Math.floor(state.timeLeft / 60));
  const secs = Math.max(0, Math.floor(state.timeLeft % 60));
  ctx.fillStyle = state.timeLeft < 45 ? '#ff6a55' : AMBER;
  ctx.font = '700 16px ui-monospace, monospace';
  ctx.fillText(`TIME ${mins}:${String(secs).padStart(2, '0')}`, 26, 63);

  // Bottom panel: four dials and the bars that turn a sortie into decisions.
  const panelW = Math.min(760, W - 24), panelH = 130;
  const px = W / 2 - panelW / 2, py = H - panelH - 12;
  ctx.fillStyle = 'rgba(13,26,38,0.78)';
  ctx.beginPath(); ctx.roundRect(px, py, panelW, panelH, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(180,155,109,0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const dialR = 43, dialY = py + panelH / 2 - 7;
  const spacing = panelW / 7.2;
  dial(ctx, px + spacing * 0.85, dialY, dialR, 'SPD', p.speed * 1.94, 0, 220, 'knots', 195);
  dial(ctx, px + spacing * 2.15, dialY, dialR, 'ALT', Math.max(p.y, 0) * 3.28, 0, 6000, 'feet');
  const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  dial(ctx, px + spacing * 3.45, dialY, dialR, 'HDG', headingDeg, 0, 360, 'degrees');
  dial(ctx, px + spacing * 4.75, dialY, dialR, 'CLIMB', p.vspeed * 3.28, -60, 60, 'ft / s');

  const barX = px + spacing * 5.55, barW = panelW - spacing * 5.55 - 18;
  bar(ctx, barX, py + 24, barW, 'FUEL', p.fuel / p.fuelMax, '#ffb454');
  bar(ctx, barX, py + 52, barW, 'HULL', p.hull / p.hullMax, '#7fc97f');
  bar(ctx, barX, py + 80, barW, p.water > 0 ? 'WATER TANK' : 'THROTTLE',
      p.water > 0 ? p.water : p.throttle, p.water > 0 ? '#5ab4e6' : '#e8dcc0');

  // Gear and flap lamps, plus the wind she is fighting.
  ctx.font = '700 11px Georgia, serif';
  ctx.textAlign = 'left';
  const lamp = (x, label, on, colour) => {
    ctx.fillStyle = on ? colour : 'rgba(246,236,215,0.25)';
    ctx.beginPath(); ctx.arc(x, py + panelH - 14, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(246,236,215,0.85)';
    ctx.fillText(label, x + 9, py + panelH - 10);
  };
  lamp(px + 18, p.gear ? 'GEAR DOWN' : 'GEAR UP', p.gear, '#7fc97f');
  lamp(px + 118, p.flaps ? 'FLAPS' : 'FLAPS UP', p.flaps > 0, AMBER);
  ctx.fillStyle = 'rgba(246,236,215,0.85)';
  ctx.fillText(`WIND ${Math.round(state.wind.speed * 1.94)} kt W`, px + 208, py + panelH - 10);
  if (p.stalled) {
    ctx.fillStyle = Math.sin(state.time * 10) > 0 ? '#ff6a55' : '#ffd9a0';
    ctx.font = '900 17px Georgia, serif';
    ctx.fillText('STALL — NOSE DOWN', px + 330, py + panelH - 10);
  }
}
