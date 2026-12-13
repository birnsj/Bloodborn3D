import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { levelFixturePath, assetsFixtureDir } from './helpers/fixturePaths.js';
import { isMaterialInstance, resolveMaterialInstance } from '../materials/materialInstance.js';
import { normalizeMaterialDefinition } from '../materials/MaterialDefinition.js';
import { getWorldTransform } from '../core/hierarchy.js';

const raw = JSON.parse(readFileSync(levelFixturePath('acceptance-rendering'), 'utf8'));
const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
const assetIds = new Set(registry.assets.map((a) => a.id));

function materialDef(id) {
  const entry = registry.assets.find((a) => a.id === id && a.kind === 'material');
  expect(entry, `registry entry for ${id}`).toBeTruthy();
  return normalizeMaterialDefinition(JSON.parse(
    readFileSync(path.join(assetsFixtureDir, ...entry.path.split('/')), 'utf8'),
  ));
}

describe('rendering acceptance level', () => {
  const world = deserializeLevel(raw);
  const envs = world.actors
    .map((a) => ({ actor: a, env: a.getComponent('Environment') }))
    .filter((x) => x.env);
  const lights = world.actors.map((a) => a.getComponent('Light')).filter(Boolean);

  it('loads through the normal level path with unique actor ids', () => {
    expect(world.name).toBe('Acceptance — Rendering');
    expect(new Set(world.actors.map((a) => a.id)).size).toBe(world.actors.length);
    expect(world.actors.some((a) => a.getComponent('PlayerSpawn'))).toBe(true);
  });

  it('has one light of every type, with the sun, point and spot casting shadows', () => {
    expect(new Set(lights.map((l) => l.lightType))).toEqual(new Set([
      'directional', 'point', 'spot', 'rectArea', 'hemisphere', 'ambient',
    ]));
    const casters = lights.filter((l) => l.castShadow).map((l) => l.lightType).sort();
    expect(casters).toEqual(['directional', 'point', 'spot']);
  });

  it('has two Once probes, an explicit Mirror and a Planar Reflector parented under its floor', () => {
    const probes = envs.filter((x) => x.env.envType === 'reflectionProbe');
    expect(probes).toHaveLength(2);
    for (const p of probes) expect(p.env.updateMode).toBe('once');
    expect(envs.filter((x) => x.env.envType === 'reflector')).toHaveLength(1);

    const planar = envs.filter((x) => x.env.envType === 'planarReflector');
    expect(planar).toHaveLength(1);
    const { actor, env } = planar[0];
    const floor = world.getActor(env.targetActorId);
    expect(floor?.name).toContain('Floor Polished');
    expect(env.surfaceId).toBe('py');
    expect(actor.parentId).toBe(floor.id);
    // Handle sits at the floor's origin, so world position matches the floor.
    expect(getWorldTransform(actor, world).position).toEqual(floor.transform.position);
  });

  it('uses the studio HDRI and turns SSR on so both reflection paths are exercised', () => {
    expect(world.scene.environmentAssetId).toBe('tex_batch1_studio');
    expect(assetIds.has('tex_batch1_studio')).toBe(true);
    expect(world.postProcessing.enabled).toBe(true);
    expect(world.postProcessing.effects.ssr.enabled).toBe(true);
  });

  it('references only materials, meshes and textures that exist, and its instances resolve', () => {
    const used = new Set();
    for (const a of world.actors) {
      for (const c of a.components) {
        if (c.materialId) used.add(c.materialId);
        for (const id of Object.values(c.faceMaterials || {})) used.add(id);
        if (c.assetId) expect(assetIds.has(c.assetId), `mesh ${c.assetId}`).toBe(true);
      }
    }
    expect(used.size).toBeGreaterThanOrEqual(10);
    let instances = 0;
    for (const id of used) {
      const def = materialDef(id);
      if (isMaterialInstance(def)) {
        instances += 1;
        const parent = materialDef(def.parentId);
        expect(isMaterialInstance(parent), `${id} parent is standalone`).toBe(false);
        const resolved = resolveMaterialInstance(def, parent);
        expect(resolved.diagnostics ?? []).toEqual([]);
        for (const [key, value] of Object.entries(def.overrides)) {
          expect(resolved.definition[key]).toEqual(value);
        }
      }
    }
    expect(instances).toBe(2);
  });

  it('covers the material range: matte, polished and instanced wood, rough and polished metal, marble, glass', () => {
    const byName = Object.fromEntries(
      world.actors
        .filter((a) => a.name.startsWith('Sphere - '))
        .map((a) => [a.name.slice(9), materialDef(a.getComponent('PrimitiveMesh').materialId)]),
    );
    expect(Object.keys(byName)).toHaveLength(8);
    const rough = (n) => byName[n].roughness;
    expect(rough('Matte Stone')).toBeGreaterThan(0.6);
    expect(rough('Metal Polished')).toBeLessThan(0.15);
    expect(byName['Metal Rough'].metalness).toBe(1);
    expect(rough('Metal Rough')).toBeGreaterThan(0.4);
    expect(rough('Marble Glossy')).toBeLessThan(0.15);
    expect(byName['Glass (physical)'].shadingModel).toBe('physical');
    expect(byName['Glass (physical)'].transmission).toBeGreaterThan(0);
    expect(isMaterialInstance(byName['Wood Satin (instance)'])).toBe(true);
    expect(isMaterialInstance(byName['Wood Dark Lacquer (instance)'])).toBe(true);
    expect(byName['Wood Satin (instance)'].parentId).toBe('mat_render_wood_polished');
  });

  it('ships five camera bookmarks', () => {
    expect(Object.keys(world.cameraBookmarks.slots).sort()).toEqual(['1', '2', '3', '4', '5']);
  });
});
