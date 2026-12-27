import { describe, expect, it } from 'vitest';
import { ASSET_KINDS } from '../assets/AssetRegistry.js';
import { nextSkyWorksSceneFollow, pickSceneSkyboxAssetId } from '../editor/skybox/useOpenSkyboxEditor.js';

function registryWith(...ids) {
  return {
    assets: ids.map((id) => ({ id, kind: ASSET_KINDS.skybox })),
  };
}

function skyboxActor(assetId) {
  return {
    getComponent: (name) => (name === 'Environment'
      ? { envType: 'skybox', skyboxAssetId: assetId }
      : null),
  };
}

describe('Sky Works scene sky', () => {
  it('opens the Skybox actor sky before the World Settings sky', () => {
    const registry = registryWith('sky_first', 'sky_world', 'sky_actor');
    const world = {
      scene: { skyboxAssetId: 'sky_world' },
      actors: [skyboxActor('sky_actor')],
    };
    expect(pickSceneSkyboxAssetId(registry, world)).toBe('sky_actor');
  });

  it('opens the World Settings sky when the level has no Skybox actor', () => {
    const registry = registryWith('sky_first', 'sky_world');
    const world = { scene: { skyboxAssetId: 'sky_world' }, actors: [] };
    expect(pickSceneSkyboxAssetId(registry, world)).toBe('sky_world');
  });

  it('falls back to the first library sky when the level has no sky', () => {
    const registry = registryWith('sky_first', 'sky_world');
    expect(pickSceneSkyboxAssetId(registry, { scene: {}, actors: [] })).toBe('sky_first');
    expect(pickSceneSkyboxAssetId(registry, {
      scene: { skyboxAssetId: 'sky_missing' },
      actors: [],
    })).toBe('sky_first');
  });

  it('waits for the loaded level before choosing a sky', () => {
    expect(nextSkyWorksSceneFollow({
      worldReady: false,
      levelName: 'test-room.json',
      sceneSkyId: 'sky_first',
      followedLevel: null,
      sessionId: null,
      dirty: false,
    })).toEqual({ followedLevel: null, applyId: null });
  });

  it('loads the scene sky when Sky Works restores with no sky chosen yet', () => {
    expect(nextSkyWorksSceneFollow({
      worldReady: true,
      levelName: 'ragdoll-test-room.json',
      sceneSkyId: 'sky_actor',
      followedLevel: null,
      sessionId: null,
      dirty: false,
    })).toEqual({ followedLevel: 'ragdoll-test-room.json', applyId: 'sky_actor' });
  });

  it('keeps an explicit sky on the first load, then follows the next level', () => {
    expect(nextSkyWorksSceneFollow({
      worldReady: true,
      levelName: 'ragdoll-test-room.json',
      sceneSkyId: 'sky_actor',
      followedLevel: null,
      sessionId: 'sky_other',
      dirty: false,
    })).toEqual({ followedLevel: 'ragdoll-test-room.json', applyId: null });

    expect(nextSkyWorksSceneFollow({
      worldReady: true,
      levelName: 'test-room.json',
      sceneSkyId: 'sky_world',
      followedLevel: 'ragdoll-test-room.json',
      sessionId: 'sky_other',
      dirty: false,
    })).toEqual({ followedLevel: 'test-room.json', applyId: 'sky_world' });
  });

  it('keeps a dirty draft when the loaded level changes', () => {
    expect(nextSkyWorksSceneFollow({
      worldReady: true,
      levelName: 'test-room.json',
      sceneSkyId: 'sky_world',
      followedLevel: 'ragdoll-test-room.json',
      sessionId: 'sky_actor',
      dirty: true,
    })).toEqual({ followedLevel: 'test-room.json', applyId: null });
  });
});
