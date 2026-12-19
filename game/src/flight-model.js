// The flight model and sortie rules: energy, stall, wind, fuel, hull,
// cargo, water, landings and the objective sequence. Rendering reads this
// state; nothing here touches the canvas, so the rules can be reasoned
// about (and tested) on their own.
import { clamp, angDiff, terrainH, onRunway, runwayByName, PLACES,
         makeClouds, makeBirds } from './world.js';
import { MISSIONS, ATC } from './missions.js';

export function createSortie(missionIndex, career) {
  const mission = MISSIONS[missionIndex];
  const startPlace = PLACES.find(p => p.name === (mission.start || 'Port Sable'));
  const tankFactor = 1 + career.upgrades.tank * 0.35;
  const state = {
    mission, missionIndex, stepIndex: 0,
    time: 0, timeLeft: mission.time, score: 0, over: false, won: false,
    failReason: '', shake: 0, flash: 0, lightningIn: 5 + Math.random() * 7,
    wind: { dir: -Math.PI / 2, speed: mission.wind }, // off the western sea
    clouds: makeClouds(missionIndex * 13 + 3),
    birds: makeBirds(missionIndex * 7 + 1),
    crates: [], particles: [], events: [], messages: [],
    scoopProgress: 0, dropCooldown: 0, birdCooldown: 0, warnCooldown: 0,
    fuelWarned: false, stats: { gates: 0, drops: 0, landings: 0, bestDrop: null },
    plane: {
      x: startPlace.x, z: startPlace.z - 1500, y: startPlace.y + 380,
      heading: 0, pitch: 0.02, roll: 0, speed: 58, vspeed: 0,
      throttle: 0.66, gear: false, flaps: 0, onGround: false, onWater: false,
      fuel: (mission.fuel ?? 1) * tankFactor, fuelMax: tankFactor,
      hull: 100 * (1 + career.upgrades.hull * 0.3),
      hullMax: 100 * (1 + career.upgrades.hull * 0.3),
      water: 0, engineFactor: 1 + career.upgrades.engine * 0.12,
      stalled: false, propAngle: 0,
    },
  };
  say(state, pick(ATC.start));
  return state;
}

function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
export function say(state, text) { state.messages.push(text); }
function emit(state, event) { state.events.push(event); }

export function currentStep(state) { return state.mission.steps[state.stepIndex]; }

/** Where the amber marker points: the current objective in world metres. */
export function objectivePoint(state) {
  const step = currentStep(state);
  if (!step) return null;
  if (step.t === 'land') {
    const r = runwayByName(step.place);
    return { x: r.x, z: r.z, y: r.y + 30, step };
  }
  return { x: step.x, z: step.z, y: step.y ?? Math.max(terrainH(step.x, step.z), 0) + 20, step };
}

export function birdPosition(flock, i, time) {
  const a = flock.phase + time * 0.11 + i * 0.55;
  return {
    x: flock.cx + Math.cos(a) * flock.r + Math.sin(i * 2.3) * 26,
    z: flock.cz + Math.sin(a) * flock.r + Math.cos(i * 1.7) * 26,
    y: flock.cy + Math.sin(time * 0.7 + i) * 16,
    heading: a + Math.PI / 2,
  };
}

function advance(state, points, event, message) {
  state.score += points;
  if (event) emit(state, event);
  if (message) say(state, message);
  state.stepIndex += 1;
  state.scoopProgress = 0;
  if (state.stepIndex >= state.mission.steps.length) finish(state, true);
}

function finish(state, won, reason = '') {
  if (state.over) return;
  state.over = true;
  state.won = won;
  state.failReason = reason;
  if (won) {
    const p = state.plane;
    state.score += Math.round(state.timeLeft * 1.5);          // time in hand
    state.score += Math.round(p.hull * 2 + (p.fuel / p.fuelMax) * 250);
    emit(state, 'success');
  } else {
    emit(state, 'crash');
  }
}

