// The aeroplane herself: a canvas-and-spruce bush plane on twin floats,
// registration MP-37, drawn as layered vector shapes in chase view, plus a
// cockpit frame with the nose and propeller for the inside view.
import { clamp, TAU, WEATHER } from './world.js';

const CREAM = '#f2e3c2', TEAL = '#1d7a78', RED = '#c94f38', DARK = '#26313c';

/** Chase view: the aircraft banking over the coast, prop a blur. */
export function drawPlaneChase(ctx, W, H, state) {
  const p = state.plane;
  const w = WEATHER[state.mission.weather];
  const light = Math.max(w.light, 0.45);
  const cx = W / 2 + (Math.random() - 0.5) * state.shake * 10;
  const cy = H * 0.64 + Math.sin(state.time * 2.1) * 3 - p.pitch * H * 0.05;
  const s = Math.min(W, H) / 600; // aircraft scale

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.roll * 0.92);
  ctx.scale(s, s);

  // Soft shadow blob is drawn on the ground by the coast; here, exhaust puffs.
  if (p.throttle > 0.25 && p.fuel > 0) {
    ctx.fillStyle = 'rgba(230,230,225,0.35)';
    for (let i = 0; i < 3; i++) {
      const t = (state.time * 2 + i / 3) % 1;
      ctx.beginPath();
      ctx.ellipse(16 + t * 26, 34 + t * 44, 5 + t * 13, 3.5 + t * 8, 0, 0, TAU);
      ctx.fill();
    }
  }

  // Tailplane and fin, behind the fuselage.
  ctx.fillStyle = shadeHex(TEAL, light);
  ctx.beginPath(); // horizontal stabiliser
  ctx.moveTo(-58, 62); ctx.lineTo(58, 62); ctx.lineTo(44, 78); ctx.lineTo(-44, 78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shadeHex(RED, light);
  ctx.beginPath(); // fin with the post horn stripe
  ctx.moveTo(-4, 78); ctx.lineTo(0, 30); ctx.quadraticCurveTo(16, 26, 18, 44);
  ctx.lineTo(14, 78); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shadeHex(CREAM, light);
  ctx.font = '700 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MP-37', 4, 66);

  // Main wing: high-wing monoplane, slight dihedral, red tips.
  const wingY = -34;
  for (const side of [-1, 1]) {
    ctx.fillStyle = shadeHex(CREAM, light);
    ctx.beginPath();
    ctx.moveTo(side * 10, wingY - 12);
    ctx.lineTo(side * 168, wingY - 26);
    ctx.quadraticCurveTo(side * 182, wingY - 24, side * 180, wingY - 10);
    ctx.lineTo(side * 12, wingY + 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeHex(RED, light);
    ctx.beginPath();
    ctx.moveTo(side * 138, wingY - 23);
    ctx.lineTo(side * 168, wingY - 26);
    ctx.quadraticCurveTo(side * 182, wingY - 24, side * 180, wingY - 10);
    ctx.lineTo(side * 140, wingY - 6);
    ctx.closePath(); ctx.fill();
    // Aileron hinge line and rib stitching.
    ctx.strokeStyle = 'rgba(90,70,40,0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(side * 30, wingY + 2); ctx.lineTo(side * 172, wingY - 14); ctx.stroke();
    for (let i = 1; i < 7; i++) {
      ctx.beginPath();
      ctx.moveTo(side * (24 + i * 21), wingY - 13 - i * 1.8);
      ctx.lineTo(side * (24 + i * 21), wingY + 6 - i * 2.2);
      ctx.stroke();
    }
    // Wing struts down to the floats.
    ctx.strokeStyle = shadeHex(DARK, light);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(side * 74, wingY + 2); ctx.lineTo(side * 34, 52); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 40, wingY + 6); ctx.lineTo(side * 34, 52); ctx.stroke();
  }
  // Navigation lights: red port, green starboard, blinking strobe.
  const blink = Math.sin(state.time * 6) > 0.72;
  ctx.fillStyle = '#ff4a3c';
  ctx.beginPath(); ctx.arc(-178, wingY - 16, 4.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3ce07a';
  ctx.beginPath(); ctx.arc(178, wingY - 16, 4.5, 0, TAU); ctx.fill();
  if (blink) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(0, 34, 5, 0, TAU); ctx.fill();
  }

  // Fuselage: rounded body tapering to the tail, teal cheatline.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, shadeHex('#cdbb96', light));
  body.addColorStop(0.5, shadeHex(CREAM, light));
  body.addColorStop(1, shadeHex('#b7a37e', light));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-17, -58);
  ctx.quadraticCurveTo(-30, -20, -24, 26);
  ctx.quadraticCurveTo(-16, 66, -6, 80);
  ctx.lineTo(6, 80);
  ctx.quadraticCurveTo(16, 66, 24, 26);
  ctx.quadraticCurveTo(30, -20, 17, -58);
  ctx.quadraticCurveTo(0, -70, -17, -58);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shadeHex(TEAL, light);
  ctx.beginPath();
  ctx.moveTo(-25, 18); ctx.quadraticCurveTo(0, 30, 25, 18);
  ctx.lineTo(23, 34); ctx.quadraticCurveTo(0, 46, -23, 34);
  ctx.closePath(); ctx.fill();

  // Cabin glazing with the pilot's silhouette and a scarf that flutters.
  ctx.fillStyle = shadeHex('#9fd3e8', Math.max(light, 0.55));
  ctx.beginPath();
  ctx.moveTo(-15, -52);
  ctx.quadraticCurveTo(0, -62, 15, -52);
  ctx.lineTo(17, -28);
  ctx.quadraticCurveTo(0, -20, -17, -28);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath(); ctx.arc(0, -41, 6.4, 0, TAU); ctx.fill();      // leather helmet
  ctx.fillStyle = 'rgba(38,49,60,0.9)';
  ctx.fillRect(-6, -44, 12, 3.4);                                   // goggles
  ctx.beginPath(); ctx.ellipse(0, -27, 10, 7.5, 0, 0, TAU); ctx.fill(); // shoulders
  ctx.strokeStyle = shadeHex(RED, light);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(4, -36);
  ctx.quadraticCurveTo(16 + Math.sin(state.time * 11) * 4, -30, 24 + Math.sin(state.time * 13) * 5, -20);
  ctx.stroke();

  // Cargo pod under the belly; water tank gauge stripe when scooping.
  ctx.fillStyle = shadeHex('#8a6b3f', light);
  ctx.beginPath();
  ctx.roundRect(-15, 44, 30, 20, 7);
  ctx.fill();
  if (p.water > 0) {
    ctx.fillStyle = 'rgba(90,180,230,0.9)';
    ctx.fillRect(-13, 62 - p.water * 16, 26, p.water * 16);
  }

  // Twin floats on struts — she lands on water as happily as on strips.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = shadeHex(DARK, light);
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(side * 14, 40); ctx.lineTo(side * 36, 66); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 12, 8); ctx.lineTo(side * 36, 62); ctx.stroke();
    const floatGrad = ctx.createLinearGradient(0, 58, 0, 84);
    floatGrad.addColorStop(0, shadeHex(TEAL, light));
    floatGrad.addColorStop(1, shadeHex('#124f4d', light));
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.moveTo(side * 36 - 11, 66);
    ctx.quadraticCurveTo(side * 36 - 12, 82, side * 36, 84);
    ctx.quadraticCurveTo(side * 36 + 12, 82, side * 36 + 11, 66);
    ctx.quadraticCurveTo(side * 36, 58, side * 36 - 11, 66);
    ctx.closePath(); ctx.fill();
    if (p.gear) { // little wheels poking out of the floats
      ctx.fillStyle = '#1c2229';
      ctx.beginPath(); ctx.arc(side * 36, 88, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = '#cfd8dc';
      ctx.beginPath(); ctx.arc(side * 36, 88, 2.6, 0, TAU); ctx.fill();
    }
  }

  // Engine cowling and the propeller disc, ahead of the cabin.
  ctx.fillStyle = shadeHex(RED, light);
  ctx.beginPath(); ctx.ellipse(0, -62, 17, 12, 0, 0, TAU); ctx.fill();
  ctx.save();
  ctx.translate(0, -66);
  ctx.fillStyle = 'rgba(40,36,32,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 0, 60, 12, 0, 0, TAU); ctx.fill();
  ctx.rotate(Math.sin(p.propAngle) * 0.06);
  ctx.fillStyle = 'rgba(52,42,34,0.75)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 31, 0, 31, 4.6, side * 0.05, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = shadeHex('#e8dcc0', light);
  ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, TAU); ctx.fill();
  ctx.restore();

  // Damage smoke when the hull is hurting.
  if (p.hull < p.hullMax * 0.45) {
    ctx.fillStyle = 'rgba(50,50,54,0.5)';
    for (let i = 0; i < 4; i++) {
      const t = (state.time * 1.4 + i / 4) % 1;
      ctx.beginPath();
      ctx.ellipse(8 + t * 30, -56 + t * 60, 6 + t * 18, 5 + t * 12, 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Cockpit view: window frame, nose, prop arc and the glareshield. */
export function drawCockpit(ctx, W, H, state) {
  const p = state.plane;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-p.roll * 0.12);
  ctx.translate(-W / 2, -H / 2);
  // Nose and spinning prop ahead.
  ctx.fillStyle = '#8e3a2a';
  ctx.beginPath();
  ctx.moveTo(W * 0.42, H * 0.86);
  ctx.quadraticCurveTo(W * 0.5, H * 0.6, W * 0.58, H * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(40,36,32,0.16)';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.68, W * 0.21, H * 0.035, 0, 0, TAU); ctx.fill();
  ctx.restore();

  // Frame pillars and glareshield stay with the pilot, not the horizon.
  ctx.fillStyle = '#1d2a36';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.04, 0); ctx.lineTo(W * 0.085, H); ctx.lineTo(0, H);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.96, 0); ctx.lineTo(W * 0.915, H); ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.045);
  const shield = ctx.createLinearGradient(0, H * 0.8, 0, H);
  shield.addColorStop(0, '#2b3a47');
  shield.addColorStop(1, '#141e28');
  ctx.fillStyle = shield;
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, H * 0.88);
  ctx.quadraticCurveTo(W / 2, H * 0.78, W, H * 0.88);
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  // A paper chart clipped to the shield, and the lucky brass compass.
  ctx.save();
  ctx.translate(W * 0.845, H * 0.845);
  ctx.rotate(-0.06);
  ctx.fillStyle = '#f6ecd7';
  ctx.fillRect(-52, -34, 104, 68);
  ctx.strokeStyle = '#1d7a78';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-40, 24);
  ctx.bezierCurveTo(-16, -6, 6, 10, 34, -22);
  ctx.stroke();
  ctx.fillStyle = '#c94f38';
  ctx.beginPath(); ctx.arc(34, -22, 4, 0, TAU); ctx.fill();
  ctx.restore();
}

function shadeHex(hex, f) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return `rgb(${Math.round(clamp(r * f, 0, 255))},${Math.round(clamp(g * f, 0, 255))},${Math.round(clamp(b * f, 0, 255))})`;
}
