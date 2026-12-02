// Static configuration for Ember Circuit: view size, cars, tracks, race rules.
// Everything here is original to this game: invented names, colours and layouts.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Race rules.
export const RACE_LAPS = 3;
export const GRID_CARS = 6;
export const COUNTDOWN_SECONDS = 3;

// Physics tuning (world units are pixels, speeds px/second).
export const PHYSICS = {
  maxReverseSpeed: 180,
  drag: 0.55, // 1/s, base rolling drag
  offRoadDrag: 1.9, // extra drag once the car leaves the asphalt
  offRoadTopSpeed: 300, // off-road speed cap
  wallBounce: 0.55, // speed kept after a wall scrape
  brakeForce: 900,
  handbrakeGrip: 0.35, // lateral grip left while drifting
  normalGrip: 6.0, // lateral velocity damping 1/s
  steerAtLowSpeed: 1.6,
  steerAtHighSpeed: 2.9,
};

// The three cars the player can pick. Same physics shape, different trade-offs:
// Foxfire is balanced, Tide Runner is fastest on the straights, Ash Falcon grips
// hardest through the corners. Silhouettes differ by length, width and spoiler.
export const PLAYER_CARS = [
  {
    id: 'foxfire',
    name: 'Foxfire GT',
    tag: 'Balanced all-rounder',
    color: '#e8442e',
    dark: '#8f1d10',
    accent: '#ffb03a',
    length: 48,
    width: 24,
    spoiler: 'wing',
    accel: 430,
    topSpeed: 600,
    grip: 1.0,
    steer: 2.7,
  },
  {
    id: 'tide',
    name: 'Tide Runner',
    tag: 'Top speed, loose tail',
    color: '#2e9fd8',
    dark: '#14567e',
    accent: '#bfe9ff',
    length: 54,
    width: 22,
    spoiler: 'ducktail',
    accel: 370,
    topSpeed: 665,
    grip: 0.92,
    steer: 2.35,
  },
  {
    id: 'falcon',
    name: 'Ash Falcon',
    tag: 'Corner grip, short gears',
    color: '#f2b01e',
    dark: '#8a5f06',
    accent: '#3a2c00',
    length: 44,
    width: 26,
    spoiler: 'fin',
    accel: 490,
    topSpeed: 560,
    grip: 1.12,
    steer: 3.05,
  },
];

// The three AI rivals. They reuse the same physics with per-driver skill.
export const AI_DRIVERS = [
  { name: 'Cinder', color: '#7a4fd0', dark: '#3f2470', accent: '#e3d2ff', length: 48, width: 24, spoiler: 'wing', accel: 420, topSpeed: 595, grip: 1.0, steer: 2.6, skill: 0.97 },
  { name: 'Moss', color: '#5a8c3c', dark: '#2c4a1c', accent: '#d8f0b0', length: 50, width: 23, spoiler: 'ducktail', accel: 400, topSpeed: 585, grip: 1.02, steer: 2.7, skill: 0.93 },
  { name: 'Pearl', color: '#e8e6df', dark: '#8d8a80', accent: '#c33', length: 46, width: 25, spoiler: 'fin', accel: 440, topSpeed: 575, grip: 1.05, steer: 2.8, skill: 0.9 },
];

// Track layouts. Control points are smoothed into a closed loop by tracks.js.
// Ember Loop: a compact club circuit with a chicane and a hairpin, cut through
// ember-red autumn grass. Harbor Sprint: long straights beside the water with
// an S-curve and a hairpin at the far end.
export const TRACKS = [
  {
    id: 'ember',
    name: 'Ember Loop',
    tag: 'Club circuit · chicane + hairpin',
    width: 100,
    ground: '#5d7a3a',
    groundDark: '#54703a',
    water: null,
    controlPoints: [
      [520, 420], [1080, 330], [1680, 360], [2120, 470], [2320, 780],
      [2160, 1120], [1780, 1300], [1420, 1180], [1180, 1380], [760, 1340],
      [430, 1080], [330, 720],
    ],
  },
  {
    id: 'harbor',
    name: 'Harbor Sprint',
    tag: 'Waterfront · long straights + S-curve',
    width: 100,
    ground: '#6b7f45',
    groundDark: '#61763f',
    water: { x: 2280, y: 300, w: 620, h: 1150, color: '#2f6f8f' },
    controlPoints: [
      [430, 560], [1050, 420], [1700, 430], [2150, 520], [2320, 820],
      [2180, 1120], [1760, 1060], [1560, 1300], [1020, 1330], [700, 1120],
      [520, 860],
    ],
  },
];

// Speedometer: displayed km/h = px/s * this factor.
export const SPEED_FACTOR = 0.36;
