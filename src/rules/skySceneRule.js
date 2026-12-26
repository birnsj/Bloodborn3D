/**
 * Sky scene rules (pure data, no React or Three.js).
 *
 * A Skybox asset may name a sky scene level (`skySceneLevel`). That level is drawn
 * behind the level's own geometry. Which Skybox applies follows the same precedence as
 * the sky itself: the Skybox actor's asset first, then the level's `scene.skyboxAssetId`.
 */

import { activeSkyboxAssetId } from './skyboxActorRule.js';
import { normalizeSkyboxLighting, normalizeSkySceneLevel } from '../skybox/SkyboxDefinition.js';

/** Public URL folder for sky scene level files (kept out of the Levels list). */
export const SKY_SCENE_URL_FOLDER = '/assets/Engine%20Content/Skyboxes/';

/** URL of a sky scene level file. Callers must pass a name already checked by `normalizeSkySceneLevel`. */
export function skySceneLevelUrl(levelName) {
  return `${SKY_SCENE_URL_FOLDER}${encodeURIComponent(levelName)}.json`;
}

/**
 * The sky scene this level should draw, or null when none applies.
 * `resolveSkyboxDefinition(id)` returns the Skybox asset definition or null.
 * Returns `{ levelName, parallaxScale, lighting, rotation, levelRotation, offset }`.
 * `lighting` is the Skybox's lights when `skySceneUseLighting` is on, otherwise null
 * (the sky scene keeps its own lights). `levelRotation` is this level's Skybox yaw
 * in degrees. `offset` is this level's Skybox vertical offset in editor units.
 */
export function activeSkySceneTarget(world, resolveSkyboxDefinition) {
  const skyboxId = activeSkyboxAssetId(world) || world?.scene?.skyboxAssetId || null;
  if (!skyboxId) return null;
  const def = resolveSkyboxDefinition?.(skyboxId) || null;
  const levelName = normalizeSkySceneLevel(def?.skySceneLevel);
  if (!levelName) return null;
  const parallax = Number(def.parallaxScale);
  const rotation = Number(def.rotation);
  const levelRotation = Number(world?.scene?.skyboxRotation);
  const offset = Number(world?.scene?.skyboxOffset);
  return {
    levelName,
    parallaxScale: Number.isFinite(parallax) ? parallax : 0,
    lighting: def.skySceneUseLighting === true ? normalizeSkyboxLighting(def.lighting) : null,
    rotation: Number.isFinite(rotation) ? rotation : 0,
    levelRotation: Number.isFinite(levelRotation) ? levelRotation : 0,
    offset: Number.isFinite(offset) ? offset : 0,
  };
}
