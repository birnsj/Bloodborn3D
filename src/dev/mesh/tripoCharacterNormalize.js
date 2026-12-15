/**
 * Authoritative Tripo → Meshy character GLB bake (CLI + Studio MCP).
 * Height + facing only; geometry, skins, IBMs and animation tracks stay intact.
 */
import {
  MESHY_HUMAN_HEIGHT_METERS,
  computeGlbAabbMeters,
  normalizeMeshyImportGlb,
} from './glbPivot.js';
import {
  MESHY_FACING_YAW_VERSION,
  TRIPO_CHARACTER_YAW_TO_MESHY,
  isTripoCharacterNormalizeTarget,
  resolveTripoCharacterYawRadians,
} from '../../providers/tripo/tripoModels.js';

/**
 * T/A-pose characters facing ±Z have a wider X (arm span) than Z (depth).
 * Wider Z after a "current" sidecar means height was baked without yaw.
 *
 * This is a footprint heuristic, so it needs a clear margin: a correctly facing
 * character that is slightly deeper than wide (weapon forward, hunched) must not be
 * turned 90°. A wrongly turned T/A-pose is far past this ratio (about 1.8 in practice).
 */
export const TRIPO_FACING_FOOTPRINT_RATIO = 1.25;

export function tripoCharacterNeedsMeshyFacingYaw(boundingSize) {
  const x = Number(boundingSize?.x) || 0;
  const z = Number(boundingSize?.z) || 0;
  if (!(x > 1e-6) || !(z > 1e-6)) return false;
  return z > x * TRIPO_FACING_FOOTPRINT_RATIO;
}

/** True when AABB already matches Meshy ±Z front (arm span wider on X). */
export function tripoCharacterHasMeshyFacingFootprint(boundingSize) {
  const x = Number(boundingSize?.x) || 0;
  const z = Number(boundingSize?.z) || 0;
  if (!(x > 1e-6) || !(z > 1e-6)) return false;
  return x > z * TRIPO_FACING_FOOTPRINT_RATIO;
}

/**
 * @param {Buffer|ArrayBuffer} input
 * @param {{
 *   targetHeightMeters?: number,
 *   meshyFacingYaw?: boolean,
 *   meshyFacingYawVersion?: number,
 * }} [options]
 */
export function bakeTripoCharacterGlb(input, {
  targetHeightMeters = MESHY_HUMAN_HEIGHT_METERS,
  meshyFacingYaw = false,
  meshyFacingYawVersion = 0,
} = {}) {
  const target = Number.isFinite(targetHeightMeters) && targetHeightMeters > 0.1
    ? targetHeightMeters
    : MESHY_HUMAN_HEIGHT_METERS;
  let yawRadians = resolveTripoCharacterYawRadians({
    meshyFacingYaw,
    meshyFacingYawVersion,
  });
  // Goblin fixtures / already-Meshy exports are wider on X. Applying residual −90°
  // then footprint self-heal (−90° again) turns them 180° while looking "fixed".
  const inputAabb = computeGlbAabbMeters(input);
  if (yawRadians !== 0 && tripoCharacterHasMeshyFacingFootprint(inputAabb.size)) {
    yawRadians = 0;
  }
  let normalized = normalizeMeshyImportGlb(input, {
    targetHeightMeters: target,
    forceHumanScale: true,
    yawRadians,
  });
  let changed = normalized.changed;
  let yawApplied = normalized.yawRadians || 0;

  // Self-heal: sidecar can claim v10 while the GLB only got height scale (wider Z).
  const aabb = computeGlbAabbMeters(normalized.buffer);
  if (tripoCharacterNeedsMeshyFacingYaw(aabb.size)) {
    const forced = normalizeMeshyImportGlb(normalized.buffer, {
      targetHeightMeters: target,
      forceHumanScale: true,
      yawRadians: TRIPO_CHARACTER_YAW_TO_MESHY,
    });
    normalized = forced;
    changed = changed || forced.changed;
    yawApplied = (yawApplied || 0) + (forced.yawRadians || 0);
  }

  return {
    ...normalized,
    changed,
    yawRadians: yawApplied,
    meshyFacingYaw: true,
    meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
  };
}

export {
  isTripoCharacterNormalizeTarget,
  resolveTripoCharacterYawRadians,
  MESHY_FACING_YAW_VERSION,
  MESHY_HUMAN_HEIGHT_METERS,
};
