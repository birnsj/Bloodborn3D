import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { SceneView } from '../runtime/SceneView.js';
import { createEnvironmentActor } from '../editor/environmentFactory.js';
import {
  ENVIRONMENT_FOLDER_TAG,
  buildSkyboxActorPlacement,
  findEnvironmentFolder,
} from '../editor/skyboxActorPlacement.js';
import {
  activeSkyboxAssetId,
  canAddSkyboxActor,
  findSkyboxActor,
  isSkyboxActor,
  skyboxPlacementAction,
  withSkyboxActorOverride,
} from '../rules/skyboxActorRule.js';
import {
  environmentAuthorableSnapshot,
  normalizeEnvironmentFields,
} from '../components/EnvironmentComponent.js';
import { normalizeWorldScene, World } from '../core/World.js';
import { createFakeRenderer } from './helpers/fakeRenderer.js';

vi.mock('../runtime/studioEnvironment.js', () => ({ installStudioEnvironment: () => null }));

function skyboxActor(assetId = null) {
  return createEnvironmentActor({ envType: 'skybox', name: 'Skybox', skyboxAssetId: assetId });
}

function worldWith(...actors) {
  return { actors };
}

describe('Skybox actor rule (src/rules/skyboxActorRule.js)', () => {
  it('is a pure rule module (no Three.js or React)', () => {
    const source = readFileSync(path.resolve('src/rules/skyboxActorRule.js'), 'utf8');
    expect(source).not.toMatch(/from ['"]three/);
    expect(source).not.toMatch(/from ['"]react/);
  });

  it('allows one Skybox actor per level', () => {
    expect(canAddSkyboxActor(worldWith())).toBe(true);
    const sky = skyboxActor('sky_a');
    expect(canAddSkyboxActor(worldWith(sky))).toBe(false);
    expect(findSkyboxActor(worldWith(sky))).toBe(sky);
    expect(isSkyboxActor(sky)).toBe(true);
  });

  it('decides each Skybox placement: create, replace, unchanged, or refuse', () => {
    expect(skyboxPlacementAction(worldWith(), 'sky_a')).toBe('create');
    expect(skyboxPlacementAction(worldWith(), null)).toBe('create');
    expect(skyboxPlacementAction(worldWith(skyboxActor('sky_a')), 'sky_b')).toBe('replace');
    expect(skyboxPlacementAction(worldWith(skyboxActor('sky_a')), 'sky_a')).toBe('unchanged');
    expect(skyboxPlacementAction(worldWith(skyboxActor(null)), 'sky_a')).toBe('replace');
    expect(skyboxPlacementAction(worldWith(skyboxActor('sky_a')), null)).toBe('refuse');
  });

  it('ignores ordinary Sky and other environment actors', () => {
    const placeableSky = createEnvironmentActor({ envType: 'sky' });
    expect(isSkyboxActor(placeableSky)).toBe(false);
    expect(canAddSkyboxActor(worldWith(placeableSky))).toBe(true);
    expect(activeSkyboxAssetId(worldWith(placeableSky))).toBeNull();
  });

  it('reports the active asset; an actor with no asset does not override anything', () => {
    const scene = normalizeWorldScene({ skyboxAssetId: 'level_sky' });
    expect(withSkyboxActorOverride(scene, worldWith())).toBe(scene);
    expect(withSkyboxActorOverride(scene, worldWith(skyboxActor(null)))).toBe(scene);
  });

  it('overrides the level skybox asset with the Skybox actor asset without changing other scene fields', () => {
    const scene = normalizeWorldScene({ skyboxAssetId: 'level_sky', background: '#123456' });
    const out = withSkyboxActorOverride(scene, worldWith(skyboxActor('actor_sky')));
    expect(out.skyboxAssetId).toBe('actor_sky');
    expect(out.background).toBe('#123456');
    expect(scene.skyboxAssetId).toBe('level_sky');
  });

  it('uses the first Skybox actor in actor order when a loaded level has more than one', () => {
    const first = skyboxActor('first');
    const second = skyboxActor('second');
    expect(activeSkyboxAssetId(worldWith(first, second))).toBe('first');
  });
});

describe('Skybox actor data (EnvironmentComponent)', () => {
  it('keeps a trimmed skyboxAssetId and drops blank or non-string values', () => {
    expect(normalizeEnvironmentFields({ envType: 'skybox', skyboxAssetId: '  sky_a  ' }).skyboxAssetId).toBe('sky_a');
    expect(normalizeEnvironmentFields({ envType: 'skybox', skyboxAssetId: '   ' }).skyboxAssetId).toBeNull();
    expect(normalizeEnvironmentFields({ envType: 'skybox', skyboxAssetId: 42 }).skyboxAssetId).toBeNull();
  });

  it('accepts skybox as an envType and serializes skyboxAssetId for undo snapshots', () => {
    const env = normalizeEnvironmentFields({ envType: 'skybox', skyboxAssetId: 'sky_a' });
    expect(env.envType).toBe('skybox');
    expect(environmentAuthorableSnapshot(env).skyboxAssetId).toBe('sky_a');
  });
});

describe('Skybox actor placement (src/editor/skyboxActorPlacement.js)', () => {
  it('creates an Environment folder and parents the Skybox actor to it', () => {
    const { folder, actor } = buildSkyboxActorPlacement(worldWith(), { skyboxAssetId: 'sky_a' });
    expect(folder.name).toBe('Environment');
    expect(folder.tags).toContain(ENVIRONMENT_FOLDER_TAG);
    expect(folder.tags).toContain('outliner-folder');
    expect(actor.parentId).toBe(folder.id);
    expect(isSkyboxActor(actor)).toBe(true);
    expect(activeSkyboxAssetId(worldWith(actor))).toBe('sky_a');
  });

  it('reuses an existing Environment folder instead of creating another', () => {
    const existing = buildSkyboxActorPlacement(worldWith()).folder;
    const world = worldWith(existing);
    expect(findEnvironmentFolder(world)).toBe(existing);
    const { folder, actor } = buildSkyboxActorPlacement(world);
    expect(folder).toBeNull();
    expect(actor.parentId).toBe(existing.id);
  });
});

describe('Skybox actor precedence in the runtime (SceneView)', () => {
  function makeView(world) {
    const view = Object.create(SceneView.prototype);
    view.world = world;
    view.scene = new THREE.Scene();
    view.viewportColors = { background: 0x0e1218 };
    view._worldScene = normalizeWorldScene(null);
    view.worldEnvironment = {
      apply: vi.fn(),
      setPlaceableSkyActive: vi.fn(),
    };
    view._syncSceneFromWorld = SceneView.prototype._syncSceneFromWorld;
    view._syncPlaceableSkyPrecedence = SceneView.prototype._syncPlaceableSkyPrecedence;
    return view;
  }

  it('passes the Skybox actor asset to the environment controller only', () => {
    const world = worldWith(skyboxActor('actor_sky'));
    const view = makeView(world);
    view._worldScene = normalizeWorldScene({ skyboxAssetId: 'level_sky' });
    view._syncSceneFromWorld();
    const applied = view.worldEnvironment.apply.mock.calls[0][0];
    expect(applied.skyboxAssetId).toBe('actor_sky');
    expect(view._worldScene.skyboxAssetId).toBe('level_sky');
  });

  it('hides a placeable Sky mesh while a Skybox asset owns the sky, and restores it after the actor is removed', () => {
    const sky = new THREE.Object3D();
    sky.userData.bbPlaceableSky = true;
    const world = worldWith(skyboxActor('actor_sky'));
    const view = makeView(world);
    view.scene.add(sky);

    view._syncSceneFromWorld();
    expect(sky.visible).toBe(false);
    expect(view.worldEnvironment.setPlaceableSkyActive).toHaveBeenLastCalledWith(true);

    view.world = worldWith();
    view._syncSceneFromWorld();
    expect(sky.visible).toBe(true);
    // The placeable Sky is still visible, so it suppresses the World Settings sky as before.
    expect(view.worldEnvironment.setPlaceableSkyActive).toHaveBeenLastCalledWith(true);

    sky.visible = false;
    view._syncSceneFromWorld();
    expect(view.worldEnvironment.setPlaceableSkyActive).toHaveBeenLastCalledWith(false);
  });

  it('syncs the sky scene and clouds once per world sync', () => {
    const view = new SceneView({ editMode: false, sharedRenderer: createFakeRenderer() });
    const synced = vi.spyOn(view, '_syncSkySceneTarget');
    const world = new World({ name: 'sync' });

    view.syncFromWorld(world);
    expect(synced.mock.calls).toEqual([[world]]);

    view.syncIncremental(world);
    expect(synced.mock.calls).toEqual([[world], [world]]);
  });
});
