import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RectAreaLightHelper } from 'three/addons/helpers/RectAreaLightHelper.js';
import { Lensflare, LensflareElement } from './three/Lensflare.js';
import { toMeters } from '../core/units.js';
import { stampDirectionalShadowAuthored } from './directionalShadowFit.js';
import {
  normalizeLightFields,
  activeLensflareElements,
  applyLensflareSpread,
  lensflareElementBrightness,
} from '../components/LightComponent.js';
import { loadTexture, assetUrl } from './materialFactory.js';
import { markOwnedGpuResource, isSharedGpuResource } from './gpuResources.js';

function disposeOwnedTexture(tex) {
  if (!tex?.dispose || isSharedGpuResource(tex)) return;
  tex.dispose();
}

let rectAreaUniformsReady = false;

/** Call once before any RectAreaLight is added to a WebGL scene. */
export function ensureRectAreaLightUniforms() {
  if (rectAreaUniformsReady) return;
  RectAreaLightUniformsLib.init();
  rectAreaUniformsReady = true;
}

/**
 * Build a Three.js light graph from a LightComponent.
 * Returns { root, light, target, lensflare, helper, dispose }.
 *
 * @param {object} comp LightComponent-like
 * @param {{
 *   resolveTextureUrl?: (id: string) => string|null,
 *   getLensflareDefinition?: (id: string) => Promise<object|null>|object|null,
 *   maxAnisotropy?: number,
 *   loadTexture?: typeof loadTexture,
 *   maxShadowMapSize?: number,
 * }} [options]
 */
export async function createThreeLightFromComponent(comp, options = {}) {
  const def = normalizeLightFields(comp);
  const color = new THREE.Color(def.color || '#ffffff');
  let light;
  let root;
  let helper = null;

  if (def.lightType === 'directional') {
    light = new THREE.DirectionalLight(color, def.intensity);
    light.position.set(0, 0, 0);
    light.target.position.set(0, -1, 0);
  } else if (def.lightType === 'ambient') {
    light = new THREE.AmbientLight(color, def.intensity);
  } else if (def.lightType === 'hemisphere') {
    light = new THREE.HemisphereLight(
      color,
      new THREE.Color(def.groundColor || '#444444'),
      def.intensity,
    );
  } else if (def.lightType === 'rectArea') {
    ensureRectAreaLightUniforms();
    light = new THREE.RectAreaLight(
      color,
      def.intensity,
      toMeters(def.width),
      toMeters(def.height),
    );
    // RectArea emits along local -Z in Three.js; rotate so actor -Y aim matches legacy spot/dir feel.
    light.rotation.x = -Math.PI / 2;
  } else if (def.lightType === 'spot') {
    const rangeMeters = toMeters(def.range ?? 1000);
    light = new THREE.SpotLight(
      color,
      resolveIntensity(def),
      rangeMeters,
      THREE.MathUtils.degToRad(def.spotAngle ?? 45),
      def.spotPenumbra ?? 0.25,
      def.decay ?? 2,
    );
    light.position.set(0, 0, 0);
    light.target.position.set(0, -1, 0);
  } else {
    const rangeMeters = toMeters(def.range ?? 1000);
    light = new THREE.PointLight(color, resolveIntensity(def), rangeMeters, def.decay ?? 2);
  }

  applyShadowSettings(light, def, options.maxShadowMapSize);

  const loadTex = options.loadTexture || loadTexture;

  if (def.lightType === 'spot' && def.spotMapId && typeof options.resolveTextureUrl === 'function') {
    const url = options.resolveTextureUrl(def.spotMapId);
    if (url) {
      const tex = await loadTex(url);
      if (tex) {
        const clone = markOwnedGpuResource(tex.clone());
        clone.colorSpace = THREE.SRGBColorSpace;
        clone.needsUpdate = true;
        if (options.maxAnisotropy) clone.anisotropy = options.maxAnisotropy;
        light.map = clone;
      }
    }
  }

  let lensflare = null;
  if (def.lensflareEnabled) {
    const resolved = await resolveLensflareElements(def, options);
    if (resolved.elements?.length) {
      lensflare = await createLensflareObject(resolved.elements, {
        ...options,
        loadTexture: loadTex,
        spread: resolved.spread,
      });
      if (lensflare) {
        light.add(lensflare);
      }
    }
  }

  if (light.target) {
    root = new THREE.Group();
    root.add(light);
    root.add(light.target);
    light.target.position.set(0, -1, 0);
  } else {
    root = light;
  }

  if (def.showHelper) {
    helper = createNativeLightHelper(light, def);
    if (helper) {
      helper.userData.editorOnly = true;
      helper.userData.bbLightHelper = true;
      if (root.isGroup) root.add(helper);
      else {
        const wrap = new THREE.Group();
        wrap.add(light);
        wrap.add(helper);
        root = wrap;
      }
    }
  }

  const dispose = () => {
    if (light?.map) {
      disposeOwnedTexture(light.map);
      light.map = null;
    }
    // Point/spot/dir shadow maps allocate WebGL(Cube)RenderTarget + depthTexture
    // (+2 textures per point light). Must free on teardown or Play/Stop leaks.
    if (light?.shadow) {
      try { light.shadow.dispose?.(); } catch { /* ignore */ }
      light.shadow.map = null;
      light.shadow.mapPass = null;
    }
    if (lensflare) {
      disposeLensflare(lensflare);
    }
    if (helper) {
      helper.traverse?.((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
          else obj.material.dispose?.();
        }
      });
      helper.dispose?.();
    }
  };

  root.userData.bbLightRoot = true;
  root.userData.bbLightType = def.lightType;
  light.userData.bbLightType = def.lightType;

  return { root, light, target: light.target || null, lensflare, helper, dispose };
}

