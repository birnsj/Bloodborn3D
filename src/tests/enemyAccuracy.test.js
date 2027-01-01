import { describe, expect, it } from 'vitest';
import {
  accuracySpreadRadians,
  deviateAimDirection,
  ENEMY_ACCURACY_MAX_SPREAD_RADIANS,
} from '../runtime/play/enemyAccuracy.js';
import { rayHitsVerticalCapsule } from '../runtime/play/enemyWeaponFire.js';

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function hitRate(distance, samples = 800) {
  const random = seeded(40 + Math.round(distance * 10));
  const origin = { x: 0, y: 1, z: 0 };
  const center = { x: 0, y: 1, z: distance };
  let hits = 0;
  for (let i = 0; i < samples; i += 1) {
    const dir = deviateAimDirection({ x: 0, y: 0, z: 1 }, 40, random);
    const hit = rayHitsVerticalCapsule(origin, dir, center, 0.5, 0.3, distance + 1);
    if (hit) hits += 1;
  }
  return hits / samples;
}

describe('Enemy accuracy cone', () => {
  it('keeps a perfect ray at Accuracy 100 and the full cone at 0', () => {
    expect(accuracySpreadRadians(100)).toBe(0);
    expect(accuracySpreadRadians(0)).toBe(ENEMY_ACCURACY_MAX_SPREAD_RADIANS);
    expect(accuracySpreadRadians(40)).toBeCloseTo(0.15, 6);
    expect(deviateAimDirection({ x: 0, y: 0, z: 1 }, 100)).toEqual({ x: 0, y: 0, z: 1 });
  });

  it('records Accuracy 40 hit frequency at 1.8 m, 5 m, and 10 m', () => {
    const at18 = hitRate(1.8);
    const at5 = hitRate(5);
    const at10 = hitRate(10);
    expect(at18).toBeGreaterThan(at5);
    expect(at5).toBeGreaterThan(at10);
    expect(at18).toBeCloseTo(1, 5);
    expect(at5).toBeCloseTo(0.49875, 5);
    expect(at10).toBeCloseTo(0.13625, 5);
  });
});
