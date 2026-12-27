import { describe, expect, it } from 'vitest';
import {
  createParticleSystemDefinition,
  isParticleSystemDraftDirty,
  normalizeParticleSystemDefinition,
  particleSystemDefinitionForDuplicate,
  particleSystemDraftFingerprint,
  particleSystemRegistryMeta,
  particleSystemTextureIds,
} from '../particles/ParticleSystemDefinition.js';
import {
  evalNumberCurve,
  flipbookUvRect,
  normalizeParticleEmitterDefinition,
} from '../particles/particleEmitterDefinition.js';
import { createParticleSim } from '../particles/particleSim.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';

describe('ParticleSystemDefinition V2', () => {
  it('migrates flat V1 JSON into a single emitter', () => {
    const def = normalizeParticleSystemDefinition({
      schemaVersion: 1,
      id: 'fx_test',
      name: 'Sparks',
      maxParticles: 99999,
      blending: 'nope',
      textureAssetId: '',
      startColor: '#fa0',
      emissionRate: 55,
      burstCount: 3,
    });
    expect(def.type).toBe('particleSystem');
    expect(def.schemaVersion).toBe(2);
    expect(def.emitters).toHaveLength(1);
    expect(def.emitters[0].maxParticles).toBe(4096);
    expect(def.emitters[0].blending).toBe('additive');
    expect(def.emitters[0].textureAssetId).toBe(null);
    expect(def.emitters[0].emissionRate).toBe(55);
    expect(def.emitters[0].burstCount).toBe(3);
    expect(def.emitters[0].colorOverLife[0].value).toBe('#ffaa00');
  });

  it('round-trips create → normalize → fingerprint', () => {
    const a = createParticleSystemDefinition({ name: 'Fire', emissionRate: 80, gravity: -2 });
    const b = normalizeParticleSystemDefinition(JSON.parse(JSON.stringify(a)));
    expect(particleSystemDraftFingerprint(a)).toBe(particleSystemDraftFingerprint(b));
    expect(isParticleSystemDraftDirty(a, b)).toBe(false);
    expect(isParticleSystemDraftDirty(a, {
      ...b,
      emitters: b.emitters.map((e, i) => (i === 0 ? { ...e, speedMax: e.speedMax + 1 } : e)),
    })).toBe(true);
  });

  it('duplicate payload drops id and timestamps and remaps emitter ids', () => {
    const src = createParticleSystemDefinition({ id: 'fx_a', name: 'Embers' });
    const dup = particleSystemDefinitionForDuplicate(src);
    expect(dup.id).toBeUndefined();
    expect(dup.name).toBe('Embers Copy');
    expect(dup.createdAt).toBeUndefined();
    expect(dup.emitters[0].id).not.toBe(src.emitters[0].id);
  });

  it('registry meta carries preview fields and multi texture ids', () => {
    const meta = particleSystemRegistryMeta(
      createParticleSystemDefinition({
        emitters: [
          normalizeParticleEmitterDefinition({
            id: 'em_a',
            textureAssetId: 'tex_1',
            colorOverLife: [{ t: 0, value: '#aabbcc' }, { t: 1, value: '#aabbcc' }],
          }),
          normalizeParticleEmitterDefinition({ id: 'em_b', textureAssetId: 'tex_2' }),
        ],
      }),
    );
    expect(meta.previewColor).toBe('#aabbcc');
    expect(meta.textureAssetId).toBe('tex_1');
    expect(meta.textureAssetIds).toEqual(['tex_1', 'tex_2']);
    expect(meta.emitterCount).toBe(2);
    expect(meta.flipbook).toBeUndefined();
    const sheetMeta = particleSystemRegistryMeta(
      createParticleSystemDefinition({
        emitters: [
          normalizeParticleEmitterDefinition({
            id: 'em_sheet',
            textureAssetId: 'tex_particle_unity_explosion_00',
            flipbook: { columns: 5, rows: 5, frameCount: 25, fps: 12 },
          }),
        ],
      }),
    );
    expect(sheetMeta.flipbook).toBe(true);
  });

  it('lists every emitter texture for dependencies', () => {
    const def = createParticleSystemDefinition({
      emitters: [
        normalizeParticleEmitterDefinition({ id: 'a', textureAssetId: 'tex_particle_smoke_01' }),
        normalizeParticleEmitterDefinition({ id: 'b', textureAssetId: 'tex_particle_fire_01' }),
      ],
    });
    expect(particleSystemTextureIds(def).sort()).toEqual([
      'tex_particle_fire_01',
      'tex_particle_smoke_01',
    ]);
    const refs = extractAssetReferences(def, { ownerId: def.id, ownerKind: 'particle' });
    const tex = [...new Set(
      refs.filter((r) => r.key === 'textureAssetId').map((r) => r.targetId),
    )].sort();
    expect(tex).toEqual(['tex_particle_fire_01', 'tex_particle_smoke_01']);
  });
});