/** Star rating and credit payout for a finished sortie. */
export function sortieResult(state) {
  const par = state.mission.steps.length * 520 + 900;
  const ratio = state.score / par;
  const stars = !state.won ? 0 : ratio >= 0.78 ? 3 : ratio >= 0.52 ? 2 : 1;
  return { stars, credits: state.won ? Math.round(state.score / 11) : 0, par };
}

function damage(state, amount, why) {
  const p = state.plane;
  p.hull -= amount;
  state.shake = Math.min(1, state.shake + amount / 40);
  if (p.hull <= 0) {
    p.hull = 0;
    finish(state, false, why || 'The hull gave up. The coast keeps the wreck as a landmark.');
  }
}

/** Space pressed: drop a crate, or dump the tank, depending on the step. */
function releaseAction(state) {
  const step = currentStep(state);
  const p = state.plane;
  if (!step || state.dropCooldown > 0 || p.onGround) return;
  if (step.t === 'drop') {
    state.dropCooldown = 2.5;
    state.crates.push({
      x: p.x, z: p.z, y: p.y - 4,
      vx: Math.sin(p.heading) * p.speed * 0.92,
      vz: Math.cos(p.heading) * p.speed * 0.92,
      vy: p.vspeed, age: 0, landed: false, stepIndex: state.stepIndex,
    });
    emit(state, 'drop');
    say(state, 'You: Crate away!');
  } else if (step.t === 'douse') {
    if (p.water < 0.5) { say(state, 'Tower: Tank is dry. Scoop the lagoon first.'); return; }
    p.water = 0;
    state.dropCooldown = 2;
    for (let i = 0; i < 90; i++) {
      state.particles.push({
        x: p.x + (Math.random() - 0.5) * 30, z: p.z + (Math.random() - 0.5) * 30,
        y: p.y - 6, vx: Math.sin(p.heading) * p.speed * 0.7, vz: Math.cos(p.heading) * p.speed * 0.7,
        vy: -14 - Math.random() * 10, life: 2.6, kind: 'water',
      });
    }
    emit(state, 'splash');
    const dist = Math.hypot(p.x - step.x, p.z - step.z);
    if (dist < 700 && p.y < Math.max(terrainH(step.x, step.z), 0) + 520) {
      advance(state, Math.round(650 - dist * 0.35), 'success', pick(ATC.douse));
    } else {
      state.score = Math.max(0, state.score - 80);
      say(state, 'Tower: That water fell on grateful, unburning pine. Refill and retry.');
    }
  }
}

function updateCrates(state, dt) {
  for (const crate of state.crates) {
    if (crate.landed) continue;
    crate.age += dt;
    const chute = crate.age > 0.9;
    crate.vy = chute ? Math.max(crate.vy - 30 * dt, -13) : crate.vy - 9.8 * dt;
    const drag = chute ? 0.55 : 0.04;
    crate.vx += (Math.sin(state.wind.dir) * state.wind.speed - crate.vx) * drag * dt;
    crate.vz += (Math.cos(state.wind.dir) * state.wind.speed - crate.vz) * drag * dt;
    crate.x += crate.vx * dt;
    crate.z += crate.vz * dt;
    crate.y += crate.vy * dt;
    const surface = Math.max(terrainH(crate.x, crate.z), 0);
    if (crate.y <= surface + 1) {
      crate.y = surface + 1;
      crate.landed = true;
      emit(state, 'splash');
      const step = state.mission.steps[crate.stepIndex];
      if (step && crate.stepIndex === state.stepIndex) {
        const dist = Math.hypot(crate.x - step.x, crate.z - step.z);
        state.stats.bestDrop = state.stats.bestDrop === null ? dist
          : Math.min(state.stats.bestDrop, dist);
        if (dist < 340) {
          state.stats.drops += 1;
          advance(state, Math.round(640 - dist * 0.95), 'success', pick(ATC.dropGood));
        } else {
          state.score = Math.max(0, state.score - 60);
          say(state, pick(ATC.dropMiss) + ` (${Math.round(dist)} m out)`);
        }
      }
    }
  }
}

