/**
 * Sky cloud rules (pure data, no React or Three.js).
 *
 * A Skybox asset may name a cloud texture. Those clouds draw behind the level,
 * after the sky image and before sky-scene buildings. Which Skybox applies follows
 * the same precedence as the sky itself: the Skybox actor's asset first, then
 * the level's `scene.skyboxAssetId`.
 */

import { activeSkyboxAssetId } from './skyboxActorRule.js';
import { normalizeSkyboxDefinition } from '../skybox/SkyboxDefinition.js';

/**
 * The cloud layer this level should draw, or null when none applies.
 * Returns `{ textureAssetId, opacity, scrollSpeed, rotation, levelRotation, offset }`.
 */
export function activeSkyCloudTarget(world, resolveSkyboxDefinition) {
  const skyboxId = activeSkyboxAssetId(world) || world?.scene?.skyboxAssetId || null;
  if (!skyboxId) return null;
  const raw = resolveSkyboxDefinition?.(skyboxId) || null;
  if (!raw) return null;
  const def = normalizeSkyboxDefinition(raw);
  if (!def.cloudTextureAssetId) return null;
  const levelRotation = Number(world?.scene?.skyboxRotation);
  const offset = Number(world?.scene?.skyboxOffset);
  return {
    textureAssetId: def.cloudTextureAssetId,
    opacity: def.cloudOpacity,
    scrollSpeed: def.cloudScrollSpeed,
    rotation: def.rotation,
    levelRotation: Number.isFinite(levelRotation) ? levelRotation : 0,
    offset: Number.isFinite(offset) ? offset : 0,
  };
}
