/**
 * Sky Box for the editor previews (Characters, Animation, Materials, Meshy,
 * Asset Viewer, Skybox editor).
 *
 * A sky is a Skybox object (src/skybox/SkyboxDefinition.js): an optional HDR/EXR
 * image drawn as the backdrop and used for reflections, a flat fallback colour,
 * and the lights that go with it. The editor publishes the project's Skybox
 * assets with `setPreviewSkyLibrary`; ids that are not in the library fall back
 * to the flat built-in presets so previews still work with an empty registry.
 */
import * as THREE from 'three';
import { BUILTIN_SKYBOXES, normalizeSkyboxDefinition } from '../skybox/SkyboxDefinition.js';
import {
  buildPmremFromEquirect,
  disposePmremTarget,
  loadEnvironmentEquirect,
} from './environmentMapCache.js';
import { ownTextureCopy } from './gpuResources.js';
import { SkyboxOffsetBaker } from './skyboxVerticalOffset.js';

const KEY_DISTANCE = 6;

const BUILTIN_BY_ID = new Map(BUILTIN_SKYBOXES.map((s) => [s.id, s]));
const BUILTIN_LIST = Object.freeze(BUILTIN_SKYBOXES.map((s) => ({ id: s.id, label: s.name })));

/** @type {Map<string, object>} */
let libraryById = new Map();
/** Stable array for useSyncExternalStore; replaced only when the library changes. */
let skyList = BUILTIN_LIST;
let resolveImageUrl = () => null;
const listeners = new Set();

/**
 * Publish the project's Skybox objects.
 * @param {object[]} definitions normalized SkyboxDefinition objects
 * @param {(imageAssetId: string) => string|null} resolveUrl HDR/EXR asset id → URL
 */
export function setPreviewSkyLibrary(definitions, resolveUrl = () => null) {
  const list = Array.isArray(definitions) ? definitions : [];
  libraryById = new Map(list.map((d) => [d.id, d]));
  skyList = list.length
    ? Object.freeze(list.map((d) => ({ id: d.id, label: d.name })))
    : BUILTIN_LIST;
  resolveImageUrl = typeof resolveUrl === 'function' ? resolveUrl : () => null;
  for (const listener of listeners) {
    try { listener(); } catch { /* ignore */ }
  }
}

