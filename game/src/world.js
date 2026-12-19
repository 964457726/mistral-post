// The Shattered Coast: a deterministic procedural archipelago. The same
// value-noise terrain, places, runways and weather greet every pilot, so a
// route learned on one sortie is still true on the next. Units are metres;
// x is east, z is north, y is altitude above the sea.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

export function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Deterministic hash noise: the coast is generated, never stored. */
export function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u),
              lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}
function fbm(x, z) {
  return noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3) * 0.15;
}

/** Terrain height. Sea level is 0; the island spine bends as it runs north,
 *  settlements sit on flattened coastal ground, and a lagoon west of Ember
 *  Pine gives the fire sorties somewhere to scoop. */
export function terrainH(x, z) {
  const spine = Math.sin(z * 0.00035) * 2600;
  const ridge = Math.max(0, 1 - Math.abs(x - spine) / 3900);
  let h = Math.pow(ridge, 1.6) * 440 * (0.3 + fbm(x * 0.00045, z * 0.00045) * 0.95);
  h += Math.max(0, fbm(x * 0.00012 + 9, z * 0.00012) - 0.68) * 650; // offshore islets
  h -= 14;
  // The lagoon: a sheltered bay carved into the western shore.
  const lagoonD = Math.hypot((x + 4300) / 1900, (z - 24800) / 2600);
  if (lagoonD < 1) {
    const t = 1 - lagoonD * lagoonD * (3 - 2 * lagoonD);
    h = lerp(h, -22, Math.min(1, t * 1.6));
  }
  // Flatten toward each settlement's coastal bench so strips and villages
  // sit by the sea, not on a summit. (PLACES is defined below; terrainH is
  // only called after the module has finished loading it.)
  for (const place of PLACES) {
    const d = Math.hypot(x - place.x, z - place.z);
    if (d < 1750) {
      const t = clamp((1750 - d) / 850, 0, 1); // full bench within 900 m
      h = lerp(h, place.base, t * t * (3 - 2 * t) * 0.99);
    }
  }
  return h;
}

export const PLACES = [
  { name: 'Port Sable',       x: 0,     z: 0,     kind: 'port',       base: 24 },
  { name: 'Kittiwake Light',  x: -2400, z: 5200,  kind: 'lighthouse', base: 18 },
  { name: 'Herring Cove',     x: 1800,  z: 9800,  kind: 'village',    base: 30 },
  { name: 'St. Brine Abbey',  x: -1500, z: 15200, kind: 'village',    base: 46 },
  { name: 'Gull Rock Strip',  x: 2600,  z: 20800, kind: 'strip',      base: 38 },
  { name: 'Ember Pine',       x: -2800, z: 26800, kind: 'village',    base: 52 },
  { name: 'Cape Vesper',      x: 900,   z: 33000, kind: 'lighthouse', base: 26 },
  { name: 'Northwatch',       x: -600,  z: 39800, kind: 'port',       base: 28 },
];
for (const p of PLACES) p.y = Math.max(terrainH(p.x, p.z), 2);

export const RUNWAYS = PLACES
  .filter(p => p.kind === 'port' || p.kind === 'strip')
  .map(p => ({ name: p.name, x: p.x, z: p.z, y: p.y, heading: 0.12,
               len: p.kind === 'port' ? 900 : 520, width: 46 }));

export function runwayByName(name) { return RUNWAYS.find(r => r.name === name); }

/** Is a point over a runway surface? Returns the runway or null. */
export function onRunway(x, z) {
  for (const r of RUNWAYS) {
    const dx = x - r.x, dz = z - r.z;
    const along = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
    const across = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
    if (Math.abs(along) < r.len / 2 && Math.abs(across) < r.width / 2) return r;
  }
  return null;
}

/** Sky, light and visibility for each weather the coast can throw at you. */
export const WEATHER = {
  dawn:  { sky: ['#2b4a73', '#e8906a', '#ffd9a0'], sun: 0.25, fog: 9500,  rain: 0, light: 0.88 },
  day:   { sky: ['#3a7bd5', '#9fd3e8', '#eaf6f7'], sun: 0.8,  fog: 15000, rain: 0, light: 1.0 },
  dusk:  { sky: ['#33254f', '#b85c5c', '#ffb454'], sun: 0.12, fog: 8500,  rain: 0, light: 0.72 },
  fog:   { sky: ['#5a6b74', '#9db3ba', '#cfd8d4'], sun: 0.45, fog: 2700,  rain: 0, light: 0.78 },
  night: { sky: ['#060d1f', '#12263f', '#274b63'], sun: -0.4, fog: 7500,  rain: 0, light: 0.42 },
  storm: { sky: ['#232f3d', '#46586a', '#7d929e'], sun: 0.35, fog: 4400,  rain: 1, light: 0.62 },
};

/** Cloud field seeded along the route; drifts with the wind while you fly. */
export function makeClouds(seed) {
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (hash(i, seed) - 0.5) * 14000 + Math.sin(i * 1.7) * 1500,
      z: hash(i + 40, seed) * 44000 - 2000,
      y: 620 + hash(i + 80, seed) * 700,
      r: 260 + hash(i + 120, seed) * 520,
      puffs: 4 + Math.floor(hash(i + 160, seed) * 4),
    });
  }
  return clouds;
}

/** A flock of gulls circling a point: pretty, and solid. */
export function makeBirds(seed) {
  const flocks = [];
  for (let i = 0; i < 7; i++) {
    flocks.push({
      cx: (hash(i, seed + 7) - 0.5) * 6000,
      cz: 3000 + hash(i + 9, seed + 7) * 34000,
      cy: 180 + hash(i + 18, seed + 7) * 320,
      r: 220 + hash(i + 27, seed + 7) * 260,
      phase: hash(i + 36, seed + 7) * TAU,
      count: 5 + Math.floor(hash(i + 45, seed + 7) * 5),
    });
  }
  return flocks;
}
