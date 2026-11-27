// The scenery, built once from the seed and then read every frame. Nothing here knows about the
// canvas: it produces profiles and world positions (metres, lateral/along/height), and render.js
// is what turns them into pixels. Same seed in, same coastline out.
import { clamp, createRandom, makeProfile, sampleProfile } from './random.js';

/** Far to near: the ridge bands behind the coast, each scrolling at its own rate. */
const RIDGE_BANDS = [
  { samples: 360, cells: 15, amplitude: 74, base: 74, parallax: 210, color: 'ridgeFar', alpha: 0.55, octaves: 4 },
  { samples: 420, cells: 19, amplitude: 58, base: 48, parallax: 380, color: 'ridgeMid', alpha: 0.78, octaves: 4 },
  { samples: 512, cells: 24, amplitude: 40, base: 20, parallax: 640, color: 'ridgeNear', alpha: 0.95, octaves: 5 },
];

/** How far the shoreline sits to the right of the track, in metres, at `dist` metres ahead. */
function makeShore(random) {
  const a = random() * Math.PI * 2;
  const b = random() * Math.PI * 2;
  const c = random() * Math.PI * 2;
  return function shore(dist) {
    return 96 + Math.sin(dist * 0.0042 + a) * 44 + Math.sin(dist * 0.0113 + b) * 21 + Math.sin(dist * 0.0031 + c) * 26;
  };
}

/** The airstrip meanders a little around lateral 0, so the centreline is not a ruler-straight lie. */
function makeTrack(random) {
  const a = random() * Math.PI * 2;
  const b = random() * Math.PI * 2;
  return function centreline(dist) {
    return Math.sin(dist * 0.0016 + a) * 9 + Math.sin(dist * 0.0007 + b) * 14;
  };
}

export function createTerrain(seed) {
  const random = createRandom(seed);

  const ridges = RIDGE_BANDS.map((band) => ({
    profile: makeProfile(random, band.samples, band.octaves, 0.52),
    amplitude: band.amplitude,
    base: band.base,
    parallax: band.parallax,
    color: band.color,
    alpha: band.alpha,
  }));

  // Surf lines: each is a foam line at a fixed distance down the beach, scrolling at its own rate.
  const surf = [];
  for (let index = 0; index < 7; index += 1) {
    surf.push({
      offset: index / 7 + random() * 0.05,
      speed: 0.7 + random() * 0.9,
      width: 1.4 + random() * 2.6,
      alpha: 0.16 + random() * 0.28,
      wobble: random() * Math.PI * 2,
    });
  }

  // Cloud bands: thin, wide, drifting right to left above the sea.
  const clouds = [];
  for (let index = 0; index < 9; index += 1) {
    clouds.push({
      x: random() * 1600 - 160,
      y: 22 + random() * 118,
      width: 130 + random() * 260,
      height: 9 + random() * 20,
      speed: 2.2 + random() * 5.4,
      alpha: 0.16 + random() * 0.3,
      seed: random(),
    });
  }

  const islets = [];
  for (let index = 0; index < 5; index += 1) {
    islets.push({
      lat: 210 + random() * 210,
      dist: 120 + random() * 620,
      radius: 5 + random() * 13,
      height: 2 + random() * 7,
      shade: random(),
    });
  }

  const birds = [];
  for (let index = 0; index < 6; index += 1) {
    birds.push({
      lat: -60 + random() * 200,
      dist: 90 + random() * 300,
      height: 16 + random() * 46,
      phase: random() * Math.PI * 2,
      span: 4 + random() * 4,
    });
  }

  return {
    ridges,
    surf,
    clouds,
    islets,
    birds,
    shore: makeShore(random),
    centreline: makeTrack(random),
    lighthouse: { lat: 156, dist: 330, height: 26 },
    hangars: [
      { lat: -36, dist: 150, width: 34, depth: 26, height: 9 },
      { lat: -62, dist: 196, width: 22, depth: 20, height: 7 },
      { lat: -30, dist: 264, width: 28, depth: 22, height: 8 },
    ],
    tower: { lat: -74, dist: 132, height: 17 },
    /** The ridge crest at a world distance, used to place the canyon gates above it. */
    crestAt(dist) {
      return clamp(ridgeHeightAt(ridges[2].profile, dist), 0, 1) * ridges[2].amplitude + ridges[2].base;
    },
    sampleProfiles: sampleProfile,
  };
}

/** Ridge height in profile units at a world distance; the scroll is what makes it feel alive. */
function ridgeHeightAt(profile, dist) {
  return sampleProfile(profile, dist * 0.9);
}
