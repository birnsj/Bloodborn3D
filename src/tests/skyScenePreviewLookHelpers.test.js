import { describe, expect, it, vi } from 'vitest';
import { SKY_CLOUD_RADIUS } from '../runtime/skyScene/SkyCloudSphere.js';
import {
  SKY_SCENE_LOOK_SPHERE_RADIUS_M,
  SKY_SCENE_PREVIEW_CAMERA_FAR_M,
  SKY_SCENE_PREVIEW_CLOUD_SCALE,
  SKY_SCENE_WIRE_DOME_RADIUS_M,
  applySkyScenePreviewClipPlanes,
  attachSkyScenePreviewLookHelpers,
  createSkyScenePreviewLookHelpers,
} from '../editor/skybox/skyScenePreviewLookHelpers.js';

describe('skyScenePreviewLookHelpers', () => {
  it('keeps the preview cloud sphere outside the wire dome and inside the camera far plane', () => {
    const radius = SKY_CLOUD_RADIUS * SKY_SCENE_PREVIEW_CLOUD_SCALE;
    expect(radius).toBeGreaterThan(SKY_SCENE_WIRE_DOME_RADIUS_M);
    expect(radius).toBeLessThan(SKY_SCENE_PREVIEW_CAMERA_FAR_M);
  });

  it('builds mirror, matte, and wireframe sky dome in meters', () => {
    const helpers = createSkyScenePreviewLookHelpers();
    expect(helpers.root.userData.editorOnly).toBe(true);
    expect(helpers.root.userData.bbSkySceneLookHelpers).toBe(true);
    expect(helpers.mirror.userData.pickable).toBe(false);
    expect(helpers.matte.userData.editorOnly).toBe(true);
    expect(helpers.skyWire.material.wireframe).toBe(true);
    expect(helpers.skyWire.geometry.parameters.radius).toBe(SKY_SCENE_WIRE_DOME_RADIUS_M);
    expect(helpers.mirror.geometry.parameters.radius).toBe(SKY_SCENE_LOOK_SPHERE_RADIUS_M);
    expect(helpers.skyWire.geometry.parameters.radius).toBe(80);
    expect(helpers.mirror.geometry.parameters.radius).toBe(0.7);
    expect(helpers.mirror.material.metalness).toBe(1);
    expect(helpers.matte.material.metalness).toBe(0);
    expect(helpers.mirror.position.y).toBe(SKY_SCENE_LOOK_SPHERE_RADIUS_M);
    expect(helpers.matte.position.y).toBe(SKY_SCENE_LOOK_SPHERE_RADIUS_M);
    helpers.dispose();
  });

  it('attaches under a scene and dispose removes the root', () => {
    const helpers = createSkyScenePreviewLookHelpers();
    const scene = {
      add: vi.fn((obj) => {
        obj.parent = scene;
      }),
    };
    attachSkyScenePreviewLookHelpers(scene, helpers);
    expect(scene.add).toHaveBeenCalledWith(helpers.root);
    expect(helpers.root.parent).toBe(scene);
    helpers.root.removeFromParent = vi.fn(() => {
      helpers.root.parent = null;
    });
    helpers.dispose();
    expect(helpers.root.removeFromParent).toHaveBeenCalled();
  });

  it('widens camera far for the 80 m wire dome', () => {
    const cam = { near: 0.05, far: 500, updateProjectionMatrix: vi.fn() };
    applySkyScenePreviewClipPlanes(cam);
    expect(cam.far).toBe(SKY_SCENE_PREVIEW_CAMERA_FAR_M);
    expect(cam.far).toBe(250);
    expect(cam.updateProjectionMatrix).toHaveBeenCalled();
  });
});
