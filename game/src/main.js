// Mistral Post — main: screens, input, the frame loop, and wiring the
// flight model to the coast, the aircraft, the instruments and the sound.
import { loadCareer, resetCareer, buyUpgrade, recordSortie, totalStars, UPGRADES } from './career.js';
import { MISSIONS } from './missions.js';
import { createSortie, stepSortie, currentStep, objectivePoint, sortieResult } from './flight-model.js';
import { makeView, drawCoast } from './render-coast.js';
import { drawPlaneChase, drawCockpit } from './render-plane.js';
import { drawInstruments } from './instruments.js';
import { SoundBank } from './audio.js';
import { clamp, terrainH } from './world.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();

let career = loadCareer();
let state = createSortie(0, career);   // backdrop scene behind the menu
let mode = 'menu';                      // menu | flying | paused | debrief
let camera = 'chase';
let debriefTimer = null;
let recorded = false;

const keys = new Set();
const touch = new Set();
let mouseSteer = null;
let actionPressedQueued = false;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

/* ---------------- menu / hangar ---------------- */
function renderMenu() {
  $('credits').textContent = career.credits;
  $('careerLine').textContent =
    `${career.sorties} sorties flown · ${totalStars(career)} of ${MISSIONS.length * 3} stars`;
  const list = $('missions');
  list.innerHTML = '';
  MISSIONS.forEach((mission, i) => {
    const locked = i + 1 > career.unlocked;
    const stars = career.stars[i] || 0;
    const button = document.createElement('button');
    button.className = 'mission';
    button.disabled = locked;
    button.innerHTML = `<span><b>${mission.title}</b><small>${locked
      ? 'Locked — finish the previous sortie' : mission.brief}</small></span>
      <span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>`;
    button.addEventListener('click', () => startSortie(i));
    list.appendChild(button);
  });
  const shop = $('shop');
  shop.innerHTML = '';
  for (const [key, upgrade] of Object.entries(UPGRADES)) {
    const level = career.upgrades[key];
    const cost = upgrade.cost[level];
    const button = document.createElement('button');
    button.disabled = cost === undefined || career.credits < cost;
    button.innerHTML = `<b>${upgrade.name}</b> ${'●'.repeat(level)}${'○'.repeat(3 - level)}<br>
      <small>${upgrade.desc}${cost === undefined ? ' · fitted' : ` · ${cost} cr`}</small>`;
    button.addEventListener('click', () => { if (buyUpgrade(career, key)) renderMenu(); });
    shop.appendChild(button);
  }
}

function nextSortieIndex() {
  for (let i = 0; i < MISSIONS.length; i++) {
    if (i + 1 <= career.unlocked && !career.stars[i]) return i;
  }
  return Math.min(career.unlocked - 1, MISSIONS.length - 1);
}

function show(id) {
  for (const section of ['menu', 'debrief', 'pause']) {
    $(section).classList.toggle('hidden', section !== id);
  }
  $('hud').classList.toggle('hidden', id !== null);
}

function startSortie(index) {
  sound.ensure();
  state = createSortie(index, career);
  mode = 'flying';
  recorded = false;
  clearTimeout(debriefTimer);
  show(null);
  updateObjectiveHud();
  drainMessages();
}

function toMenu() {
  mode = 'menu';
  state = createSortie(nextSortieIndex(), career);
  renderMenu();
  show('menu');
  sound.update(0, 0, false);
}

