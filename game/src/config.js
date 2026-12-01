// Emberwood — Survive the Wilds. Every tuning number and colour in one place.
// The view is a fixed 1280x720 logical area; the renderer scales it to the window, and the
// camera follows the player across a world bigger than the screen, so no rule below depends
// on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1760 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: daylight, then night. Survive 3 days to win. */
export const DAY_LENGTH = 120;
export const DAYLIGHT = 75; // seconds of day per cycle; the rest is night
export const WIN_DAYS = 3;

export const PLAYER = {
  radius: 16,
  speed: 235,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrain: 0.62, // hunger per second
  starveDrain: 2.5, // health per second while hunger is 0
  fireHeal: 2.0, // health per second near a lit campfire
  attackDamage: 26,
  attackRange: 78,
  attackArc: 1.9, // radians, centred on the aim direction
  attackCooldown: 0.45,
  hurtCooldown: 0.6, // brief invulnerability after a bite
};

export const GATHER = {
  channel: 0.55, // seconds of holding E per hit
  treeHits: 3, // wood per hit: 1
  rockHits: 2, // stone per hit: 1
  bushBerries: 3,
  bushRegrow: 40, // seconds for a picked bush to fruit again
};

export const FOOD = {
  berryHunger: 22,
  rawMeatHunger: 12,
  rawMeatHurt: 3,
  cookedMeatHunger: 46,
  cookedMeatHeal: 6,
};

export const BUILD = {
  campfire: { wood: 5, stone: 3, name: 'Campfire', key: '1' },
  shelter: { wood: 10, name: 'Shelter', key: '2' },
  trap: { wood: 4, stone: 2, name: 'Spike Trap', key: '3' },
};

export const FIRE = {
  fuelStart: 60, // seconds of burn when built
  fuelPerWood: 30,
  lightRadius: 280,
  healRadius: 130,
  wolfKeepOut: 250, // wolves will not step inside this radius of a lit fire
};

export const WOLF = {
  baseHp: 45,
  hpPerDay: 15,
  speed: 148,
  speedPerDay: 8,
  biteDamage: 9,
  biteCooldown: 1.1,
  attackRange: 36,
  radius: 15,
  meatDrop: 1,
};

export const SCORE = { day: 100, wolf: 15, built: 10, gathered: 1 };

export const PALETTE = {
  grassDay: '#6da34f',
  grassDay2: '#5d8f45',
  grassNight: '#2c4636',
  dirt: '#8a6b48',
  water: '#3f7fa8',
  waterNight: '#1d3a52',
  pine: '#2e6b34',
  pineDark: '#245628',
  oak: '#4c8a3f',
  trunk: '#6b4a2f',
  rock: '#8d9299',
  rockDark: '#6e737a',
  berry: '#c0392b',
  playerTunic: '#3f7d4e',
  playerSkin: '#e8b98a',
  playerHair: '#5a3a22',
  wolf: '#7a7f88',
  wolfDark: '#565b64',
  fire: '#ff9d2e',
  fireCore: '#ffd23e',
  panel: 'rgba(16, 22, 18, 0.78)',
  panelBorder: 'rgba(255, 255, 255, 0.16)',
  text: '#f4f1e6',
  muted: '#c9c4ae',
  health: '#e5484d',
  hunger: '#f5a623',
  gold: '#ffd23e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood.bestDays';
