import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  bindVolumetricSunUniforms,
  resolveVolumetricSunLight,
} from '../runtime/atmosphere/volumetricSun.js';
import { AtmosphereController } from '../runtime/atmosphere/AtmosphereController.js';

function directional({
  castShadow = true,
  visible = true,
  name = 'sun',
} = {}) {
  const light = new THREE.DirectionalLight(0xfff4d6, 1.2);
  light.castShadow = castShadow;
  light.visible = visible;
  light.name = name;
  light.position.set(4, 8, 2);
  light.target.position.set(0, 0, 0);
  return light;
}

function stubMaterial() {
  return {
    defines: { BB_VOLUMETRIC_SHADOW_PCF: 1 },
    needsUpdate: false,
    uniforms: {
      uUseShadow: { value: 0 },
      uShadowMap: { value: null },
      uShadowMatrix: { value: new THREE.Matrix4() },
      uShadowBias: { value: 0 },
      uShadowMapSize: { value: new THREE.Vector2() },
      uSunDir: { value: new THREE.Vector3() },
      uSunColor: { value: new THREE.Color() },
      uSunIntensity: { value: 0 },
    },
  };
}

describe('volumetric light shafts', () => {
  it('prefers the God Rays directional when that light casts shadows', () => {
    const scene = new THREE.Scene();
    const fill = directional({ name: 'editFill' });
    const other = directional({ name: 'otherSun' });
    const preferred = directional({ name: 'godRaysSun' });
    scene.add(fill, other, preferred, preferred.target, other.target, fill.target);
    const actorMeshes = new Map([
      ['sun_god', { group: preferred }],
    ]);
    const resolved = resolveVolumetricSunLight({
      scene,
      world: { postProcessing: { effects: { godRays: { lightActorId: 'sun_god' } } } },
      actorMeshes,
      excludeLights: [fill],
    });
    expect(resolved).toBe(preferred);
  });

  it('falls back to the first shadow-casting directional and skips editor fills', () => {
    const scene = new THREE.Scene();
    const fill = directional({ name: 'editFill' });
    const noShadow = directional({ castShadow: false, name: 'noShadow' });
    const sun = directional({ name: 'sun' });
    scene.add(fill, noShadow, sun, fill.target, noShadow.target, sun.target);
    expect(resolveVolumetricSunLight({
      scene,
      excludeLights: [fill],
    })).toBe(sun);
  });

  it('leaves shafts unbound when the shadow map is missing or VSM is on', () => {
    const material = stubMaterial();
    const light = directional();
    light.shadow.matrix.identity();
    expect(bindVolumetricSunUniforms(material, light, { shadowMapEnabled: true, shadowMapType: 1 })).toBe(false);
    expect(material.uniforms.uUseShadow.value).toBe(0);

    const depth = new THREE.DepthTexture(8, 8);
    light.shadow.map = { depthTexture: depth, width: 8 };
    expect(bindVolumetricSunUniforms(material, light, { shadowMapEnabled: true, shadowMapType: 3 })).toBe(false);
    expect(material.uniforms.uUseShadow.value).toBe(0);
  });

  it('binds the sun shadow map and switches the PCF sampler define', () => {
    const material = stubMaterial();
    const light = directional();
    light.shadow.bias = -0.0002;
    light.shadow.mapSize.set(1024, 1024);
    const depth = new THREE.DepthTexture(1024, 1024);
    light.shadow.map = { depthTexture: depth, width: 1024 };
    light.shadow.matrix.makeTranslation(0.5, 0.5, 0.5);
    light.updateMatrixWorld(true);
    light.target.updateMatrixWorld(true);

    expect(bindVolumetricSunUniforms(material, light, { shadowMapEnabled: true, shadowMapType: 1 })).toBe(true);
    expect(material.uniforms.uUseShadow.value).toBe(1);
    expect(material.uniforms.uShadowMap.value).toBe(depth);
    expect(material.defines.BB_VOLUMETRIC_SHADOW_PCF).toBe(1);
    expect(material.uniforms.uSunIntensity.value).toBe(1.2);
    expect(material.uniforms.uSunDir.value.y).toBeLessThan(0);

    expect(bindVolumetricSunUniforms(material, light, { shadowMapEnabled: true, shadowMapType: 0 })).toBe(true);
    expect(material.defines.BB_VOLUMETRIC_SHADOW_PCF).toBe(0);
    expect(material.needsUpdate).toBe(true);
  });

  it('dithers the shaft march and keeps unlit volumetric fog undithered', () => {
    const scene = new THREE.Scene();
    const atmosphere = new AtmosphereController({ scene });
    const shader = atmosphere._volumeMat.fragmentShader;
    expect(shader).toContain('if (uLightShafts > 0.5)');
    expect(shader).toContain('shaftVisibility');
    expect(shader).toContain('52.9829189');
    atmosphere.applyFogSettings({ type: 'linear', volumetric: true, volumetricLight: true });
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    atmosphere.update(cam, 0.016);
    expect(atmosphere._volumeMat.uniforms.uUseShadow.value).toBe(0);
    atmosphere.dispose();
  });

  it('places the volume at a parented Play camera world position', () => {
    const scene = new THREE.Scene();
    const atmosphere = new AtmosphereController({ scene });
    atmosphere.applyFogSettings({ type: 'linear', volumetric: true, volumetricLight: true });
    const pawn = new THREE.Object3D();
    pawn.position.set(-23.5, 1, 27);
    scene.add(pawn);
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    cam.position.set(0, 0.8, 0);
    pawn.add(cam);
    pawn.updateMatrixWorld(true);
    atmosphere.update(cam, 0.016);
    expect(atmosphere._volumeMesh.position.x).toBeCloseTo(-23.5);
    expect(atmosphere._volumeMesh.position.y).toBeCloseTo(1.8);
    expect(atmosphere._volumeMesh.position.z).toBeCloseTo(27);
    expect(atmosphere._volumeMat.uniforms.uCameraPos.value.x).toBeCloseTo(-23.5);
    expect(atmosphere._volumeMat.uniforms.uCameraPos.value.z).toBeCloseTo(27);
    atmosphere.dispose();
  });
});