function touchdown(state, surface, onWater) {
  const p = state.plane;
  const runway = onWater ? null : onRunway(p.x, p.z);
  const slope = Math.abs(terrainH(p.x + 40, p.z) - terrainH(p.x - 40, p.z)) / 80
              + Math.abs(terrainH(p.x, p.z + 40) - terrainH(p.x, p.z - 40)) / 80;
  const aligned = runway ? Math.abs(angDiff(p.heading, runway.heading)) < 0.55
                         || Math.abs(angDiff(p.heading, runway.heading + Math.PI)) < 0.55 : false;
  const gentle = p.vspeed > -8 && p.speed < 57 && Math.abs(p.roll) < 0.52;

  if (!gentle || (!runway && !onWater && slope > 0.7)) {
    const severity = clamp((-p.vspeed - 4) * 6 + Math.max(0, p.speed - 52), 7, 70);
    damage(state, severity);
    emit(state, 'thud');
    say(state, pick(ATC.rough));
    if (state.over) return;
    if (p.vspeed < -15 || (p.speed > 78 && slope > 0.7)) {
      finish(state, false, 'A landing the undercarriage will not forgive.');
      return;
    }
    if (p.speed > 36 && p.vspeed < -4.5) {
      p.y = surface + 6;               // bounce, if she has the speed for it
      p.vspeed = -p.vspeed * 0.26;
      p.pitch = Math.max(p.pitch, 0.08);
      return;
    }
    // A bent but rolling arrival: she stays down, damaged, and can taxi
    // or take off again if the hull allows. Fall through to the rollout.
    p.speed *= 0.55;
  }

  p.onGround = true;
  p.onWater = onWater;
  p.y = surface + 2;
  p.vspeed = 0;
  p.pitch = 0;
  p.roll = 0;
  emit(state, onWater ? 'splash' : 'thud');
  state.stats.landings += 1;

  const step = currentStep(state);
  const targetStrip = step && step.t === 'land' ? runwayByName(step.place) : null;
  const nearStrip = targetStrip
    && Math.hypot(p.x - targetStrip.x, p.z - targetStrip.z) < 560;
  if (step && step.t === 'land' && ((runway && runway.name === step.place) || nearStrip)) {
    if (!p.gear) {
      damage(state, 18);
      say(state, 'Tower: Gear-up arrival. The belly will remember that.');
    }
    const onStrip = Boolean(runway && runway.name === step.place);
    const quality = clamp(820 - Math.max(0, p.speed - 34) * 9
                          - (aligned ? 0 : 220) - (p.gear ? 0 : 260)
                          - (onStrip ? 0 : 240), 120, 820);
    advance(state, Math.round(quality), 'success',
      !onStrip ? 'Tower: Down in the field by the strip. The walk is short; it counts.'
        : quality > 640 ? 'Tower: Greased it. The kettle is already on.'
                        : 'Tower: Down and staying down. That counts.');
  } else if (p.fuel <= 0) {
    finish(state, false, 'Out of fuel, down safely, and a long walk from anywhere.');
  } else {
    say(state, onWater ? 'Tower: Floating nicely. Throttle up to take off again.'
                       : 'Tower: Down safe. Throttle up and climb away when ready.');
  }
}

/**
 * Advance the sortie. input: {pitch, roll, rudder, throttle, brake,
 * actionHeld, actionPressed} with axes in -1..1.
 */
