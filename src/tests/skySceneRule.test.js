import { describe, expect, it } from 'vitest';
import { activeSkySceneTarget, skySceneLevelUrl } from '../rules/skySceneRule.js';

const skyboxes = {
  sky_ring: { id: 'sky_ring', skySceneLevel: 'test-sky-ring', parallaxScale: 0.25 },
  sky_plain: { id: 'sky_plain', skySceneLevel: null, parallaxScale: 0 },
  sky_lit: {
    id: 'sky_lit',
    skySceneLevel: 'test-sky-ring',
    parallaxScale: 0,
    rotation: 90,
    skySceneUseLighting: true,
    lighting: { keyColor: '#ffeecc', keyIntensity: 2, keyDirection: [0.5, 0.8, 0.5], fillIntensity: 0.4, rimIntensity: 0.2, ambientColor: '#ffffff', ambientIntensity: 0.3 },
  },
};
const resolve = (id) => skyboxes[id] || null;

function worldWith({ worldSkybox = null, actorSkybox = null, skyboxRotation = 0, skyboxOffset = 0 } = {}) {
  const actors = [];
  if (actorSkybox) {
    actors.push({
      getComponent: (type) => (type === 'Environment'
        ? { envType: 'skybox', skyboxAssetId: actorSkybox }
        : null),
    });
  }
  return { scene: { skyboxAssetId: worldSkybox, skyboxRotation, skyboxOffset }, actors };
}

describe('sky scene rule', () => {
  it('builds the public URL of a sky scene level file', () => {
    expect(skySceneLevelUrl('test-sky-ring')).toBe('/assets/Engine%20Content/Skyboxes/test-sky-ring.json');
  });

  it('uses the Skybox actor asset before the World Settings Skybox', () => {
    const world = worldWith({ worldSkybox: 'sky_plain', actorSkybox: 'sky_ring' });
    expect(activeSkySceneTarget(world, resolve)).toEqual({
      levelName: 'test-sky-ring', parallaxScale: 0.25, lighting: null, rotation: 0, levelRotation: 0, offset: 0,
    });
  });

  it('falls back to the World Settings Skybox when no actor sets one', () => {
    const world = worldWith({ worldSkybox: 'sky_ring' });
    expect(activeSkySceneTarget(world, resolve)).toEqual({
      levelName: 'test-sky-ring', parallaxScale: 0.25, lighting: null, rotation: 0, levelRotation: 0, offset: 0,
    });
  });

  it('passes this level Skybox rotation and offset with the sky scene', () => {
    const world = worldWith({ worldSkybox: 'sky_ring', skyboxRotation: 25, skyboxOffset: 8 });
    expect(activeSkySceneTarget(world, resolve)).toMatchObject({ levelRotation: 25, offset: 8 });
  });

  it('passes the Skybox lighting and rotation only when the sky scene opts in', () => {
    const target = activeSkySceneTarget(worldWith({ worldSkybox: 'sky_lit' }), resolve);
    expect(target.rotation).toBe(90);
    expect(target.lighting.keyIntensity).toBe(2);
    expect(target.lighting.keyColor).toBe('#ffeecc');
    expect(activeSkySceneTarget(worldWith({ worldSkybox: 'sky_ring' }), resolve).lighting).toBeNull();
  });

  it('returns null when the active Skybox has no sky scene level', () => {
    expect(activeSkySceneTarget(worldWith({ worldSkybox: 'sky_plain' }), resolve)).toBeNull();
  });

  it('returns null when there is no Skybox or the asset is missing', () => {
    expect(activeSkySceneTarget(worldWith(), resolve)).toBeNull();
    expect(activeSkySceneTarget(worldWith({ worldSkybox: 'sky_missing' }), resolve)).toBeNull();
    expect(activeSkySceneTarget(null, resolve)).toBeNull();
  });

  it('refuses an unsafe level name instead of building a URL from it', () => {
    const bad = { sky_bad: { id: 'sky_bad', skySceneLevel: '../secret', parallaxScale: 0 } };
    expect(activeSkySceneTarget(worldWith({ worldSkybox: 'sky_bad' }), (id) => bad[id])).toBeNull();
  });

  it('defaults a missing parallax to 0', () => {
    const noParallax = { sky_np: { id: 'sky_np', skySceneLevel: 'test-sky-ring' } };
    const target = activeSkySceneTarget(worldWith({ worldSkybox: 'sky_np' }), (id) => noParallax[id]);
    expect(target.parallaxScale).toBe(0);
  });
});
