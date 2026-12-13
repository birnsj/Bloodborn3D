import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BOX_SURFACE_IDS } from '../geometry/surfaces.js';
import {
  EnvironmentComponent,
  normalizeEnvironmentFields,
  serializeEnvironmentFields,
} from '../components/EnvironmentComponent.js';
import { createEnvironmentActor, parentPlanarReflectorToTarget } from '../editor/environmentFactory.js';
import { Actor } from '../core/Actor.js';
import { World } from '../core/World.js';
import { getWorldTransform, getChildren } from '../core/hierarchy.js';
import { createThreeEnvironmentFromComponent } from '../runtime/createThreeEnvironment.js';
import {
  describeActorReflectorSlab,
  PlanarFloorReflectorManager,
} from '../runtime/planarFloorReflector.js';

const renderer = {
  getDrawingBufferSize(v) {
    return v.set(512, 512);
  },
};

/** Flat box with per-face materials, none of them flagged Reflective. */
function makeFloorBox({ position = [0, 0, 0] } = {}) {
  const geo = new THREE.BoxGeometry(4, 0.2, 4);
  const mats = BOX_SURFACE_IDS.map(() => new THREE.MeshStandardMaterial({ roughness: 0.9 }));
  const mesh = new THREE.Mesh(geo, mats);
  mesh.position.set(...position);
  mesh.userData.surfaceScheme = 'box';
  mesh.userData.surfaceIds = [...BOX_SURFACE_IDS];
  mesh.userData.pickable = true;
  mesh.updateMatrixWorld(true);
  return mesh;
}

/** A holder like SceneView builds: actorId on the holder, def on the marker child. */
function addReflectorMarker(scene, def, actorId = 'actor_refl') {
  const holder = new THREE.Group();
  holder.userData.actorId = actorId;
  const root = new THREE.Group();
  root.userData.bbPlanarReflectorDef = {
    targetActorId: 'actor_floor',
    surfaceId: null,
    mix: 0.4,
    resolutionScale: 1,
    updateInterval: 1,
    cullDistanceM: 0,
    enabled: true,
    ...def,
  };
  holder.add(root);
  scene.add(holder);
  return root;
}

