import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { createEnvironmentActor } from '../editor/environmentFactory.js';
import { activeSkyCloudTarget } from '../rules/skyCloudRule.js';

const skyboxes = {
  sky_clouds: {
    id: 'sky_clouds',
    cloudTextureAssetId: 'tex_sky_clouds',
    cloudOpacity: 0.7,
    cloudScrollSpeed: 0.05,
    rotation: 15,
  },
  sky_plain: { id: 'sky_plain' },
};
const resolve = (id) => skyboxes[id] || null;

function worldWith({ worldSkybox = null, actorSkybox = null, skyboxRotation = 0, skyboxOffset = 0 } = {}) {
  const world = new World({ name: 'clouds' });
  Object.assign(world.scene, { skyboxAssetId: worldSkybox, skyboxRotation, skyboxOffset });
  if (actorSkybox) {
    world.addActor(createEnvironmentActor({ envType: 'skybox', name: 'Skybox', skyboxAssetId: actorSkybox }));
  }
  return world;
}

describe('sky cloud rule', () => {
  it('returns null when the Skybox has no cloud texture', () => {
    expect(activeSkyCloudTarget(worldWith({ worldSkybox: 'sky_plain' }), resolve)).toBeNull();
    expect(activeSkyCloudTarget(worldWith(), resolve)).toBeNull();
  });

  it('uses the Skybox actor asset before World Settings and passes yaw and offset', () => {
    const target = activeSkyCloudTarget(
      worldWith({
        worldSkybox: 'sky_plain',
        actorSkybox: 'sky_clouds',
        skyboxRotation: 25,
        skyboxOffset: 8,
      }),
      resolve,
    );
    expect(target).toMatchObject({
      textureAssetId: 'tex_sky_clouds',
      opacity: 0.7,
      scrollSpeed: 0.05,
      rotation: 15,
      levelRotation: 25,
      offset: 8,
    });
  });
});
