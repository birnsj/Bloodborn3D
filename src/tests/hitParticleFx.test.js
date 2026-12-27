import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { classifyContentScope } from '../assets/projectEngineContent.js';
import { normalizeParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';

const FOLDER = 'Engine Content/Particles/HitEffects';
const EFFECTS = [
  ['fx_hit_spark_burst', 'Spark Burst', ['tex_particle_spark_01', 'tex_particle_spark_05']],
  ['fx_hit_dust_puff', 'Dust Puff', ['tex_particle_smoke_04', 'tex_particle_dirt_01']],
  ['fx_hit_debris_chips', 'Debris Chips', ['tex_particle_dirt_02']],
  ['fx_hit_blood_spray', 'Blood Spray', ['tex_particle_circle_05', 'tex_particle_circle_05']],
];

describe('engine hit particle FX', () => {
  const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));

  it('ships Spark Burst, Dust Puff, Debris Chips, and Blood Spray under Engine Content/Particles/HitEffects', () => {
    expect(registry.folders).toContain(FOLDER);
    for (const [id, name, textures] of EFFECTS) {
      const entry = registry.assets.find((asset) => asset.id === id);
      expect(entry, id).toMatchObject({
        kind: 'particle',
        name,
        folder: FOLDER,
        path: `${FOLDER}/${id}.json`,
      });
      expect(classifyContentScope(entry)).toBe('engine');
      const full = path.join(assetsFixtureDir, ...entry.path.split('/'));
      expect(existsSync(full), entry.path).toBe(true);
      const def = normalizeParticleSystemDefinition(JSON.parse(readFileSync(full, 'utf8')));
      expect(def.category).toBe('HitEffects');
      expect(def.emitters.length).toBeGreaterThan(0);
      expect(def.emitters.every((emitter) => emitter.burstCount > 0 && emitter.emissionRate === 0)).toBe(true);
      expect(def.emitters.every((emitter) => emitter.sizeMax >= 0.24)).toBe(true);
      expect(def.emitters.every((emitter) => emitter.lifetimeMax <= 0.28)).toBe(true);
      expect(def.emitters.map((emitter) => emitter.textureAssetId)).toEqual(textures);
      if (id === 'fx_hit_spark_burst') {
        expect(def.emitters.every((emitter) => emitter.blending === 'additive')).toBe(true);
        expect(def.emitters.every((emitter) => emitter.sizeMax >= 0.46)).toBe(true);
      }
      if (id === 'fx_hit_blood_spray') {
        expect(def.emitters.every((emitter) => emitter.blending === 'normal')).toBe(true);
        expect(def.emitters.every((emitter) => emitter.sizeMax >= 0.38)).toBe(true);
      }
      for (const textureId of textures) {
        const tex = registry.assets.find((asset) => asset.id === textureId);
        expect(tex?.folder?.startsWith('Engine Content/'), textureId).toBe(true);
      }
    }
  });

  it('ships Enemy Flesh with Blood Spray as its hit particle', () => {
    const entry = registry.assets.find((asset) => asset.id === 'mat_enemy_flesh');
    expect(entry).toMatchObject({
      kind: 'material',
      name: 'Enemy Flesh',
      folder: 'Engine Content/Materials/Characters',
      path: 'Engine Content/Materials/Characters/mat_enemy_flesh.json',
    });
    expect(classifyContentScope(entry)).toBe('engine');
    const def = JSON.parse(readFileSync(
      path.join(assetsFixtureDir, 'Engine Content', 'Materials', 'Characters', 'mat_enemy_flesh.json'),
      'utf8',
    ));
    expect(def.hitParticleAssetId).toBe('fx_hit_blood_spray');
    const refs = extractAssetReferences(def, { ownerId: 'mat_enemy_flesh', ownerKind: 'material' });
    expect(refs.some((ref) => ref.targetId === 'fx_hit_blood_spray')).toBe(true);
  });

  it('keeps Engine Content hit FX off Project Content', () => {
    for (const [id] of EFFECTS) {
      const def = JSON.parse(readFileSync(
        path.join(assetsFixtureDir, 'Engine Content', 'Particles', 'HitEffects', `${id}.json`),
        'utf8',
      ));
      const refs = extractAssetReferences(def, { ownerId: id, ownerKind: 'particle' });
      expect(refs.length).toBeGreaterThan(0);
      for (const ref of refs) {
        const target = registry.assets.find((asset) => asset.id === ref.targetId);
        expect(classifyContentScope(target), `${id} -> ${ref.targetId}`).toBe('engine');
      }
    }
  });
});
