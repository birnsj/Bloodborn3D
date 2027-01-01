/**
 * Directional Sun lookup and shadow-map bind for volumetric light shafts.
 * Prefers the God Rays light actor when that actor is a shadow-casting directional.
 */

import * as THREE from 'three';

const _lightPos = new THREE.Vector3();
const _targetPos = new THREE.Vector3();

/**
 * @param {{
 *   scene?: import('three').Scene | null,
 *   world?: { postProcessing?: { effects?: { godRays?: { lightActorId?: string | null } } } } | null,
 *   actorMeshes?: Map<string, { group?: import('three').Object3D }> | null,
 *   excludeLights?: Array<import('three').Light | null | undefined>,
 * }} options
 * @returns {import('three').DirectionalLight | null}
 */
export function resolveVolumetricSunLight({
  scene = null,
  world = null,
  actorMeshes = null,
  excludeLights = [],
} = {}) {
  const excluded = new Set(excludeLights.filter(Boolean));
  const preferredId = world?.postProcessing?.effects?.godRays?.lightActorId;
  if (preferredId && actorMeshes?.get) {
    const preferred = directionalLightIn(actorMeshes.get(preferredId)?.group);
    if (isShaftSun(preferred, excluded)) return preferred;
  }
  let fallback = null;
  scene?.traverse?.((obj) => {
    if (fallback || !isShaftSun(obj, excluded)) return;
    fallback = obj;
  });
  return fallback;
}

function directionalLightIn(root) {
  if (!root) return null;
  if (root.isDirectionalLight) return root;
  let found = null;
  root.traverse?.((obj) => {
    if (!found && obj.isDirectionalLight) found = obj;
  });
  return found;
}

function isShaftSun(light, excluded) {
  return Boolean(
    light?.isDirectionalLight
    && light.visible !== false
    && light.castShadow
    && !excluded.has(light),
  );
}

/**
 * @param {import('three').ShaderMaterial} material
 * @param {import('three').DirectionalLight | null} light
 * @param {{ shadowMapEnabled?: boolean, shadowMapType?: number }} [rendererState]
 */
export function bindVolumetricSunUniforms(material, light, rendererState = {}) {
  const uniforms = material?.uniforms;
  if (!uniforms?.uUseShadow) return false;
  const shadowMap = light?.shadow?.map;
  const depthTex = shadowMap?.depthTexture || null;
  const shadowsOn = rendererState.shadowMapEnabled !== false;
  // Basic / PCF store a depth texture. VSM uses a different map layout.
  const shadowType = rendererState.shadowMapType;
  const basic = shadowType === 0;
  const pcf = shadowType == null || shadowType === 1 || shadowType === 2;
  const ready = Boolean(
    light
    && shadowsOn
    && (basic || pcf)
    && depthTex
    && light.shadow?.matrix,
  );
  uniforms.uUseShadow.value = ready ? 1 : 0;
  if (!ready) return false;

  const wantPcf = pcf ? 1 : 0;
  if (material.defines?.BB_VOLUMETRIC_SHADOW_PCF !== wantPcf) {
    material.defines = { ...(material.defines || {}), BB_VOLUMETRIC_SHADOW_PCF: wantPcf };
    material.needsUpdate = true;
  }

  uniforms.uShadowMap.value = depthTex;
  uniforms.uShadowMatrix.value.copy(light.shadow.matrix);
  uniforms.uShadowBias.value = Number.isFinite(light.shadow.bias) ? light.shadow.bias : 0;
  const mapSize = light.shadow.mapSize?.x || shadowMap.width || 1024;
  uniforms.uShadowMapSize.value.set(mapSize, light.shadow.mapSize?.y || mapSize);

  const target = light.target;
  if (target) {
    light.updateWorldMatrix?.(true, false);
    target.updateWorldMatrix?.(true, false);
    _lightPos.setFromMatrixPosition(light.matrixWorld);
    _targetPos.setFromMatrixPosition(target.matrixWorld);
    uniforms.uSunDir.value.copy(_targetPos).sub(_lightPos);
    if (uniforms.uSunDir.value.lengthSq() > 1e-10) uniforms.uSunDir.value.normalize();
  }
  uniforms.uSunColor.value.copy(light.color);
  const intensity = Number(light.intensity);
  uniforms.uSunIntensity.value = Number.isFinite(intensity) ? Math.max(0, intensity) : 1;
  return true;
}
