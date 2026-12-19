// Nine sorties over the Shattered Coast. Step types:
//   gate   thread an amber ring in the sky
//   drop   parachute a crate onto the marked target (Space)
//   scoop  skim the water to fill the tank (hold Space, low and slow)
//   douse  drop the tank on a fire front (Space)
//   beacon low pass past a lighthouse
//   land   put her down on the named strip, gear down and gentle
export const MISSIONS = [
  { title: '1 · First Light Mail', weather: 'dawn', wind: 3, time: 430,
    brief: 'Three gates up the coast, then home for breakfast.',
    steps: [
      { t: 'gate', x: -550, z: 2150, y: 280, r: 100, label: 'Gate over the harbour mouth' },
      { t: 'gate', x: -1750, z: 4550, y: 350, r: 95, label: 'Gate by Kittiwake Light' },
      { t: 'gate', x: -250, z: 6550, y: 320, r: 90, label: 'Gate over the herring fleet' },
      { t: 'land', place: 'Port Sable', label: 'Land back at Port Sable' } ] },
  { title: '2 · Medicine for Herring Cove', weather: 'day', wind: 5, time: 400,
    brief: 'A crate of quinine onto the raft. Aim with your shadow, release early.',
    steps: [
      { t: 'gate', x: 900, z: 5200, y: 400, r: 95, label: 'Climb gate over the sound' },
      { t: 'drop', x: 1800, z: 9800, label: 'Drop the crate on the raft at Herring Cove' },
      { t: 'land', place: 'Port Sable', label: 'Return and land at Port Sable' } ] },
  { title: '3 · Lighthouse Oil', weather: 'dusk', wind: 8, time: 430,
    brief: 'Kittiwake Light is dark. Low pass, steady hands, crosswind off the point.',
    steps: [
      { t: 'beacon', x: -2400, z: 5200, y: 160, label: 'Low pass at Kittiwake Light (below 240 m)' },
      { t: 'drop', x: -2250, z: 5450, label: 'Drop the oil drums by the jetty' },
      { t: 'land', place: 'Port Sable', label: 'Land at Port Sable before dark' } ] },
  { title: '4 · The Abbey Letters', weather: 'fog', wind: 4, time: 530,
    brief: 'Fog in the valley. Trust the compass, thread the gates, mind the ridge.',
    steps: [
      { t: 'gate', x: -800, z: 9000, y: 560, r: 100, label: 'Gate above the fog bank' },
      { t: 'gate', x: -1500, z: 13300, y: 500, r: 90, label: 'Gate at the valley mouth' },
      { t: 'drop', x: -1500, z: 15200, label: 'Drop the letters at St. Brine Abbey' },
      { t: 'land', place: 'Gull Rock Strip', label: 'Land on the short strip at Gull Rock' } ] },
  { title: '5 · Storm Ferry', weather: 'storm', wind: 14, time: 480,
    brief: 'A doctor must reach Gull Rock. The front is already ashore.',
    steps: [
      { t: 'gate', x: 1500, z: 15000, y: 640, r: 105, label: 'Gate over the white water' },
      { t: 'gate', x: -600, z: 21500, y: 740, r: 100, label: 'Gate through the rain curtain' },
      { t: 'land', place: 'Gull Rock Strip', label: 'Put the doctor down at Gull Rock' } ] },
  { title: '6 · Ember Pine Fire', weather: 'day', wind: 6, time: 440, start: 'Gull Rock Strip',
    brief: 'Scoop the lagoon, douse the fire line. Twice. She flies heavy when full.',
    steps: [
      { t: 'scoop', x: -4300, z: 24800, label: 'Skim the lagoon to fill the tank (low, slow, hold Space)' },
      { t: 'douse', x: -2800, z: 26800, label: 'Douse the fire at Ember Pine (Space)' },
      { t: 'scoop', x: -4300, z: 24800, label: 'Refill on the lagoon' },
      { t: 'douse', x: -2500, z: 27200, label: 'Douse the second fire front' },
      { t: 'land', place: 'Gull Rock Strip', label: 'Land at Gull Rock' } ] },
  { title: '7 · Night Run to Cape Vesper', weather: 'night', wind: 7, time: 480, start: 'Gull Rock Strip',
    brief: 'No moon, one lighthouse, and vaccine that cannot wait for morning.',
    steps: [
      { t: 'gate', x: 400, z: 26000, y: 680, r: 105, label: 'Gate over the dark sound' },
      { t: 'beacon', x: 900, z: 33000, y: 210, label: 'Low pass at Cape Vesper light' },
      { t: 'drop', x: 1050, z: 33300, label: 'Drop the vaccine by the keeper\u2019s cottage' },
      { t: 'land', place: 'Northwatch', label: 'Land at Northwatch' } ] },
  { title: '8 · The Long Haul', weather: 'dawn', wind: 9, time: 620, fuel: 0.88,
    brief: 'Port Sable to Northwatch on a short tank. Economy cruise, or walk home.',
    steps: [
      { t: 'gate', x: -1200, z: 11000, y: 850, r: 115, label: 'High gate over the spine' },
      { t: 'gate', x: 800, z: 24000, y: 950, r: 115, label: 'High gate over the lagoon' },
      { t: 'gate', x: -400, z: 35000, y: 850, r: 110, label: 'Gate on the final leg' },
      { t: 'land', place: 'Northwatch', label: 'Land at Northwatch' } ] },
  { title: '9 · Typhoon Post', weather: 'storm', wind: 18, time: 630,
    brief: 'Everything you have learned, in weather that hates you. The coast is counting on it.',
    steps: [
      { t: 'gate', x: -1800, z: 7000, y: 580, r: 95, label: 'Gate in the first squall' },
      { t: 'drop', x: 1800, z: 9800, label: 'Drop supplies at Herring Cove' },
      { t: 'scoop', x: -4300, z: 24800, label: 'Scoop the lagoon between gusts' },
      { t: 'douse', x: -2800, z: 26800, label: 'Douse Ember Pine' },
      { t: 'beacon', x: 900, z: 33000, y: 230, label: 'Low pass at Cape Vesper' },
      { t: 'land', place: 'Northwatch', label: 'Bring her home to Northwatch' } ] },
];

/** Tower chatter, keyed by what just happened. The coast has opinions. */
export const ATC = {
  start: [
    'Tower: Mistral Post, the coast is yours. Mind the crosswind off the point.',
    'Tower: Wind is gossiping from the west today. Fly the aeroplane, not the rumour.',
    'Tower: Kettle is on. Bring her back in one piece and it stays that way.',
  ],
  gate: ['Tower: Clean through. The gulls are taking notes.',
         'Tower: Threaded it. Somewhere a lighthouse keeper applauds.'],
  dropGood: ['Tower: Splashdown right on the raft. The doctor sends thanks.',
             'Tower: Crate away and true. Textbook, that.'],
  dropMiss: ['Tower: That one is for the fishes. Circle round and try again.',
             'Tower: Wide. The sea accepts your donation.'],
  scoop: ['Tower: Tank full. She will climb like a tired mule now — plan for it.'],
  douse: ['Tower: Steam everywhere. Ember Pine breathes again.'],
  beacon: ['Tower: The keeper waves. The light is yours for a moment.'],
  rough: ['Tower: That arrival rearranged the furniture. Check your hull.'],
  lowFuel: ['Tower: Your fuel gauge is telling a short story. Economy cruise.'],
  storm: ['Tower: Lightning near the ridge. Keep clear of the tall dark bits.'],
};
