import { describe, expect, it } from 'vitest';
import {
  applyRagdollBodyPresets,
  normalizeRagdollBodyPresets,
  ragdollBodyPresetPatch,
  ragdollBodyPresetSummary,
} from '../characters/ragdollBodyPresets.js';
import { DEFAULT_CHARACTER_RAGDOLL } from '../characters/characterSchema.js';

describe('ragdollBodyPresets', () => {
  it('normalizes known ids and falls back to averages', () => {
    expect(normalizeRagdollBodyPresets({
      height: 'adultTall',
      build: 'bulky',
      weight: 'massive',
    })).toEqual({ height: 'adultTall', build: 'bulky', weight: 'massive' });
    expect(normalizeRagdollBodyPresets({ height: 'x', build: 'y', weight: 'z' })).toEqual({
      height: 'adult',
      build: 'average',
      weight: 'average',
    });
  });

  it('maps dropdowns to stature and limp scales', () => {
    const adult = ragdollBodyPresetPatch({ height: 'adult', build: 'average', weight: 'average' });
    expect(adult.heightMeters).toBeCloseTo(1.75, 2);
    expect(adult.radiusScale).toBe(1);
    expect(adult.densityScale).toBeCloseTo(DEFAULT_CHARACTER_RAGDOLL.densityScale, 5);
    expect(adult.linearDamping).toBeCloseTo(DEFAULT_CHARACTER_RAGDOLL.linearDamping, 5);
    expect(adult.angularDamping).toBeCloseTo(DEFAULT_CHARACTER_RAGDOLL.angularDamping, 5);

    const childHeavy = ragdollBodyPresetPatch({
      height: 'child',
      build: 'slim',
      weight: 'heavy',
    });
    expect(childHeavy.heightMeters).toBeLessThan(1.5);
    expect(childHeavy.radiusScale).toBeLessThan(1);
    expect(childHeavy.densityScale).toBeGreaterThan(1.5);
  });

  it('apply keeps jointOverrides and writes bodyPresets + scales', () => {
    const current = {
      ...DEFAULT_CHARACTER_RAGDOLL,
      jointOverrides: { 'leftUpperLeg>leftLowerLeg': { limitMin: 0, limitMax: 1 } },
    };
    const { ragdollPartial, heightMeters } = applyRagdollBodyPresets(current, {
      build: 'stocky',
      weight: 'light',
    });
    expect(ragdollPartial.bodyPresets.build).toBe('stocky');
    expect(ragdollPartial.bodyPresets.weight).toBe('light');
    expect(ragdollPartial.radiusScale).toBeGreaterThan(1);
    expect(ragdollPartial.densityScale).toBeLessThan(1);
    expect(heightMeters).toBeCloseTo(1.75, 2);
    expect(current.jointOverrides['leftUpperLeg>leftLowerLeg'].limitMax).toBe(1);
  });

  it('summarizes presets for the editor line', () => {
    expect(ragdollBodyPresetSummary({
      height: 'teen',
      build: 'slim',
      weight: 'heavy',
    })).toBe('Teen · Slim · Heavy');
  });
});