export function stepSortie(state, input, dt) {
  if (state.over) return;
  const p = state.plane;
  const mission = state.mission;
  state.time += dt;
  state.timeLeft -= dt;
  state.dropCooldown = Math.max(0, state.dropCooldown - dt);
  state.birdCooldown = Math.max(0, state.birdCooldown - dt);
  state.warnCooldown = Math.max(0, state.warnCooldown - dt);
  state.shake = Math.max(0, state.shake - dt * 1.6);
  state.flash = Math.max(0, state.flash - dt * 3);
  if (state.timeLeft <= 0) {
    finish(state, false, 'Out of time. The mail, the medicine and the moment all moved on.');
    return;
  }
  if (input.actionPressed) releaseAction(state);

  // --- controls and energy ---
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.55, 0, 1);
  const stallSpeed = 27 - p.flaps * 5 + p.water * 4;
  p.stalled = !p.onGround && p.speed < stallSpeed;
  if (p.stalled && state.warnCooldown <= 0) { emit(state, 'warning'); state.warnCooldown = 0.9; }

  const authority = clamp(p.speed / 45, 0.35, 1.15);
  if (!p.onGround) {
    p.pitch = clamp(p.pitch + input.pitch * dt * 0.85 * authority, -0.58, 0.48);
    p.roll = clamp(p.roll + input.roll * dt * 2.4 * authority, -1.05, 1.05);
    if (input.roll === 0) p.roll -= p.roll * dt * 1.1;      // dihedral settles her
    if (input.pitch === 0) p.pitch -= p.pitch * dt * 0.35;
    if (p.stalled) p.pitch = Math.max(p.pitch - dt * 0.7, -0.5); // nose drops
  }

  const thrust = p.fuel > 0 ? p.throttle * 16.5 * p.engineFactor : 0;
  const drag = 0.0022 * p.speed * p.speed + p.flaps * 1.6 + (p.gear ? 0.7 : 0)
             + Math.abs(p.roll) * 1.1 + p.water * 1.4;
  const gravity = Math.sin(p.pitch) * 9.8 * 0.82;
  p.speed = clamp(p.speed + (thrust - drag - gravity) * dt, 0, 112);
  if (input.brake && p.onGround) p.speed = Math.max(0, p.speed - 16 * dt);
  if (p.onGround && p.throttle < 0.15) p.speed = Math.max(0, p.speed - 4.5 * dt);

  // Fuel: cruise is cheap, full throttle is a short story.
  if (p.fuel > 0) {
    p.fuel = Math.max(0, p.fuel - (0.0006 + 0.0022 * Math.pow(p.throttle, 3)) * dt);
    if (!state.fuelWarned && p.fuel / p.fuelMax < 0.22) {
      state.fuelWarned = true;
      say(state, pick(ATC.lowFuel));
    }
  }
  p.propAngle += dt * (4 + p.throttle * 55) * (p.fuel > 0 ? 1 : 0.25);

  // --- heading, wind, turbulence ---
  const gust = mission.weather === 'storm'
    ? Math.sin(state.time * 1.7) * 0.5 + Math.sin(state.time * 4.3) * 0.3 : 0;
  if (!p.onGround) {
    p.heading += (Math.tan(p.roll) * 9.8 / Math.max(p.speed, 22)
                  + input.rudder * 0.22 * authority) * dt;
    p.roll += gust * dt * 0.22;
    p.pitch = clamp(p.pitch + gust * dt * 0.05, -0.58, 0.48);
  } else {
    p.heading += (input.rudder + input.roll * 0.6) * dt * clamp(p.speed / 18, 0, 1) * 0.7;
  }
  const windX = Math.sin(state.wind.dir) * (state.wind.speed + gust * 4);
  const windZ = Math.cos(state.wind.dir) * (state.wind.speed + gust * 4);

  const liftSink = p.stalled ? (stallSpeed - p.speed) * 0.55 : 0;
  p.vspeed = p.onGround ? 0 : Math.sin(p.pitch) * p.speed - liftSink - p.water * 1.2;
  p.x += (Math.sin(p.heading) * p.speed * Math.cos(p.pitch) + windX) * dt;
  p.z += (Math.cos(p.heading) * p.speed * Math.cos(p.pitch) + windZ) * dt;
  p.y += p.vspeed * dt;
  p.y = Math.min(p.y, 2400);

  // Take off again from a strip or the water.
  const groundHere = terrainH(p.x, p.z);
  const surface = Math.max(groundHere, 0);
  if (p.onGround && p.speed > 31 && input.pitch > 0.1) {
    p.onGround = false;
    p.y = surface + 5;
    p.pitch = 0.16;
    say(state, 'Tower: Airborne again. The coast missed you briefly.');
  } else if (!p.onGround && p.y <= surface + 2) {
    touchdown(state, surface, groundHere < 0);
    if (state.over) return;
  }
  if (p.onGround) p.y = Math.max(terrainH(p.x, p.z), 0) + 2;

  // --- storm lightning ---
  if (mission.weather === 'storm') {
    state.lightningIn -= dt;
    if (state.lightningIn <= 0) {
      state.lightningIn = 6 + Math.random() * 9;
      state.flash = 1;
      emit(state, 'thunder');
      if (p.y > 780 && Math.random() < 0.4) {
        damage(state, 9, 'Lightning found the tall, wet, metal thing. It was you.');
        say(state, pick(ATC.storm));
      }
    }
  }

  // --- birds are solid ---
  if (state.birdCooldown <= 0 && !p.onGround) {
    outer: for (const flock of state.birds) {
      for (let i = 0; i < flock.count; i++) {
        const b = birdPosition(flock, i, state.time);
        if (Math.hypot(b.x - p.x, b.z - p.z) < 16 && Math.abs(b.y - p.y) < 12) {
          state.birdCooldown = 4;
          damage(state, 11);
          emit(state, 'thud');
          say(state, 'Tower: Bird strike! The gull sends its regards and an invoice.');
          break outer;
        }
      }
    }
  }

  // --- clouds drift with the wind ---
  for (const cloud of state.clouds) {
    cloud.x += windX * dt * 0.55;
    cloud.z += windZ * dt * 0.55;
    if (cloud.x > 9000) cloud.x = -9000;
    if (cloud.x < -9000) cloud.x = 9000;
  }

  updateCrates(state, dt);
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.vy -= 9.8 * dt * 0.6;
    particle.x += particle.vx * dt;
    particle.z += particle.vz * dt;
    particle.y += particle.vy * dt;
  }
  state.particles = state.particles.filter(pt => pt.life > 0 && pt.y > 0);

  // --- objectives that complete by flying through / past / low ---
  const step = currentStep(state);
  if (!step || p.onGround) return;
  if (step.t === 'gate') {
    const dist = Math.hypot(p.x - step.x, p.z - step.z, (p.y - step.y) * 1.15);
    if (dist < step.r + 26) {
      state.stats.gates += 1;
      const centreBonus = Math.round(clamp(1 - dist / (step.r + 26), 0, 1) * 220);
      advance(state, 320 + centreBonus, 'gate', pick(ATC.gate));
    }
  } else if (step.t === 'beacon') {
    const dist = Math.hypot(p.x - step.x, p.z - step.z);
    if (dist < 380 && p.y < step.y + 90) {
      const lowBonus = Math.round(clamp((step.y + 90 - p.y) / 160, 0, 1) * 180);
      advance(state, 340 + lowBonus, 'gate', pick(ATC.beacon));
    }
  } else if (step.t === 'scoop') {
    const overWater = terrainH(p.x, p.z) < 0;
    const skimming = overWater && p.y < 52 && p.speed > 34 && p.speed < 74;
    if (input.actionHeld && skimming) {
      state.scoopProgress = clamp(state.scoopProgress + dt / 3, 0, 1);
      p.water = state.scoopProgress;
      if (Math.random() < 0.7) {
        state.particles.push({ x: p.x, z: p.z - 8, y: 3, vx: -Math.sin(p.heading) * 12,
          vz: -Math.cos(p.heading) * 12, vy: 9 + Math.random() * 7, life: 0.8, kind: 'spray' });
      }
      if (state.scoopProgress >= 1) advance(state, 240, 'splash', pick(ATC.scoop));
    } else if (input.actionHeld && state.warnCooldown <= 0) {
      state.warnCooldown = 2.5;
      say(state, overWater ? 'Tower: Lower and slower to scoop — under 52 m, under 74 m/s.'
                           : 'Tower: That is land. The lagoon is the wet part.');
    }
  }
}