describe('particleEmitter curves and flipbook', () => {
  it('evaluates piecewise size curves', () => {
    expect(evalNumberCurve([{ t: 0, value: 0 }, { t: 1, value: 2 }], 0.5)).toBeCloseTo(1, 5);
  });

  it('computes flipbook UV rects without WebGL', () => {
    const a = flipbookUvRect({ columns: 2, rows: 2, fps: 0, startFrame: 0, frameCount: 4 }, 0);
    expect(a.u0).toBe(0);
    expect(a.u1).toBe(0.5);
    const b = flipbookUvRect({ columns: 2, rows: 2, fps: 10, startFrame: 0, frameCount: 4, loop: true }, 0.15);
    expect(b.frame).toBe(1);
  });
});

describe('particle simulation', () => {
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
    expect(sim.angles.length).toBe(32);
    expect(sim.uvRects.length).toBe(32 * 4);
  });

  it('is deterministic for the same seed', () => {
    const make = () => createParticleSystemDefinition({
      seed: 42,
      maxParticles: 64,
      emissionRate: 80,
      burstCount: 8,
      lifetime: 1,
      duration: 0,
    });
    const a = createParticleSim(make());
    const b = createParticleSim(make());
    for (let i = 0; i < 10; i += 1) {
      a.update(1 / 30);
      b.update(1 / 30);
    }
    expect([...a.positions]).toEqual([...b.positions]);
    expect(a.getActiveCount()).toBe(b.getActiveCount());
  });

  it('runs multi-emitter effects', () => {
    const def = createParticleSystemDefinition({
      seed: 7,
      emitters: [
        normalizeParticleEmitterDefinition({
          id: 'em_a',
          maxParticles: 40,
          emissionRate: 50,
          burstCount: 5,
        }),
        normalizeParticleEmitterDefinition({
          id: 'em_b',
          maxParticles: 40,
          emissionRate: 20,
          burstCount: 3,
          shape: 'sphere',
          shapeRadius: 0.2,
        }),
      ],
    });
    const sim = createParticleSim(def);
    sim.update(0.1);
    expect(sim.getActiveCount()).toBeGreaterThan(5);
    expect(sim.maxParticles).toBe(80);
  });

  it('restarts one-shot effects as soon as particles die (editor preview loop)', () => {
    const def = createParticleSystemDefinition({
      seed: 3,
      emitters: [
        normalizeParticleEmitterDefinition({
          id: 'em_burst',
          maxParticles: 64,
          emissionRate: 0,
          burstCount: 20,
          duration: 0.05,
          lifetimeMin: 0.05,
          lifetimeMax: 0.08,
          speedMin: 0,
          speedMax: 0,
        }),
      ],
    });
    const sim = createParticleSim(def);
    sim.update(1 / 60);
    expect(sim.getActiveCount()).toBeGreaterThan(0);
    let sawQuiet = false;
    let sawRestart = false;
    for (let i = 0; i < 90; i += 1) {
      sim.update(1 / 60);
      const n = sim.getActiveCount();
      if (n === 0) sawQuiet = true;
      if (sawQuiet && n > 0) {
        sawRestart = true;
        break;
      }
    }
    expect(sawQuiet).toBe(true);
    expect(sawRestart).toBe(true);
  });

  it('leaves a one-shot quiet after the first burst when restart is off', () => {
    const def = createParticleSystemDefinition({
      seed: 3,
      emitters: [
        normalizeParticleEmitterDefinition({
          id: 'em_burst',
          maxParticles: 64,
          emissionRate: 0,
          burstCount: 20,
          duration: 0.05,
          lifetimeMin: 0.05,
          lifetimeMax: 0.08,
          speedMin: 0,
          speedMax: 0,
        }),
      ],
    });
    const sim = createParticleSim(def, { restartOneShots: false });
    sim.update(1 / 60);
    expect(sim.getActiveCount()).toBeGreaterThan(0);
    for (let i = 0; i < 90; i += 1) sim.update(1 / 60);
    expect(sim.getActiveCount()).toBe(0);
  });
});
