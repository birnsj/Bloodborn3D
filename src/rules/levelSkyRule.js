/**
 * The level's sky choice (pure data, no React or Three.js), shared by the sky scene
 * and sky cloud rules so both always follow the same Skybox, yaw and offset.
 */

import { activeSkyboxAssetId } from './skyboxActorRule.js';

/** The Skybox actor's asset first, then the level's `scene.skyboxAssetId`, else null. */
export function levelSkyboxId(world) {
  return activeSkyboxAssetId(world) || world?.scene?.skyboxAssetId || null;
}

/** This level's Skybox yaw in degrees and Objects offset in editor units. Bad values are 0. */
export function levelSkyTurn(world) {
  const levelRotation = Number(world?.scene?.skyboxRotation);
  const offset = Number(world?.scene?.skyboxOffset);
  return {
    levelRotation: Number.isFinite(levelRotation) ? levelRotation : 0,
    offset: Number.isFinite(offset) ? offset : 0,
  };
}
