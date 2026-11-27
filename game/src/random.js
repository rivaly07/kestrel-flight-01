// Determinism lives here. One seeded generator (mulberry32) drives every procedural thing in the
// scenery, so the same seed paints the same ridgeline, the same surf phases, the same cloud band:
// a screenshot taken at seed 1 is the same frame every time it is taken.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smoothstep, used wherever a value noise sample is blended between two control points. */
export function smooth(t) {
  return t * t * (3 - 2 * t);
}

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * A periodic value-noise profile of `size` samples: `octaves` control grids of falling amplitude
 * summed together, the whole thing seeded. Sampling wraps, so a scrolling band never shows a seam.
 * Returns a Float32Array whose values sit roughly in [0, 1].
 */
export function makeProfile(random, size, octaves, persistence = 0.5) {
  const out = new Float32Array(size);
  let amplitude = 1;
  let total = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    const cells = 6 * Math.pow(2, octave);
    const grid = new Float32Array(cells);
    for (let index = 0; index < cells; index += 1) grid[index] = random();
    for (let index = 0; index < size; index += 1) {
      const at = (index / size) * cells;
      const cell = Math.floor(at);
      const a = grid[cell % cells];
      const b = grid[(cell + 1) % cells];
      out[index] += lerp(a, b, smooth(at - cell)) * amplitude;
    }
    total += amplitude;
    amplitude *= persistence;
  }
  for (let index = 0; index < size; index += 1) out[index] /= total;
  return out;
}

/** Reads a wrapped profile at a fractional index, so bands scroll smoothly. */
export function sampleProfile(profile, at) {
  const size = profile.length;
  const wrapped = ((at % size) + size) % size;
  const index = Math.floor(wrapped);
  const next = (index + 1) % size;
  return lerp(profile[index], profile[next], wrapped - index);
}