function resolveIntensity(def) {
  if (def.power != null && Number.isFinite(Number(def.power)) && Number(def.power) > 0) {
    // PhysicallyCorrectLights-style: power (lm) → intensity (cd) for point/spot.
    return Number(def.power) / (4 * Math.PI);
  }
  return def.intensity ?? 1;
}

/**
 * Prefer baked `lensflareElements` (editor Apply / Details bake). When a light only
 * stores `lensflareAssetId`, resolve the library definition via the asset resolver.
 */
async function resolveLensflareElements(def, options = {}) {
  const baked = Array.isArray(def.lensflareElements) ? def.lensflareElements : [];
  if (baked.length) {
    return { elements: baked, spread: def.lensflareSpread };
  }
  const assetId = def.lensflareAssetId;
  if (!assetId || typeof options.getLensflareDefinition !== 'function') {
    return { elements: baked, spread: def.lensflareSpread };
  }
  try {
    const assetDef = await options.getLensflareDefinition(assetId);
    const elements = Array.isArray(assetDef?.elements) ? assetDef.elements : [];
    if (!elements.length) return { elements: baked, spread: def.lensflareSpread };
    const spread = assetDef.spread != null ? assetDef.spread : def.lensflareSpread;
    return { elements, spread };
  } catch {
    return { elements: baked, spread: def.lensflareSpread };
  }
}

/**
 * Re-clamp an existing light's shadow map to a quality cap without rebuilding the light.
 * The authored size is kept on the light so raising the cap restores it.
 * @returns {boolean} true when the size changed (the old shadow map was released)
 */
export function applyShadowMapCap(light, cap) {
  const authored = light?.userData?.bbShadowMapSizeAuthored;
  if (!light?.shadow || !Number.isFinite(authored)) return false;
  const size = Number.isFinite(cap) ? Math.min(authored, Math.max(1, cap)) : authored;
  if (light.shadow.mapSize.x === size && light.shadow.mapSize.y === size) return false;
  light.shadow.mapSize.set(size, size);
  // Three allocates the map lazily from mapSize, so drop the old one.
  light.shadow.map?.dispose?.();
  light.shadow.map = null;
  return true;
}

function applyShadowSettings(light, def, maxShadowMapSize) {
  const canShadow = light.isDirectionalLight || light.isSpotLight || light.isPointLight;
  if (!canShadow) return;
  light.castShadow = Boolean(def.castShadow);
  if (!light.castShadow || !light.shadow) return;

  const mapSize = Math.max(256, Number(def.shadowMapSize) || 1024);
  // Remember what the level authored: quality presets clamp the live size, never the data.
  light.userData.bbShadowMapSizeAuthored = mapSize;
  const live = Number.isFinite(maxShadowMapSize) ? Math.min(mapSize, Math.max(1, maxShadowMapSize)) : mapSize;
  light.shadow.mapSize.set(live, live);
  light.shadow.bias = Number(def.shadowBias);
  light.shadow.normalBias = Number(def.shadowNormalBias);
  light.shadow.radius = Number(def.shadowRadius);
  if ('blurSamples' in light.shadow) {
    light.shadow.blurSamples = Number(def.shadowBlurSamples) || 8;
  }

  if (light.isDirectionalLight) {
    const extent = Math.max(0.5, Number(def.shadowCameraSize) || 20);
    light.shadow.camera.left = -extent;
    light.shadow.camera.right = extent;
    light.shadow.camera.top = extent;
    light.shadow.camera.bottom = -extent;
    light.shadow.camera.near = Math.max(0.01, Number(def.shadowCameraNear) || 0.5);
    light.shadow.camera.far = Math.max(light.shadow.camera.near + 0.1, Number(def.shadowCameraFar) || 80);
    light.shadow.camera.updateProjectionMatrix();
    stampDirectionalShadowAuthored(light, {
      near: light.shadow.camera.near,
      far: light.shadow.camera.far,
      size: extent,
    });
  } else if (light.isSpotLight || light.isPointLight) {
    const rangeMeters = toMeters(def.range ?? 1000);
    light.shadow.camera.near = Math.max(0.01, Number(def.shadowCameraNear) || 0.2);
    const farAuthored = Number(def.shadowCameraFar);
    // Preserve legacy behavior: far tracks range unless author raises it.
    light.shadow.camera.far = Math.max(
      light.shadow.camera.near + 0.1,
      Number.isFinite(farAuthored) && farAuthored > 0 ? farAuthored : Math.max(rangeMeters, 1),
    );
    light.shadow.camera.updateProjectionMatrix();
  }
}

