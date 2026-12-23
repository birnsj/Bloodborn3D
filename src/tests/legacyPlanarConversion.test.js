import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BOX_SURFACE_IDS } from '../geometry/surfaces.js';
import {
  applyLegacyPlanarConversion,
  describeLegacyPlanarConversion,
  levelRemembersLegacyPlanarMigration,
  planLegacyPlanarConversion,
  rememberLegacyPlanarMigration,
  worldHasMigratedPlanarReflector,
} from '../editor/legacyPlanarConversion.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { World } from '../core/World.js';
import { PlanarFloorReflectorManager } from '../runtime/planarFloorReflector.js';

function reflectiveFloor(actorId, { reflective = true, mix = 0.28, roughness = 0.2 } = {}) {
  const geo = new THREE.BoxGeometry(4, 0.2, 4);
  const mats = BOX_SURFACE_IDS.map(() => {
    const m = new THREE.MeshStandardMaterial({ roughness, metalness: 0 });
    m.userData.bbReflective = false;
    return m;
  });
  const top = mats[BOX_SURFACE_IDS.indexOf('py')];
  top.userData.bbReflective = reflective;
  top.userData.bbPlanarMix = mix;
  const mesh = new THREE.Mesh(geo, mats);
  mesh.userData.surfaceScheme = 'box';
  mesh.userData.surfaceIds = [...BOX_SURFACE_IDS];
  mesh.userData.pickable = true;
  mesh.userData.actorId = actorId;
  mesh.updateMatrixWorld(true);
  return mesh;
}

function fakeActor(id, name, planar = null) {
  return {
    id,
    name,
    transform: { position: { x: 10, y: 0, z: 20 } },
    getComponent: (type) => (type === 'Environment' && planar ? planar : null),
  };
}

