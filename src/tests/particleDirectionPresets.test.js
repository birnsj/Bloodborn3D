import { describe, expect, it } from 'vitest';
import {
  EMITTER_DIRECTION_PRESETS,
  directionPresetIdFromVector,
  directionVectorFromPresetId,
  isFloatInPlaceDirection,
} from '../particles/particleEmitterDefinition.js';
import { createParticleSim } from '../particles/particleSim.js';
import { createParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';

describe('emitter direction presets', () => {
  it('round-trips each dropdown preset', () => {
    for (const p of EMITTER_DIRECTION_PRESETS) {
      expect(directionPresetIdFromVector(p.direction)).toBe(p.id);
      expect(directionVectorFromPresetId(p.id)).toEqual({ ...p.direction });
    }
  });

  it('treats a zero vector as Float in place', () => {
    expect(isFloatInPlaceDirection({ x: 0, y: 0, z: 0 })).toBe(true);
    expect(directionPresetIdFromVector({ x: 0, y: 0, z: 0 })).toBe('float');
    expect(directionVectorFromPresetId('float')).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('snaps angled vectors to the dominant axis', () => {
    expect(directionPresetIdFromVector({ x: 0.2, y: 0.9, z: -0.1 })).toBe('up');
    expect(directionPresetIdFromVector({ x: 0, y: 0.2, z: -1 })).toBe('forward');
    expect(directionPresetIdFromVector({ x: 1, y: 0.2, z: 0 })).toBe('right');
  });

  it('simulates float-in-place without NaN velocities', () => {
    const def = createParticleSystemDefinition({
      id: 'fx_float_test',
      seed: 9,
      emitters: [{
        id: 'em_float',
        maxParticles: 20,
        emissionRate: 40,
        duration: 0,
        direction: { x: 0, y: 0, z: 0 },
        speedMin: 0.05,
        speedMax: 0.1,
        lifetimeMin: 1,
        lifetimeMax: 1,
      }],
    });
    const sim = createParticleSim(def);
    sim.update(0.1);
    expect(sim.getActiveCount()).toBeGreaterThan(0);
    for (let i = 0; i < sim.maxParticles; i += 1) {
      expect(Number.isFinite(sim.positions[i * 3])).toBe(true);
      expect(Number.isFinite(sim.positions[i * 3 + 1])).toBe(true);
      expect(Number.isFinite(sim.positions[i * 3 + 2])).toBe(true);
    }
  });
});