describe('Planar Reflector hierarchy', () => {
  function worldWithFloor() {
    const world = new World();
    const floor = new Actor({ id: 'actor_floor', name: 'Floor' });
    floor.transform.position = { x: 40, y: 10, z: -20 };
    world.addActor(floor);
    return { world, floor };
  }

  it('parents a new reflector under its target at the parent origin', () => {
    const { world, floor } = worldWithFloor();
    const actor = createEnvironmentActor({
      envType: 'planarReflector',
      position: { x: 40, y: 10, z: -20 },
      targetActorId: floor.id,
      surfaceId: 'py',
    });
    expect(parentPlanarReflectorToTarget(actor, world)).toBe(true);
    world.addActor(actor);
    expect(actor.parentId).toBe('actor_floor');
    expect(actor.transform.position).toEqual({ x: 0, y: 0, z: 0 });
    expect(getWorldTransform(actor, world).position).toEqual({ x: 40, y: 10, z: -20 });
    expect(getChildren('actor_floor', world).map((a) => a.id)).toEqual([actor.id]);
  });

  it('leaves the reflector unparented when it has no target or the target is missing', () => {
    const { world } = worldWithFloor();
    const noTarget = createEnvironmentActor({ envType: 'planarReflector' });
    expect(parentPlanarReflectorToTarget(noTarget, world)).toBe(false);
    expect(noTarget.parentId).toBeNull();
    const missing = createEnvironmentActor({ envType: 'planarReflector', targetActorId: 'gone' });
    expect(parentPlanarReflectorToTarget(missing, world)).toBe(false);
    expect(missing.parentId).toBeNull();
  });

  it('ignores other environment types', () => {
    const { world, floor } = worldWithFloor();
    const probe = createEnvironmentActor({ envType: 'reflectionProbe', targetActorId: floor.id });
    expect(parentPlanarReflectorToTarget(probe, world)).toBe(false);
    expect(probe.parentId).toBeNull();
  });
});
describe('Planar Reflector actor data', () => {
  it('round-trips planar fields and keeps legacy environment fields intact', () => {
    const comp = new EnvironmentComponent({
      envType: 'planarReflector',
      targetActorId: 'actor_floor',
      surfaceId: 'py',
      planarMix: 0.5,
      planarResolutionScale: 0.5,
      planarUpdateInterval: 3,
      planarCullDistance: 2500,
      migrated: true,
    });
    const back = EnvironmentComponent.fromJSON(JSON.parse(JSON.stringify(comp.toJSON())));
    expect(back.envType).toBe('planarReflector');
    expect(back.targetActorId).toBe('actor_floor');
    expect(back.surfaceId).toBe('py');
    expect(back.planarMix).toBe(0.5);
    expect(back.planarResolutionScale).toBe(0.5);
    expect(back.planarUpdateInterval).toBe(3);
    expect(back.planarCullDistance).toBe(2500);
    expect(back.migrated).toBe(true);
  });

  it('clamps out-of-range values and defaults old data', () => {
    const n = normalizeEnvironmentFields({
      envType: 'planarReflector',
      planarMix: 7,
      planarResolutionScale: 0.01,
      planarUpdateInterval: 999,
      planarCullDistance: -5,
      surfaceId: '   ',
    });
    expect(n.planarMix).toBe(1);
    expect(n.planarResolutionScale).toBe(0.25);
    expect(n.planarUpdateInterval).toBe(16);
    expect(n.planarCullDistance).toBe(0);
    expect(n.surfaceId).toBeNull();
    const legacy = normalizeEnvironmentFields({ envType: 'water2' });
    expect(legacy.planarMix).toBeCloseTo(0.35);
    expect(serializeEnvironmentFields(legacy).migrated).toBe(false);
  });

  it('factory builds an upright reflector actor with no material coupling', () => {
    const actor = createEnvironmentActor({ envType: 'planarReflector', targetActorId: 'a1', surfaceId: 'py' });
    const env = actor.getComponent('Environment');
    expect(env.envType).toBe('planarReflector');
    expect(env.targetActorId).toBe('a1');
    expect(env.surfaceId).toBe('py');
    expect(actor.tags).toContain('planarReflector');
  });

  it('runtime marker carries the bound definition and no geometry', async () => {
    const comp = new EnvironmentComponent({
      envType: 'planarReflector',
      targetActorId: 'actor_floor',
      surfaceId: 'py',
      planarMix: 0.6,
      planarCullDistance: 1000,
      planarEnabled: false,
    });
    const built = await createThreeEnvironmentFromComponent(comp);
    expect(built.kind).toBe('planarReflector');
    const def = built.root.userData.bbPlanarReflectorDef;
    expect(def.mix).toBe(0.6);
    expect(def.surfaceId).toBe('py');
    expect(def.cullDistanceM).toBeCloseTo(10);
    expect(def.enabled).toBe(false);
    let meshes = 0;
    built.root.traverse((o) => { if (o.isMesh) meshes += 1; });
    expect(meshes).toBe(0);
  });
});

