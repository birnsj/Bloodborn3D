import { describe, expect, it } from 'vitest';
import { scoreLoopSeam } from '../animation/loopSeamScore.js';
import {
  findSteadyLocomotionWindow,
  recommendLoopPoints,
  refineLoopPointsNearMarks,
  sampleRootHorizontalSpeed,
} from '../animation/recommendLoopPoints.js';

/** Run that coasts mid-clip then slows at the end; pose matches at 0.4↔1.2. */
function runWithSlowdown() {
  const times = [];
  const values = [];
  for (let i = 0; i <= 40; i += 1) {
    const t = i * 0.05; // 0..2s
    times.push(t);
    // Accelerate 0–0.3, steady 0.3–1.2, decelerate 1.2–2.0
    let speed;
    if (t < 0.3) speed = (t / 0.3) * 80;
    else if (t < 1.2) speed = 80;
    else speed = 80 * (1 - (t - 1.2) / 0.8);
    const x = t * speed * 0.05; // accumulate roughly
    // Pose: Y bob matches at 0.4 and 1.2 (period 0.8)
    const phase = t < 0.4 ? 0 : ((t - 0.4) % 0.8);
    const y = 10 + Math.sin((phase / 0.8) * Math.PI * 2) * 2;
    // Force exact match at 0.4 and 1.2
    const yForced = (Math.abs(t - 0.4) < 1e-6 || Math.abs(t - 1.2) < 1e-6)
      ? 10
      : y;
    values.push(x, yForced, 0);
  }
  // Rebuild X as integrated steady then slow for clearer speed profile
  let x = 0;
  for (let i = 0; i < times.length; i += 1) {
    const t = times[i];
    let speed;
    if (t < 0.3) speed = (t / 0.3) * 100;
    else if (t < 1.2) speed = 100;
    else speed = 100 * Math.max(0, 1 - (t - 1.2) / 0.8);
    if (i > 0) x += speed * (times[i] - times[i - 1]);
    values[i * 3] = x;
    // Matching seam: same Y at 0.4 and 1.2
    if (Math.abs(t - 0.4) < 1e-9 || Math.abs(t - 1.2) < 1e-9) {
      values[i * 3 + 1] = 12;
      values[i * 3 + 2] = 0;
    } else if (t > 0.4 && t < 1.2) {
      values[i * 3 + 1] = 12 + Math.sin(((t - 0.4) / 0.8) * Math.PI * 2) * 3;
      values[i * 3 + 2] = Math.sin(((t - 0.4) / 0.8) * Math.PI) * 2;
    } else {
      values[i * 3 + 1] = 8;
      values[i * 3 + 2] = t * 5;
    }
  }

  return [
    {
      path: 'Hips.position',
      valueType: 'vector3',
      times,
      values,
    },
  ];
}

describe('recommendLoopPoints', () => {
  it('samples root horizontal speed', () => {
    const tracks = runWithSlowdown();
    const profile = sampleRootHorizontalSpeed(tracks, 2);
    expect(profile).not.toBeNull();
    expect(profile.speeds.length).toBeGreaterThan(5);
    const mid = profile.speeds.filter((_, i) => profile.times[i] > 0.4 && profile.times[i] < 1.0);
    const tail = profile.speeds.filter((_, i) => profile.times[i] > 1.4);
    const midAvg = mid.reduce((a, b) => a + b, 0) / mid.length;
    const tailAvg = tail.reduce((a, b) => a + b, 0) / Math.max(1, tail.length);
    expect(midAvg).toBeGreaterThan(tailAvg);
  });

  it('finds a steady window that ends before slowdown', () => {
    const tracks = runWithSlowdown();
    const profile = sampleRootHorizontalSpeed(tracks, 2);
    const win = findSteadyLocomotionWindow(profile, 2);
    expect(win).not.toBeNull();
    expect(win.end).toBeLessThan(1.85);
    expect(win.start).toBeGreaterThan(0.15);
  });

  it('recommends In/Out inside the steady region with a usable seam', () => {
    const tracks = runWithSlowdown();
    const rec = recommendLoopPoints(tracks, 2, { step: 1 / 15 });
    expect(rec).not.toBeNull();
    expect(rec.out).toBeGreaterThan(rec.in + 0.3);
    expect(rec.out).toBeLessThan(1.9);
    expect(rec.grade).toMatch(/good|fair|poor/);
    expect(rec.reason).toMatch(/gait|pose/i);
  });

  it('returns null for empty tracks', () => {
    expect(recommendLoopPoints([], 1)).toBeNull();
    expect(recommendLoopPoints(null, 1)).toBeNull();
  });

  it('refines near user marks by frame matching', () => {
    // Unique matching pair at 0.5 ↔ 1.3; neighbors differ.
    const tracks = [
      {
        path: 'Hips.position',
        valueType: 'vector3',
        times: [0, 0.4, 0.5, 0.6, 1.2, 1.3, 1.4, 2],
        values: [
          0, 0, 0,
          1, 5, 1,
          2, 10, 0, // In target
          3, 6, 2,
          8, 7, 3,
          9, 10, 0, // Out target (matches In)
          10, 4, 4,
          12, 1, 5,
        ],
      },
    ];
    const seedIn = 0.55;
    const seedOut = 1.25;
    const seedScore = scoreLoopSeam(tracks, 2, { start: seedIn, end: seedOut }).score;
    const rec = refineLoopPointsNearMarks(tracks, 2, { in: seedIn, out: seedOut }, {
      step: 1 / 30,
      radius: 0.12,
      minLoopSec: 0.4,
    });
    expect(rec).not.toBeNull();
    expect(rec.mode).toBe('marks');
    expect(rec.reason).toMatch(/Frame match/i);
    // Stays in the local search neighborhood (radius + one frame).
    expect(Math.abs(rec.in - seedIn)).toBeLessThanOrEqual(0.16);
    expect(Math.abs(rec.out - seedOut)).toBeLessThanOrEqual(0.16);
    expect(rec.out).toBeGreaterThan(rec.in + 0.35);
    expect(rec.score).toBeLessThanOrEqual(seedScore + 1e-6);
  });

  it('recommendLoopPoints uses seed marks when provided', () => {
    const tracks = runWithSlowdown();
    const auto = recommendLoopPoints(tracks, 2, { step: 1 / 15 });
    const seeded = recommendLoopPoints(tracks, 2, {
      seedIn: 0.42,
      seedOut: 1.18,
      step: 1 / 30,
      radius: 0.15,
    });
    expect(seeded).not.toBeNull();
    expect(seeded.mode).toBe('marks');
    expect(auto?.mode).toBe('auto');
    // null seeds must not become time 0
    const noSeed = recommendLoopPoints(tracks, 2, {
      seedIn: null,
      seedOut: null,
      step: 1 / 15,
    });
    expect(noSeed?.mode).toBe('auto');
  });
});