export function subscribePreviewSkyLibrary(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `[{ id, label }]` for the Sky Box picker (project Skyboxes, else the flat presets). */
export function getPreviewSkyList() {
  return skyList;
}

/**
 * Picker thumbnail source for one sky: the environment image URL when the
 * sky has one, otherwise the flat backdrop colour. Null when the id is unknown.
 */
export function resolvePreviewSkyThumb(skyId) {
  const def = resolvePreviewSky(skyId);
  if (!def) return null;
  const url = def.imageAssetId ? resolveImageUrl(def.imageAssetId) : null;
  return {
    url: url || null,
    color: def.backgroundColor || '#6b6f76',
  };
}

/** Skybox definition for an id: project library first, then the flat built-ins. */
export function resolvePreviewSky(skyId) {
  return libraryById.get(skyId) || BUILTIN_BY_ID.get(skyId) || null;
}

/** Turns the background and environment to `degrees` around the vertical axis. */
export function setPreviewSkyRotation(scene, degrees) {
  const radians = (Number(degrees) || 0) * (Math.PI / 180);
  scene.backgroundRotation.y = radians;
  scene.environmentRotation.y = radians;
}

/**
 * Applies a Skybox definition to a scene. Returns a handle:
 *  - `lighting`  the lights to place (see applySkyLights)
 *  - `rotated(userDeg)`  the Rotate slider plus the sky's own authored rotation
 *  - `update(def)`  re-apply an edited definition without rebuilding the scene
 *  - `dispose()`  restores the scene's previous background / environment
 * The flat colour shows at once; the HDR replaces it when it has loaded.
 */
export function applySkyboxDefinition(renderer, scene, definition, resolveUrl = null) {
  const previous = {
    background: scene.background,
    environment: scene.environment,
    backgroundIntensity: scene.backgroundIntensity,
    environmentIntensity: scene.environmentIntensity,
  };
  const resolve = resolveUrl || ((id) => resolveImageUrl(id));

  let def = normalizeSkyboxDefinition(definition);
  let disposed = false;
  let loadToken = 0;
  let pmrem = null;
  let loadedImageId = null;
  /** Equirect currently shown. World sync can replace scene.background; update() puts this back. */
  let loadedEquirect = null;
  let fadedTarget = null;
  let fadeBaker = null;

  const showFlat = () => {
    scene.background = new THREE.Color(def.backgroundColor);
    scene.environment = previous.environment;
    scene.backgroundIntensity = previous.backgroundIntensity;
    scene.environmentIntensity = previous.environmentIntensity;
  };

  const releaseFaded = () => {
    fadedTarget?.texture?.dispose?.();
    fadedTarget?.dispose?.();
    fadedTarget = null;
  };

  const releaseImage = () => {
    disposePmremTarget(pmrem);
    pmrem = null;
    loadedImageId = null;
    releaseFaded();
    fadeBaker?.dispose();
    fadeBaker = null;
    if (loadedEquirect?.userData?.bbShared === false) loadedEquirect.dispose();
    loadedEquirect = null;
  };

  const showLoadedImage = () => {
    if (!loadedEquirect) return;
    // This handle's own copy of the cached HDR, so closing it frees this renderer.
    // A real renderer bakes the zenith fade; tests with no WebGL keep the unfaded copy.
    releaseFaded();
    if (!fadeBaker) fadeBaker = new SkyboxOffsetBaker();
    fadedTarget = fadeBaker.bake(renderer, loadedEquirect, 0);
    scene.background = fadedTarget?.texture || loadedEquirect;
    scene.environment = pmrem?.texture ?? previous.environment;
    scene.backgroundIntensity = def.exposure;
    scene.environmentIntensity = def.exposure;
  };

  const loadImage = () => {
    const url = def.imageAssetId ? resolve(def.imageAssetId) : null;
    const token = ++loadToken;
    if (!url) {
      releaseImage();
      showFlat();
      return;
    }
    if (loadedImageId === def.imageAssetId && loadedEquirect) {
      // World sync can replace scene.background after this sky has loaded.
      showLoadedImage();
      return;
    }
    releaseImage();
    showFlat();
    const imageAssetId = def.imageAssetId;
    loadEnvironmentEquirect(url).then((equirect) => {
      if (disposed || token !== loadToken || !equirect) return;
      const next = buildPmremFromEquirect(renderer, equirect);
      disposePmremTarget(pmrem);
      pmrem = next;
      loadedImageId = imageAssetId;
      loadedEquirect = ownTextureCopy(equirect);
      showLoadedImage();
    });
  };

  const handle = {
    definition: def,
    lighting: def.lighting,
    rotation: def.rotation,
    rotated(userDegrees) {
      return def.rotation + (Number(userDegrees) || 0);
    },
    update(nextDefinition) {
      if (disposed) return;
      def = normalizeSkyboxDefinition(nextDefinition);
      handle.definition = def;
      handle.lighting = def.lighting;
      handle.rotation = def.rotation;
      loadImage();
      if (!def.imageAssetId) scene.background = new THREE.Color(def.backgroundColor);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      loadToken += 1;
      releaseImage();
      scene.background = previous.background ?? null;
      scene.environment = previous.environment;
      scene.backgroundIntensity = previous.backgroundIntensity;
      scene.environmentIntensity = previous.environmentIntensity;
    },
  };

  loadImage();
  return handle;
}

/**
 * Applies a Sky Box by id. Returns the handle described above, or null for an
 * unknown id (the caller then keeps the original look).
 */
export function applyPreviewSky(renderer, scene, skyId) {
  const definition = resolvePreviewSky(skyId);
  if (!definition) return null;
  return applySkyboxDefinition(renderer, scene, definition);
}

/**
 * Places the lights for a sky. The key light turns with the sky rotation; pass
 * `{ moveKey: false }` when the PBR panel positions the key itself.
 */
export function applySkyLights(lights, lighting, rotationDegrees, { moveKey = true } = {}) {
  lights.ambient.color.set(lighting.ambientColor);
  lights.ambient.intensity = lighting.ambientIntensity;

  lights.key.color.set(lighting.keyColor);
  lights.key.intensity = lighting.keyIntensity;
  if (moveKey) {
    const [x, y, z] = lighting.keyDirection;
    const theta = (Number(rotationDegrees) || 0) * (Math.PI / 180);
    const rx = x * Math.cos(theta) + z * Math.sin(theta);
    const rz = -x * Math.sin(theta) + z * Math.cos(theta);
    lights.key.position.set(rx * KEY_DISTANCE, y * KEY_DISTANCE, rz * KEY_DISTANCE);
  }

  // Optional lamps: Meshy/Animation previews have fill but no rim; do not throw if omitted.
  if (lights.fill) lights.fill.intensity = lighting.fillIntensity;
  if (lights.rim) lights.rim.intensity = lighting.rimIntensity;
}
