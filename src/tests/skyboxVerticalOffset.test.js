import { describe, expect, it } from 'vitest';
import {
  SKYBOX_OFFSET_EU_PER_V,
  SKYBOX_OFFSET_V_LIMIT,
  skyboxOffsetVShift,
} from '../runtime/skyboxVerticalOffset.js';
import { worldSceneWithSkybox } from '../skybox/skyboxWorldScene.js';
import { normalizeWorldScene } from '../core/World.js';
import { createSkyboxDefinition } from '../skybox/SkyboxDefinition.js';

describe('skybox vertical offset', () => {
  it('maps editor-unit Offset to a panorama shift and leaves yaw-only rotation', () => {
    expect(skyboxOffsetVShift(0)).toBe(0);
    expect(skyboxOffsetVShift(SKYBOX_OFFSET_EU_PER_V / 4)).toBeCloseTo(-0.25);
    expect(skyboxOffsetVShift(-SKYBOX_OFFSET_EU_PER_V / 4)).toBeCloseTo(0.25);
    expect(skyboxOffsetVShift(20000)).toBe(-SKYBOX_OFFSET_V_LIMIT);
    expect(skyboxOffsetVShift(-20000)).toBe(SKYBOX_OFFSET_V_LIMIT);

    const scene = normalizeWorldScene({
      skyboxAssetId: 'sky_w',
      skyboxRotation: 15,
      skyboxOffset: 400,
    });
    const applied = worldSceneWithSkybox(scene, createSkyboxDefinition({
      id: 'sky_w', imageAssetId: 'tex_hdr', rotation: 10,
    }));
    expect(applied.backgroundRotation).toEqual({ x: 0, y: 25, z: 0 });
    expect(applied.environmentRotation).toEqual({ x: 0, y: 25, z: 0 });
    expect(applied.skyboxOffset).toBe(400);
  });
});
