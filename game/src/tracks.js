// Track geometry for Ember Circuit: a closed loop built from control points,
// smoothed with a Catmull-Rom spline and resampled to even arc-length steps.
// Cars, AI and the minimap all read the same samples, so laps, positions and
// the racing line can never disagree.

import { clamp, distanceSquared } from './util.js';

const SAMPLE_STEP = 8; // world px between resampled points

// Catmull-Rom interpolation of one segment, t in [0, 1].
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.controlPoints;
  const n = pts.length;
  // Dense spline samples first.
  const dense = [];
  const SEGMENTS = 24;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SEGMENTS; k++) {
      dense.push(catmullRom(p0, p1, p2, p3, k / SEGMENTS));
    }
  }
  // Resample to even arc-length steps.
  const samples = [];
  let acc = 0;
  let prev = dense[0];
  let nextTarget = 0;
  const totalDense = (() => {
    let sum = 0;
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1];
      const b = dense[i % dense.length];
      sum += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return sum;
  })();
  samples.push({ x: dense[0][0], y: dense[0][1], s: 0, angle: 0 });
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let walked = acc;
    while (walked + segLen >= nextTarget + SAMPLE_STEP && nextTarget + SAMPLE_STEP <= totalDense) {
      nextTarget += SAMPLE_STEP;
      const t = segLen === 0 ? 0 : (nextTarget - walked) / segLen;
      samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, s: nextTarget, angle: 0 });
    }
    acc += segLen;
    prev = b;
  }
  const length = samples[samples.length - 1].s + SAMPLE_STEP;
  // Tangent angles and curvature (turn per metre ahead) for AI speed choices.
  const count = samples.length;
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    samples[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < count; i++) {
    const ahead = samples[(i + 6) % count];
    const behind = samples[(i - 6 + count) % count];
    let turn = ahead.angle - behind.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    samples[i].curve = Math.abs(turn) / (12 * SAMPLE_STEP); // |turn| per px
  }
  // World bounds with a margin for the camera and decorations.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  const margin = 320;
  return {
    def,
    samples,
    length,
    width: def.width,
    halfWidth: def.width / 2,
    bounds: { x: minX - margin, y: minY - margin, w: maxX - minX + margin * 2, h: maxY - minY + margin * 2 },
  };
}

// Nearest sample to a point. Coarse pass over every 4th sample, then refine
// around the winner. Returns { index, dist, dx, dy } with dx/dy the offset
// from the sample to the point.
export function nearestSample(track, x, y) {
  const samples = track.samples;
  const count = samples.length;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < count; i += 4) {
    const d = distanceSquared(x, y, samples[i].x, samples[i].y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  for (let k = -4; k <= 4; k++) {
    const i = (best + k + count) % count;
    const d = distanceSquared(x, y, samples[i].x, samples[i].y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const s = samples[best] ?? samples[0];
  const idx = best >= 0 ? best : 0;
  return { index: idx, dist: best >= 0 ? Math.sqrt(bestD) : Infinity, dx: x - s.x, dy: y - s.y };
}

// Sample `distance` px ahead of sample `index` along the loop.
export function sampleAhead(track, index, distance) {
  const steps = Math.round(distance / SAMPLE_STEP);
  const count = track.samples.length;
  return track.samples[((index + steps) % count + count) % count];
}

// Worst curvature in the next `distance` px: 0 on a straight, higher in a hairpin.
export function maxCurveAhead(track, index, distance) {
  const steps = Math.round(distance / SAMPLE_STEP);
  const count = track.samples.length;
  let worst = 0;
  for (let k = 0; k <= steps; k++) {
    const c = track.samples[(index + k) % count].curve || 0;
    if (c > worst) worst = c;
  }
  return worst;
}

// Lateral offset of a point from the centreline, signed: positive is left of
// the direction of travel.
export function lateralOffset(track, sample, x, y) {
  const nx = -Math.sin(sample.angle);
  const ny = Math.cos(sample.angle);
  return (x - sample.x) * nx + (y - sample.y) * ny;
}

export function clampIndex(track, index) {
  const count = track.samples.length;
  return ((index % count) + count) % count;
}

// Expose the resample step for modules that convert distance to sample counts.
export { SAMPLE_STEP };