describe('legacy Reflective floor conversion', () => {
  it('plans one reflector per qualifying face with the legacy opacity as Mix', () => {
    const scene = new THREE.Scene();
    const floor = reflectiveFloor('actor_floor', { mix: 0.5, roughness: 0.2 });
    scene.add(floor);
    const world = { actors: [fakeActor('actor_floor', 'Hall Floor')] };

    const plan = planLegacyPlanarConversion(scene, world);
    expect(plan.items).toHaveLength(1);
    expect(plan.items[0]).toMatchObject({
      targetActorId: 'actor_floor',
      surfaceId: 'py',
      targetName: 'Hall Floor',
    });
    // Same number the legacy sync would have drawn: (1-rough)*(0.35)*mix.
    expect(plan.items[0].mix).toBeCloseTo(0.8 * 0.35 * 0.5, 2);
  });

  it('converted reflectors reproduce the legacy opacity exactly', () => {
    const scene = new THREE.Scene();
    const floor = reflectiveFloor('actor_floor', { mix: 0.6, roughness: 0.15 });
    scene.add(floor);
    const world = { actors: [fakeActor('actor_floor', 'Floor')] };
    const renderer = { getDrawingBufferSize: (v) => v.set(512, 512) };

    const legacy = new PlanarFloorReflectorManager(scene);
    legacy.sync(renderer, { legacyAllocation: true });
    const legacyOpacity = legacy.entries[0].reflector.material.uniforms.opacity.value;
    legacy.dispose();

    const plan = planLegacyPlanarConversion(scene, world);
    const holder = new THREE.Group();
    holder.userData.actorId = 'actor_refl';
    const marker = new THREE.Group();
    marker.userData.bbPlanarReflectorDef = {
      targetActorId: 'actor_floor',
      surfaceId: plan.items[0].surfaceId,
      mix: plan.items[0].mix,
      resolutionScale: 1,
      updateInterval: 1,
      cullDistanceM: 0,
      enabled: true,
    };
    holder.add(marker);
    scene.add(holder);
    const explicit = new PlanarFloorReflectorManager(scene);
    explicit.sync(renderer, { resolveActorMeshes: () => [floor], legacyAllocation: false });
    expect(explicit.entries).toHaveLength(1);
    expect(explicit.entries[0].reflector.material.uniforms.opacity.value)
      .toBeCloseTo(legacyOpacity, 2);
    explicit.dispose();
  });

  it('skips non-reflective floors, surfaces without actors, and already bound surfaces', () => {
    const scene = new THREE.Scene();
    scene.add(reflectiveFloor('plain', { reflective: false }));
    scene.add(reflectiveFloor('orphan'));
    scene.add(reflectiveFloor('bound'));
    const bound = fakeActor('bound', 'Bound', { envType: 'planarReflector', targetActorId: 'bound', surfaceId: 'py' });
    const world = {
      actors: [fakeActor('plain', 'Plain'), bound],
    };
    const plan = planLegacyPlanarConversion(scene, world);
    expect(plan.items).toHaveLength(0);
    const reasons = plan.skipped.map((s) => s.reason);
    expect(reasons).toContain('Surface does not belong to an actor');
    expect(reasons).toContain('Already has a Planar Reflector');
    expect(describeLegacyPlanarConversion(plan)).toMatch(/skipped/);
  });

  it('applies through the undoable placement path with the migrated flag', () => {
    const placeEnvironment = vi.fn(() => ({ id: 'new' }));
    const created = applyLegacyPlanarConversion({
      items: [{
        targetActorId: 'a', targetName: 'A', surfaceId: 'py', mix: 0.3, position: { x: 1, y: 2, z: 3 },
      }],
      skipped: [],
    }, placeEnvironment);
    expect(created).toBe(1);
    const [type, position, options] = placeEnvironment.mock.calls[0];
    expect(type).toBe('planarReflector');
    expect(position).toEqual({ x: 1, y: 2, z: 3 });
    expect(options.targetActorId).toBe('a');
    expect(options.surfaceId).toBe('py');
    expect(options.envFields).toEqual({ planarMix: 0.3, migrated: true });
  });

  it('remembers the conversion on the level so a deleted reflector is not planned again after reload', () => {
    const world = new World({ name: 'Hall', schemaVersion: 2 });
    expect(levelRemembersLegacyPlanarMigration(world)).toBe(false);
    expect(serializeLevel(world).legacyPlanarMigrated).toBeUndefined();

    const reflector = fakeActor('refl', 'Planar Reflector', {
      envType: 'planarReflector',
      targetActorId: 'floor',
      surfaceId: 'py',
      migrated: true,
    });
    expect(worldHasMigratedPlanarReflector({ actors: [reflector] })).toBe(true);
    expect(rememberLegacyPlanarMigration(world)).toBe(true);
    expect(rememberLegacyPlanarMigration(world)).toBe(false);

    const saved = serializeLevel(world);
    expect(saved.legacyPlanarMigrated).toBe(true);
    const restored = deserializeLevel({ ...saved, actors: [] });
    expect(restored.legacyPlanarMigrated).toBe(true);
    expect(levelRemembersLegacyPlanarMigration(restored)).toBe(true);

    const scene = new THREE.Scene();
    scene.add(reflectiveFloor('floor'));
    const unbound = { actors: [fakeActor('floor', 'Floor')], legacyPlanarMigrated: restored.legacyPlanarMigrated };
    // The scan itself still sees the unbound reflective floor. Load skips that scan
    // once the level remembers the conversion, which is what keeps a deleted
    // reflector from coming back.
    expect(planLegacyPlanarConversion(scene, unbound).items).toHaveLength(1);
    expect(levelRemembersLegacyPlanarMigration(unbound)).toBe(true);
  });
});

describe('explicit reflector budget', () => {
  it('caps explicit actors at the mode budget and reports the overflow', () => {
    const scene = new THREE.Scene();
    const meshes = [];
    for (let i = 0; i < 4; i += 1) {
      const m = reflectiveFloor(`floor${i}`, { reflective: false });
      m.position.set(i * 10, 0, 0);
      m.updateMatrixWorld(true);
      scene.add(m);
      meshes.push(m);
      const holder = new THREE.Group();
      holder.userData.actorId = `refl${i}`;
      const marker = new THREE.Group();
      marker.userData.bbPlanarReflectorDef = {
        targetActorId: `floor${i}`, surfaceId: 'py', mix: 0.4, resolutionScale: 1, updateInterval: 1, cullDistanceM: 0, enabled: true,
      };
      holder.add(marker);
      scene.add(holder);
    }
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync({ getDrawingBufferSize: (v) => v.set(512, 512) }, {
      playMode: true,
      resolveActorMeshes: (id) => meshes.filter((m) => m.userData.actorId === id),
    });
    expect(mgr.entries).toHaveLength(3);
    expect(mgr.diagnostics.droppedByBudget).toBe(1);
    mgr.dispose();
  });
});
