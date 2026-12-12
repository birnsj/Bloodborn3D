import { describe, expect, it } from 'vitest';
import {
  createParticleSystemDefinition,
  isParticleSystemDraftDirty,
  normalizeParticleSystemDefinition,
  particleSystemDefinitionForDuplicate,
  particleSystemDraftFingerprint,
  particleSystemRegistryMeta,
} from '../particles/ParticleSystemDefinition.js';
import { createParticleSim } from '../particles/particleSim.js';

describe('ParticleSystemDefinition', () => {
  it('normalizes defaults and clamps ranges', () => {
    const def = normalizeParticleSystemDefinition({
      id: 'fx_test',
      name: 'Sparks',
      maxParticles: 99999,
      blending: 'nope',
      textureAssetId: '',
      startColor: '#fa0',
    });
    expect(def.type).toBe('particleSystem');
    expect(def.schemaVersion).toBe(1);
    expect(def.maxParticles).toBe(4096);
    expect(def.blending).toBe('additive');
    expect(def.textureAssetId).toBe(null);
    expect(def.startColor).toBe('#ffaa00');
    expect(def.sizeAttenuation).toBe(true);
    expect(def.depthWrite).toBe(false);
  });

  it('round-trips create → normalize → fingerprint', () => {
    const a = createParticleSystemDefinition({ name: 'Fire', emissionRate: 80, gravity: -2 });
    const b = normalizeParticleSystemDefinition(JSON.parse(JSON.stringify(a)));
    expect(particleSystemDraftFingerprint(a)).toBe(particleSystemDraftFingerprint(b));
    expect(isParticleSystemDraftDirty(a, b)).toBe(false);
    expect(isParticleSystemDraftDirty(a, { ...b, speed: b.speed + 1 })).toBe(true);
  });

  it('duplicate payload drops id and timestamps', () => {
    const src = createParticleSystemDefinition({ id: 'fx_a', name: 'Embers' });
    const dup = particleSystemDefinitionForDuplicate(src);
    expect(dup.id).toBeUndefined();
    expect(dup.name).toBe('Embers Copy');
    expect(dup.createdAt).toBeUndefined();
  });

  it('registry meta carries preview fields', () => {
    const meta = particleSystemRegistryMeta(
      createParticleSystemDefinition({ startColor: '#aabbcc', textureAssetId: 'tex_1' }),
    );
    expect(meta.previewColor).toBe('#aabbcc');
    expect(meta.textureAssetId).toBe('tex_1');
    expect(meta.blending).toBe('additive');
  });
});

describe('particlePreviewSim', () => {
  it('emits particles and updates buffers without Three.js', () => {
    const def = createParticleSystemDefinition({
      maxParticles: 32,
      emissionRate: 100,
      burstCount: 4,
      lifetime: 0.5,
      duration: 0,
    });
    const sim = createParticleSim(def);
    expect(sim.maxParticles).toBe(32);
    sim.update(0.05);
    expect(sim.getActiveCount()).toBeGreaterThan(0);
    expect(sim.positions.length).toBe(32 * 3);
    expect(sim.colors.length).toBe(32 * 4);
    expect(sim.sizes.length).toBe(32);
  });
});