async function createLensflareObject(elements, options = {}) {
  const list = activeLensflareElements(elements);
  if (!list.length) return null;
  const flare = new Lensflare();
  flare.userData.bbLensflare = true;
  // Never participate in editor picks (host mesh has no actorId — would null selection).
  flare.userData.pickable = false;
  flare.raycast = () => {};
  // Perspective-only — SceneView hides these for orthographic panes.
  flare.userData.hideInOrtho = true;
  // three's Lensflare defaults to renderOrder Infinity, which draws over the editor light icons
  // (renderOrder 1000). 900 keeps the glow above the selection overlays (8–11) as before.
  flare.renderOrder = 900;
  // three@0.187 keeps LensflareElement[] in a closure — not `flare.elements`.
  // Track owned textures ourselves for emptiness checks and dispose.
  /** @type {{ texture: THREE.Texture }[]} */
  const owned = [];

  const loadTex = options.loadTexture || loadTexture;
  const spread = Number.isFinite(Number(options.spread)) ? Math.max(0, Number(options.spread)) : 1;

  for (const el of list) {
    if (!el.textureAssetId || typeof options.resolveTextureUrl !== 'function') continue;
    const url = options.resolveTextureUrl(el.textureAssetId);
    if (!url) continue;
    const tex = await loadTex(url);
    if (!tex) continue;
    const clone = markOwnedGpuResource(tex.clone());
    clone.colorSpace = THREE.SRGBColorSpace;
    clone.needsUpdate = true;
    // Three.js LensflareElement has no opacity — apply opacity × falloff via color scale.
    const color = new THREE.Color(el.color || '#ffffff')
      .multiplyScalar(lensflareElementBrightness(el));
    // Authored sizes of 300–400px read as floating discs / rings across the frame.
    const sizePx = Math.min(220, Math.max(8, Number(el.size) || 64));
    flare.addElement(new LensflareElement(
      clone,
      sizePx,
      applyLensflareSpread(el.distance, spread),
      color,
    ));
    owned.push({ texture: clone });
  }

  if (!owned.length) {
    flare.dispose?.();
    return null;
  }
  flare.userData.bbLensflareOwned = owned;
  return flare;
}

function disposeLensflare(flare) {
  if (!flare) return;
  const owned = flare.userData?.bbLensflareOwned || [];
  for (const el of owned) {
    disposeOwnedTexture(el.texture);
  }
  flare.userData.bbLensflareOwned = null;
  flare.dispose?.();
}

function createNativeLightHelper(light, def) {
  try {
    if (light.isDirectionalLight) {
      return new THREE.DirectionalLightHelper(light, 0.5);
    }
    if (light.isSpotLight) {
      return new THREE.SpotLightHelper(light);
    }
    if (light.isPointLight) {
      return new THREE.PointLightHelper(light, 0.25);
    }
    if (light.isHemisphereLight) {
      return new THREE.HemisphereLightHelper(light, 0.4);
    }
    if (light.isRectAreaLight) {
      return new RectAreaLightHelper(light);
    }
  } catch {
    return null;
  }
  void def;
  return null;
}

/**
 * Aim light.target at a world-space point expressed in the light root's parent space.
 * When targetActorId is unset, restores local (0,-1,0).
 */
export function updateLightTargetAim(light, root, worldPointLocalToParent) {
  if (!light?.target || !root) return;
  if (!worldPointLocalToParent) {
    light.target.position.set(0, -1, 0);
  } else {
    // worldPointLocalToParent is already in the same space as root.parent
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const local = worldPointLocalToParent.clone().applyMatrix4(inv);
    light.target.position.copy(local);
  }
  light.target.updateMatrixWorld(true);
}

/**
 * Toggle lensflare visibility for orthographic panes.
 * Call from SceneView when applying per-pane camera state.
 */
export function setLensflarePerspectiveVisible(root, visible) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.userData?.bbLensflare || obj.userData?.hideInOrtho) {
      obj.visible = visible;
    }
  });
}

export function isRectAreaUniformsReady() {
  return rectAreaUniformsReady;
}

/** Test helper — reset init flag between isolated tests. */
export function __resetRectAreaUniformsForTests() {
  rectAreaUniformsReady = false;
}

export { assetUrl };