describe('Planar Reflector actor runtime', () => {
  it('binds the exact face and ignores material flags', () => {
    const mesh = makeFloorBox();
    const slab = describeActorReflectorSlab({ surfaceId: 'py' }, [mesh]);
    expect(slab).toBeTruthy();
    expect(slab.surfaceId).toBe('py');
    expect(slab.key).toBe(`${mesh.uuid}:py`);
    expect(slab.planeW).toBeGreaterThan(3);
  });

  it('a bound face keeps its own side whatever camera (or pane) synced last', () => {
    const mesh = makeFloorBox();
    const above = new THREE.PerspectiveCamera();
    above.position.set(0, 10, 0);
    above.updateMatrixWorld(true);
    const below = new THREE.PerspectiveCamera();
    below.position.set(0, -10, 0);
    below.updateMatrixWorld(true);
    const a = describeActorReflectorSlab({ surfaceId: 'py' }, [mesh], above);
    const b = describeActorReflectorSlab({ surfaceId: 'py' }, [mesh], below);
    const up = new THREE.Vector3(0, 0, 1);
    expect(up.clone().applyQuaternion(a.quaternion).y).toBeGreaterThan(0.9);
    expect(up.clone().applyQuaternion(b.quaternion).y).toBeGreaterThan(0.9);
    expect(b.position.y).toBeCloseTo(a.position.y, 4);
  });

  it('with no surface it picks the largest upward face', () => {
    const mesh = makeFloorBox();
    const slab = describeActorReflectorSlab({ surfaceId: null }, [mesh]);
    expect(slab).toBeTruthy();
    expect(['py', 'ny']).toContain(slab.surfaceId);
  });

  it('manager builds a Reflector from an actor on a non-Reflective floor', () => {
    const scene = new THREE.Scene();
    const mesh = makeFloorBox();
    scene.add(mesh);
    addReflectorMarker(scene, { surfaceId: 'py', mix: 0.4 });
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer, { resolveActorMeshes: () => [mesh] });
    expect(mgr.entries).toHaveLength(1);
    const entry = mgr.entries[0];
    expect(entry.reflector.material.uniforms.opacity.value).toBeCloseTo(0.4);
    expect(entry.reflector.userData.bbPlanarExplicit).toBe(true);
    expect(entry.reflector.userData.bbPlanarActorId).toBe('actor_refl');
    expect(mesh.userData.bbHasPlanarFloorReflector).toBe(true);
    expect(mgr.diagnostics.explicitActive).toBe(1);
    mgr.dispose();
  });

  it('zero mix or a disabled actor issues no Reflector at all', () => {
    const scene = new THREE.Scene();
    const mesh = makeFloorBox();
    scene.add(mesh);
    const marker = addReflectorMarker(scene, { surfaceId: 'py', mix: 0 });
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer, { resolveActorMeshes: () => [mesh] });
    expect(mgr.entries).toHaveLength(0);
    marker.userData.bbPlanarReflectorDef.mix = 0.5;
    marker.userData.bbPlanarReflectorDef.enabled = false;
    mgr.sync(renderer, { resolveActorMeshes: () => [mesh] });
    expect(mgr.entries).toHaveLength(0);
    mgr.dispose();
  });

  it('a disabled actor also blocks the legacy material path for its surface', () => {
    const scene = new THREE.Scene();
    const mesh = makeFloorBox();
    mesh.material[BOX_SURFACE_IDS.indexOf('py')].userData.bbReflective = true;
    scene.add(mesh);
    const mgr = new PlanarFloorReflectorManager(scene);
    // Legacy alone allocates the floor.
    mgr.sync(renderer, { resolveActorMeshes: () => [mesh], legacyAllocation: true });
    expect(mgr.entries).toHaveLength(1);
    expect(mgr.entries[0].reflector.userData.bbPlanarExplicit).toBe(false);
    // The explicit actor takes over the same surface; disabling it turns the surface off.
    const marker = addReflectorMarker(scene, { surfaceId: 'py', mix: 0.5 });
    mgr.sync(renderer, { resolveActorMeshes: () => [mesh] });
    expect(mgr.entries).toHaveLength(1);
    expect(mgr.entries[0].reflector.userData.bbPlanarExplicit).toBe(true);
    marker.userData.bbPlanarReflectorDef.enabled = false;
    mgr.sync(renderer, { resolveActorMeshes: () => [mesh], legacyAllocation: true });
    expect(mgr.entries).toHaveLength(0);
    mgr.dispose();
  });

  it('applies per-actor resolution, update interval and distance cull', () => {
    const scene = new THREE.Scene();
    const mesh = makeFloorBox();
    scene.add(mesh);
    addReflectorMarker(scene, {
      surfaceId: 'py',
      resolutionScale: 0.5,
      updateInterval: 4,
      cullDistanceM: 12,
    });
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer, { resolveActorMeshes: () => [mesh], qualityScale: 1, maxRtSize: 1024 });
    const entry = mgr.entries[0];
    expect(entry.rtSize).toBe(256);
    expect(entry.reflector.userData.bbPlanarUpdateEvery).toBe(4);
    expect(entry.reflector.userData.bbPlanarCullM).toBe(12);
    mgr.dispose();
  });

  it('a quality preset can slow a reflector down but never speed it up', () => {
    const scene = new THREE.Scene();
    const mesh = makeFloorBox();
    scene.add(mesh);
    const marker = addReflectorMarker(scene, { surfaceId: 'py', updateInterval: 1 });
    const mgr = new PlanarFloorReflectorManager(scene);
    const options = { resolveActorMeshes: () => [mesh] };
    mgr.sync(renderer, { ...options, minUpdateInterval: 2 });
    expect(mgr.entries[0].reflector.userData.bbPlanarUpdateEvery).toBe(2);
    marker.userData.bbPlanarReflectorDef.updateInterval = 4;
    mgr.sync(renderer, { ...options, minUpdateInterval: 2 });
    expect(mgr.entries[0].reflector.userData.bbPlanarUpdateEvery).toBe(4);
    mgr.sync(renderer, { ...options, minUpdateInterval: 1 });
    expect(mgr.entries[0].reflector.userData.bbPlanarUpdateEvery).toBe(4);
    mgr.dispose();
  });

  it('reports an unresolved target instead of throwing', () => {
    const scene = new THREE.Scene();
    addReflectorMarker(scene, { targetActorId: 'missing', surfaceId: 'py' });
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer, { resolveActorMeshes: () => [] });
    expect(mgr.entries).toHaveLength(0);
    expect(mgr.diagnostics.unresolvedActorIds).toEqual(['actor_refl']);
    mgr.dispose();
  });
});
