import { describe, expect, it } from 'vitest';
import {
  generateRandomParticleEffect,
  randomizeParticleEffect,
} from '../particles/particleRandomGenerate.js';

const TEXTURES = [
  'tex_particle_flame_01',
  'tex_particle_fire_01',
  'tex_particle_smoke_01',
  'tex_particle_spark_01',
  'tex_particle_magic_01',
  'tex_particle_circle_01',
  'tex_particle_star_01',
  'tex_particle_light_01',
];

describe('particleRandomGenerate', () => {
  it('builds a seeded multi-emitter V2 effect from texture ids', () => {
    const a = generateRandomParticleEffect({ textureIds: TEXTURES, seed: 42 });
    const b = generateRandomParticleEffect({ textureIds: TEXTURES, seed: 42 });
    expect(a.schemaVersion).toBe(2);
    expect(a.emitters.length).toBeGreaterThanOrEqual(2);
    expect(a.seed).toBe(42);
    expect(a.name).toBe(b.name);
    expect(a.emitters.map((e) => e.textureAssetId)).toEqual(
      b.emitters.map((e) => e.textureAssetId),
    );
    for (const em of a.emitters) {
      expect(TEXTURES).toContain(em.textureAssetId);
      expect(em.maxParticles).toBeGreaterThan(0);
    }
  });

  it('biases family from an optional prompt hint', () => {
    const fire = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'big roaring fire',
      seed: 7,
    });
    expect(fire.category).toBe('Fire');
    const smoke = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'poison gas cloud',
      seed: 7,
    });
    expect(smoke.category).toBe('Smoke and Gas');
  });

  it('re-roll keeps id when randomizing an existing draft', () => {
    const base = generateRandomParticleEffect({ textureIds: TEXTURES, seed: 3 });
    const next = randomizeParticleEffect(base, { textureIds: TEXTURES, seed: 99 });
    expect(next.id).toBe(base.id);
    expect(next.emitters.length).toBeGreaterThan(0);
  });

  it('works with an empty texture list via fallbacks', () => {
    const def = generateRandomParticleEffect({ textureIds: [], seed: 1 });
    expect(def.emitters.length).toBeGreaterThan(0);
    expect(def.emitters[0].textureAssetId.startsWith('tex_particle_')).toBe(true);
  });
});