function finishSortie() {
  if (recorded) return;
  recorded = true;
  const { stars, credits } = sortieResult(state);
  recordSortie(career, state.missionIndex, stars, credits);
  $('dbStamp').textContent = state.won ? 'Sortie complete' : 'Sortie lost';
  $('dbTitle').textContent = state.mission.title;
  $('dbText').textContent = state.won
    ? 'The coast is supplied, the light is lit, and the kettle is on.'
    : state.failReason;
  $('dbScore').textContent = state.score;
  $('dbStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('dbCredits').textContent = `+${credits}`;
  const p = state.plane;
  const bits = [`${state.stats.gates} gates threaded`];
  if (state.stats.bestDrop !== null) bits.push(`best crate ${Math.round(state.stats.bestDrop)} m from the mark`);
  bits.push(`hull ${Math.round(p.hull / p.hullMax * 100)}%`);
  bits.push(`fuel ${Math.round(p.fuel / p.fuelMax * 100)}% remaining`);
  $('dbDetail').textContent = bits.join(' · ') + '.';
  $('dbNext').disabled = state.missionIndex + 1 >= MISSIONS.length
    || state.missionIndex + 2 > career.unlocked;
  mode = 'debrief';
  show('debrief');
  sound.update(0, 0, false);
}

/* ---------------- HUD ---------------- */
function updateObjectiveHud() {
  const step = currentStep(state);
  if (!step) return;
  $('objTitle').textContent = step.label;
  const point = objectivePoint(state);
  const p = state.plane;
  const dist = Math.hypot(point.x - p.x, point.z - p.z);
  let detail = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km to go` : `${Math.round(dist)} m to go`;
  if (step.t === 'gate') detail += ` · gate at ${step.y} m, you at ${Math.round(p.y)} m`;
  if (step.t === 'drop') detail += ' · Space to release — lead the target';
  if (step.t === 'scoop') detail += state.scoopProgress > 0
    ? ` · scooping ${Math.round(state.scoopProgress * 100)}%` : ' · low, slow, hold Space over water';
  if (step.t === 'douse') detail += p.water > 0.5 ? ' · tank full, Space over the fire' : ' · tank dry';
  if (step.t === 'land') detail += p.gear ? ' · gear down, gentle now' : ' · press G for gear';
  $('objDetail').textContent = detail;
}

function drainMessages() {
  if (!state.messages.length) return;
  $('atc').textContent = state.messages[state.messages.length - 1];
  state.messages.length = 0;
  sound.radio();
}

function drainEvents() {
  for (const event of state.events) {
    if (typeof sound[event] === 'function') sound[event]();
  }
  state.events.length = 0;
}

/* ---------------- input ---------------- */
window.addEventListener('keydown', e => {
  sound.ensure();
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  if (e.repeat) return;
  keys.add(key);
  if (mode === 'flying') {
    if (key === ' ') actionPressedQueued = true;
    if (key === 'g') state.plane.gear = !state.plane.gear;
    if (key === 'f') state.plane.flaps = state.plane.flaps ? 0 : 1;
    if (key === 'c') camera = camera === 'chase' ? 'cockpit' : 'chase';
    if (key === 'r') startSortie(state.missionIndex);
    if (key === 'p' || key === 'escape') { mode = 'paused'; show('pause'); }
  } else if (mode === 'paused' && (key === 'p' || key === 'escape')) {
    mode = 'flying'; show(null);
  }
  if (key === 'm') sound.toggleMute();
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointerdown', e => {
  sound.ensure();
  mouseSteer = { x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', e => {
  if (mouseSteer) { mouseSteer.x = e.clientX; mouseSteer.y = e.clientY; }
});
window.addEventListener('pointerup', () => { mouseSteer = null; });
canvas.addEventListener('wheel', e => {
  if (mode !== 'flying') return;
  e.preventDefault();
  state.plane.throttle = clamp(state.plane.throttle - Math.sign(e.deltaY) * 0.06, 0, 1);
}, { passive: false });

for (const button of document.querySelectorAll('#touch button')) {
  const k = button.dataset.k;
  button.addEventListener('pointerdown', e => {
    e.preventDefault();
    sound.ensure();
    touch.add(k);
    if (k === 'drop') actionPressedQueued = true;
  });
  for (const end of ['pointerup', 'pointerleave', 'pointercancel']) {
    button.addEventListener(end, () => touch.delete(k));
  }
}

function readInput() {
  const input = { pitch: 0, roll: 0, rudder: 0, throttle: 0, brake: false,
                  actionHeld: false, actionPressed: actionPressedQueued };
  actionPressedQueued = false;
  if (keys.has('arrowup') || touch.has('up')) input.pitch += 1;
  if (keys.has('arrowdown') || touch.has('down')) input.pitch -= 1;
  if (keys.has('arrowright') || touch.has('right')) input.roll += 1;
  if (keys.has('arrowleft') || touch.has('left')) input.roll -= 1;
  if (keys.has('w')) input.throttle += 1;
  if (keys.has('s')) input.throttle -= 1;
  if (keys.has('d')) input.rudder += 1;
  if (keys.has('a')) input.rudder -= 1;
  if (keys.has('b')) input.brake = true;
  if (keys.has(' ') || touch.has('drop')) input.actionHeld = true;
  if (mouseSteer && mode === 'flying') {
    input.roll = clamp((mouseSteer.x / window.innerWidth - 0.5) * 2.6, -1, 1);
    input.pitch = clamp((0.5 - mouseSteer.y / window.innerHeight) * 2.4, -1, 1);
  }
  return input;
}

/* ---------------- screenshot scenes ----------------
   ?shot=cover|fire|storm|menu stages a real sortie mid-flight so the
   screenshots in screenshots/ are honest renders of the game itself. */
function stageShot(name) {
  const place = (missionIndex, x, z, y, heading, stepIndex, extra = {}) => {
    state = createSortie(missionIndex, career);
    Object.assign(state.plane, { x, z, y, heading, speed: 62, throttle: 0.72 }, extra);
    state.stepIndex = stepIndex;
    state.time = 14;
    state.messages.length = 0;
    mode = 'flying';
    show(null);
    updateObjectiveHud();
    $('atc').textContent = 'Tower: Mistral Post, the coast is yours. Mind the crosswind.';
  };
  if (name === 'cover') {
    // Dawn, banking toward the Kittiwake gate with the coast below.
    place(0, -1380, 4080, 352, -0.5, 1, { roll: -0.3, pitch: 0.05 });
    state.score = 540;
  } else if (name === 'fire') {
    // Tank full, running in on the Ember Pine fire front.
    place(5, -1850, 25350, 395, -0.36, 1, { roll: 0.24, water: 1, speed: 66 });
    state.score = 1180;
  } else if (name === 'storm') {
    // Rain curtain, first squall gate ahead, lightning weather.
    place(8, -1280, 5720, 596, -0.42, 0, { roll: 0.4, pitch: -0.04, speed: 74, throttle: 0.9 });
    state.score = 260;
    state.flash = 0.35;
  } else if (name === 'landing') {
    // Short final into Gull Rock at dusk, gear down.
    place(2, -1250, 3350, 345, -0.34, 1, { roll: -0.2 });
    state = createSortie(4, career);
    Object.assign(state.plane, { x: 2520, z: 20150, y: Math.max(terrainH(2600, 20800), 2) + 72,
      heading: 0.34, speed: 44, throttle: 0.34, gear: true, flaps: 1, pitch: -0.06, roll: 0.14 });
    state.stepIndex = 2;
    state.time = 20;
    state.score = 1490;
    state.messages.length = 0;
    mode = 'flying';
    show(null);
    updateObjectiveHud();
    $('atc').textContent = 'Tower: Gull Rock strip ahead. Short, wet, and entirely yours.';
  }
  return name === 'menu';
}

/* ---------------- frame loop ---------------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const W = canvas.width, H = canvas.height;

  if (mode === 'flying' && !shotFrozen) {
    const input = readInput();
    stepSortie(state, input, dt / 2);
    stepSortie(state, { ...input, actionPressed: false }, dt / 2);
    drainEvents();
    drainMessages();
    updateObjectiveHud();
    sound.update(state.plane.throttle, state.plane.speed, !state.over);
    if (state.over && !debriefTimer) {
      debriefTimer = setTimeout(finishSortie, state.won ? 700 : 1400);
    }
  } else if (mode === 'menu') {
    state.time += dt;
    state.plane.heading = Math.sin(state.time * 0.05) * 0.35;
    state.plane.roll = Math.cos(state.time * 0.05) * 0.18;
  }

  const view = makeView(W, H, state, camera);
  drawCoast(ctx, view, state);
  if (camera === 'cockpit' && mode !== 'menu') drawCockpit(ctx, W, H, state);
  else drawPlaneChase(ctx, W, H, state);
  if (mode === 'flying' || mode === 'paused' || mode === 'debrief') {
    drawInstruments(ctx, W, H, state, career);
  }
}

/* ---------------- buttons ---------------- */
$('flyBtn').addEventListener('click', () => startSortie(nextSortieIndex()));
$('resetBtn').addEventListener('click', () => { career = resetCareer(); renderMenu(); });
$('resumeBtn').addEventListener('click', () => { mode = 'flying'; show(null); });
$('pauseMenuBtn').addEventListener('click', toMenu);
$('dbMenu').addEventListener('click', toMenu);
$('dbRetry').addEventListener('click', () => startSortie(state.missionIndex));
$('dbNext').addEventListener('click', () =>
  startSortie(Math.min(state.missionIndex + 1, MISSIONS.length - 1)));

const shot = new URLSearchParams(location.search).get('shot');
const shotFrozen = Boolean(shot);
if (shot && !stageShot(shot)) {
  // staged flight scene: HUD up, physics frozen for the photograph
} else {
  renderMenu();
  show('menu');
}
requestAnimationFrame(frame);

// A small handle for play-testing from the console.
window.MistralPost = { startSortie, state: () => state, career: () => career };
