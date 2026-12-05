// Aureline Drift — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One sol of mission time, in seconds of play. */
export const SOL_SECONDS = 40;

export const SHIP = {
  radius: 13,
  accel: 300,
  maxSpeed: 250,
  drag: 0.55,
  turnRate: 9,
  fuelDrain: 3.5,
  fuelMax: 120,
  hullMax: 100,
};

/** Scan and harvest reach beyond a site's drawn radius. */
export const SCAN = {
  reach: 78,
  seconds: 3,
  dataPerSite: 25,
  creditsPerSite: 15,
  derelictData: 60,
  derelictCredits: 60,
};

export const HARVEST = {
  perSecond: 5,
  /** Units a site holds before it runs dry. */
  cap: 40,
};

export const ASTEROID = {
  count: 10,
  minRadius: 9,
  maxRadius: 20,
  maxSpeed: 22,
  hullDamage: 12,
};

/** The star's solar flare cycle: calm, then a warning, then the flare itself. */
export const FLARE = {
  calmSeconds: 42,
  warnSeconds: 5,
  activeSeconds: 7,
  radius: 175,
  hullPerSecond: 9,
};

/** How fast the ship refuels and repairs while docked at Haven Ring. */
export const DOCK = { radius: 64, fuelPerSecond: 30, hullPerSecond: 12 };

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0e1e',
  hud: 'rgba(8, 12, 26, 0.82)',
  hudBorder: 'rgba(120, 160, 255, 0.35)',
  text: '#e8eefc',
  muted: '#93a1c4',
  accent: '#ffd166',
  fuel: '#7ee081',
  hull: '#ff8a7a',
  he3: '#7fd4ff',
  alloy: '#ffb454',
  data: '#c792ff',
  credits: '#ffd166',
  star: '#ffb347',
  logBg: 'rgba(8, 12, 26, 0.78)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survey score is kept between visits (this browser only). */
export const BEST_KEY = 'aureline-drift.best';

/**
 * The Aureline system. Haven Ring is the home station (refuel + repair, not a survey site).
 * The other six are the survey targets: scan each one, harvest what it holds, then come home.
 */
export const SITES = [
  {
    id: 'haven', name: 'Haven Ring', kind: 'station', x: 168, y: 148, r: 20,
    color: '#9fb4d8', color2: '#5a6f96', resource: null, resourceLabel: 'Home station',
    desc: 'Refuel and repair here. Your survey begins and ends at this ring.',
    flavor: 'Docked at Haven Ring. Tanks full, hull patched, coffee terrible.',
  },
  {
    id: 'thalos', name: 'Thalos', kind: 'planet', x: 560, y: 148, r: 27,
    color: '#c96f3f', color2: '#7a3b1e', resource: 'alloy', resourceLabel: 'Alloy ore',
    desc: 'A rust-red desert world. Exposed alloy veins glitter in the canyons.',
    flavor: 'Thalos charted: rust deserts, canyon alloy veins, dust storms on the horizon.',
  },
  {
    id: 'mirelle', name: 'Mirelle', kind: 'planet', x: 762, y: 226, r: 31,
    color: '#3f8fd2', color2: '#123f6b', resource: 'he3', resourceLabel: 'Helium-3',
    desc: 'A deep blue ocean world. Helium-3 rides high in its upper atmosphere.',
    flavor: 'Mirelle charted: endless ocean, helium-3 in the high clouds, something singing below.',
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'planet', x: 902, y: 428, r: 25,
    color: '#e5533d', color2: '#5c150c', resource: 'alloy', resourceLabel: 'Alloy ore',
    desc: 'A volcanic world, half molten. Alloy flows in rivers of cooling lava.',
    flavor: 'Cinder charted: lava rivers, ash skies, alloy cooling in black glass flows.',
  },
  {
    id: 'glasmere', name: 'Glasmere', kind: 'planet', x: 706, y: 566, r: 29,
    color: '#a8d8e8', color2: '#4a7d94', resource: 'he3', resourceLabel: 'Helium-3',
    desc: 'An ice world under a pale sun. Frozen helium-3 trapped in the glaciers.',
    flavor: 'Glasmere charted: blue glaciers, frozen helium-3, auroras over the night side.',
  },
  {
    id: 'sylvara', name: 'Sylvara', kind: 'planet', x: 478, y: 584, r: 33,
    color: '#58b368', color2: '#1e5c2e', resource: 'data', resourceLabel: 'Biosignatures',
    desc: 'A green garden world. Its forests broadcast biosignatures worth a fortune in data.',
    flavor: 'Sylvara charted: green continents, forest biosignatures, rain on the canopy.',
  },
  {
    id: 'hollow', name: 'The Hollow Signal', kind: 'derelict', x: 888, y: 132, r: 17,
    color: '#c9a86a', color2: '#6b5322', resource: 'data', resourceLabel: 'Salvage data',
    desc: 'A silent ark, drifting, broadcasting a looped signal nobody sent. Salvage its archive.',
    flavor: 'The Hollow Signal boarded: a dead ark, a looping message, an archive of star charts.',
  },
];

/** The star everything orbits. */
export const STAR = { x: 306, y: 366, r: 46 };

/** Mission briefing lines shown on the title screen. */
export const BRIEFING = [
  'Chart all six survey sites in the Aureline system,',
  'then bring the survey home to Haven Ring.',
  'Fly with WASD or arrow keys. Click a world to set a course.',
  'Fly close to scan it — then harvest what it holds.',
  'Mind your fuel and hull. Solar flares burn near the star.',
];
