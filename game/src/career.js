// Pilot career: unlocked sorties, star ratings, credits and hangar refits,
// kept in localStorage so the coast remembers you between visits.
const SAVE_KEY = 'mistral-post-career-v1';

export const UPGRADES = {
  engine: { name: 'Bigger radial engine', desc: '+12% power and climb', cost: [120, 260, 480] },
  tank:   { name: 'Long-range tank',      desc: '+35% fuel capacity',   cost: [100, 220, 420] },
  hull:   { name: 'Reinforced hull',      desc: '+30% hull, softer landings', cost: [100, 220, 420] },
  radar:  { name: 'Coast radar',          desc: 'Wider minimap, storm cells marked', cost: [90, 200, 380] },
};

export function loadCareer() {
  const fresh = { unlocked: 1, stars: {}, credits: 0, sorties: 0,
                  upgrades: { engine: 0, tank: 0, hull: 0, radar: 0 } };
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved && saved.upgrades) return Object.assign(fresh, saved);
  } catch (e) { /* private mode: fly without a logbook */ }
  return fresh;
}

export function saveCareer(career) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(career)); } catch (e) {}
}

export function resetCareer() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  return loadCareer();
}

/** Buy one level of a refit if the credits cover it. Returns true on success. */
export function buyUpgrade(career, key) {
  const level = career.upgrades[key];
  const cost = UPGRADES[key].cost[level];
  if (cost === undefined || career.credits < cost) return false;
  career.credits -= cost;
  career.upgrades[key] += 1;
  saveCareer(career);
  return true;
}

/** Record a finished sortie: stars, unlocks and the credit payout. */
export function recordSortie(career, missionIndex, stars, credits) {
  career.sorties += 1;
  if (stars > 0) {
    career.stars[missionIndex] = Math.max(career.stars[missionIndex] || 0, stars);
    career.unlocked = Math.max(career.unlocked, missionIndex + 2);
    career.credits += credits;
  }
  saveCareer(career);
}

export function totalStars(career) {
  return Object.values(career.stars).reduce((a, b) => a + b, 0);
}
