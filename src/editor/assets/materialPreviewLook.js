/**
 * The one studio look shared by every material preview (the live Material Editor preview and
 * the baked Asset Viewer thumbnails). Both used to repeat the tone mapping, exposure and studio
 * intensity literals, so a change to one drifted from the other.
 *
 * This is a preview look, not the level look: levels take tone mapping and exposure from
 * World Settings -> Renderer, so a preview is intentionally a touch brighter than a level.
 */
import * as THREE from 'three';
import { installStudioEnvironment } from '../../runtime/studioEnvironment.js';

export const MATERIAL_PREVIEW_LOOK = Object.freeze({
  toneMapping: THREE.ACESFilmicToneMapping,
  exposure: 1.12,
  studioIntensity: 0.85,
  backgroundHex: 0x12161d,
});

/**
 * Apply the shared preview look to a renderer + scene.
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @returns {{ dispose?: () => void } | null} the studio environment handle (dispose with the preview)
 */
export function applyMaterialPreviewLook(renderer, scene) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = MATERIAL_PREVIEW_LOOK.toneMapping;
  renderer.toneMappingExposure = MATERIAL_PREVIEW_LOOK.exposure;
  scene.background = new THREE.Color(MATERIAL_PREVIEW_LOOK.backgroundHex);
  return installStudioEnvironment(renderer, scene, {
    intensity: MATERIAL_PREVIEW_LOOK.studioIntensity,
  });
}
