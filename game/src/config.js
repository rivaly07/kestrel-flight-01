// Every number that shapes the picture, in one place. The view is a fixed 1280x480 logical
// area (the screenshot size), scaled to whatever window the page gets: no rule below depends on
// the screen. The lower strip is the glass cockpit; the sky above it is the world.
export const FIELD = { width: 1280, height: 480, horizon: 186, hudTop: 372 };

/** The camera: how much of the world one metre fills at one metre of distance. */
export const CAMERA = { focal: 900, height: 1.7, lookX: 46, lookY: 14 };

/** The simulation's fixed step in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Flight model: arcade, not a simulator, but the numbers mean what they say (metres, m/s, rad). */
export const FLIGHT = {
  speedIdle: 38,
  speedFull: 118,
  speedResponse: 0.55,
  rollRate: 2.4,
  rollMax: 0.85,
  turnGain: 0.85,
  pitchRate: 1.9,
  pitchMax: 0.36,
  sinkPerBank: 3.2,
  fuelBurn: 0.11,
  startAlt: 150,
  groundAlt: 6,
  gateRadius: 26,
};

/** Storm mission: wind pushes the aircraft sideways, harder close to the ground. */
export const WIND = { push: 5.5, gust: 1.6, period: 4.7 };

/** Runway (metres): centreline at lateral 0, a 500 m strip from 520 m to 1020 m ahead of the start. */
export const RUNWAY = { halfWidth: 11, start: 520, end: 1020, threshold: 560, dashes: 10 };

export const PALETTE = {
  skyTop: '#2f7fb8',
  skyMid: '#8ec9e3',
  skyLow: '#d9eef2',
  sun: '#fff3c4',
  seaFar: '#2e7f92',
  seaNear: '#0d4a5e',
  foam: '#e8f7f4',
  ridgeFar: '#7fa0b4',
  ridgeMid: '#5c7f92',
  ridgeNear: '#42647a',
  land: '#6f8f4c',
  landDry: '#8fa45c',
  sand: '#dcc98d',
  runway: '#3a3d42',
  runwayLine: '#ecebe4',
  grass: '#4d7440',
  glass: 'rgba(8, 26, 34, 0.82)',
  glassRim: 'rgba(163, 232, 224, 0.55)',
  hud: '#b6f5e4',
  hudDim: '#5f9c93',
  amber: '#f5b64a',
  red: '#f2645a',
  cyan: '#5fe6d6',
  text: '#eaf6f4',
  muted: '#9cb8b6',
};

export const FONT = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the mission grades are kept between visits (this browser only). */
export const STORE_KEY = 'kestrel.runway-nine.grades';
