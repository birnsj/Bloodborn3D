/**
 * Per-Enemy combat timers. Reaction starts when the Player is in Detection Range
 * and visible, and resets when either condition fails.
 */
import { toMeters } from '../../core/units.js';

export function enemyDetectionRangeMeters(detectionRange) {
  return toMeters(Math.max(0, Number(detectionRange) || 0));
}

export function enemyStopDistanceMeters(stopDistance) {
  return toMeters(Math.max(0, Number(stopDistance) || 0));
}

export function xzDistance(from, to) {
  const dx = (Number(to?.x) || 0) - (Number(from?.x) || 0);
  const dz = (Number(to?.z) || 0) - (Number(from?.z) || 0);
  return Math.hypot(dx, dz);
}

export function playerInDetectionRange(from, to, detectionRange) {
  if (!from || !to) return false;
  return xzDistance(from, to) <= enemyDetectionRangeMeters(detectionRange) + 1e-6;
}

export function playerVisibleFrom(origin, target, castPlayRay) {
  if (!origin || !target) return false;
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const dist = Math.hypot(dx, dy, dz);
  if (!(dist > 1e-6)) return true;
  if (typeof castPlayRay !== 'function') return true;
  const hit = castPlayRay(origin, { x: dx / dist, y: dy / dist, z: dz / dist }, dist);
  const hitDist = Number(hit?.distance);
  return !(hit && Number.isFinite(hitDist) && hitDist < dist - 0.05);
}

export function updateEnemyReaction(entry, dt, acquired) {
  if (!entry) return 0;
  const step = Math.max(0, Number(dt) || 0);
  if (!acquired) {
    entry.reactionElapsed = 0;
    return 0;
  }
  entry.reactionElapsed = Math.max(0, Number(entry.reactionElapsed) || 0) + step;
  return entry.reactionElapsed;
}

export function enemyReactionReady(entry) {
  const need = Math.max(0, Number(entry?.reactionTime) || 0);
  return (Number(entry?.reactionElapsed) || 0) + 1e-6 >= need;
}

export function tickEnemyFireInterval(entry, dt) {
  if (!entry) return;
  const step = Math.max(0, Number(dt) || 0);
  entry.fireIntervalRemaining = Math.max(0, (Number(entry.fireIntervalRemaining) || 0) - step);
}

export function enemyFireIntervalReady(entry) {
  return (Number(entry?.fireIntervalRemaining) || 0) <= 1e-6;
}

export function noteEnemyFireInterval(entry) {
  if (!entry) return;
  entry.fireIntervalRemaining = Math.max(0, Number(entry.fireInterval) || 0);
}
