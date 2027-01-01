/**
 * Play shot: camera ray versus the nearest NPC and the first physics hit.
 * The shot stays hitscan. A closer wall or prop blocks an NPC behind it.
 */
import { toMeters } from '../../core/units.js';

/** Authored Weapon.range default, in editor units (100 = 1 m). */
export const PLAY_SHOT_RANGE = 200;

/** Authored Weapon.range is editor units. Player and Enemy both convert here. */
export function weaponRangeMeters(range) {
  const eu = Number(range) > 0 ? Number(range) : PLAY_SHOT_RANGE;
  return toMeters(eu);
}

/** World-space origin and forward from a Three.js camera matrix. */
export function cameraShotRay(camera) {
  camera?.updateMatrixWorld?.(true);
  const e = camera?.matrixWorld?.elements;
  if (e && e.length >= 15) {
    return {
      origin: { x: e[12], y: e[13], z: e[14] },
      dir: { x: -e[8], y: -e[9], z: -e[10] },
    };
  }
  const p = camera?.position || {};
  return {
    origin: { x: Number(p.x) || 0, y: Number(p.y) || 0, z: Number(p.z) || 0 },
    dir: { x: 0, y: 0, z: -1 },
  };
}

/**
 * @param {{ npcPick?: { distance?: number }|null, worldHit?: { distance?: number }|null }} hits
 * @returns {{ kind: 'npc'|'world'|'miss', npcPick?: object, worldHit?: object }}
 */
export function resolvePlayShot({ npcPick = null, worldHit = null } = {}) {
  const npcDist = Number(npcPick?.distance);
  const worldDist = Number(worldHit?.distance);
  const hasNpc = Number.isFinite(npcDist);
  const hasWorld = Boolean(worldHit) && Number.isFinite(worldDist);
  if (hasNpc && (!hasWorld || npcDist <= worldDist)) {
    return { kind: 'npc', npcPick };
  }
  if (hasWorld) return { kind: 'world', worldHit };
  return { kind: 'miss' };
}
