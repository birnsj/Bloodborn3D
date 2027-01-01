/**
 * Enemy hitscan rules: facing, authored weapon range, world line of sight, Player capsule.
 * Range is stored in editor units (100 = 1 m) and converted with the shared Play shot helper.
 */
import { weaponRangeMeters } from './playShot.js';
import { yawTowardPoint } from './enemyApproachInput.js';

export { weaponRangeMeters };

/** About 20 degrees. Enemies turn toward the player before they shoot. */
export const ENEMY_FIRE_FACING_RADIANS = 0.35;

const DEFAULT_PLAYER_HALF_HEIGHT = 0.5;
const DEFAULT_PLAYER_RADIUS = 0.3;

function wrapAngle(radians) {
  let a = Number(radians) || 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function vec3(raw) {
  return {
    x: Number(raw?.x) || 0,
    y: Number(raw?.y) || 0,
    z: Number(raw?.z) || 0,
  };
}

function normalizeDir(dir) {
  const d = vec3(dir);
  const len = Math.hypot(d.x, d.y, d.z);
  if (!(len > 1e-8)) return null;
  return { x: d.x / len, y: d.y / len, z: d.z / len };
}

export function isFacingTarget(yaw, from, to, maxError = ENEMY_FIRE_FACING_RADIANS) {
  const desired = yawTowardPoint(from, to);
  return Math.abs(wrapAngle(desired - (Number(yaw) || 0))) <= maxError;
}

function raySphere(origin, dir, center, radius, maxDistance) {
  const ocx = origin.x - center.x;
  const ocy = origin.y - center.y;
  const ocz = origin.z - center.z;
  const b = ocx * dir.x + ocy * dir.y + ocz * dir.z;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t < 0 || t > maxDistance) return null;
  return t;
}

/** Hitscan against a Y-up capsule. Returns meters along the ray, or null. */
export function rayHitsVerticalCapsule(origin, direction, center, halfHeight, radius, maxDistance) {
  const dir = normalizeDir(direction);
  const from = vec3(origin);
  const mid = vec3(center);
  const hh = Math.max(0, Number(halfHeight) || 0);
  const r = Math.max(0.01, Number(radius) || DEFAULT_PLAYER_RADIUS);
  const maxT = Number(maxDistance);
  if (!dir || !(maxT > 0)) return null;

  const top = { x: mid.x, y: mid.y + hh, z: mid.z };
  const bot = { x: mid.x, y: mid.y - hh, z: mid.z };

  let best = null;
  const consider = (t) => {
    if (t == null) return;
    if (best == null || t < best) best = t;
  };

  consider(raySphere(from, dir, top, r, maxT));
  consider(raySphere(from, dir, bot, r, maxT));

  const ocx = from.x - mid.x;
  const ocz = from.z - mid.z;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a > 1e-10) {
    const b = ocx * dir.x + ocz * dir.z;
    const c = ocx * ocx + ocz * ocz - r * r;
    const disc = b * b - a * c;
    if (disc >= 0) {
      const sqrt = Math.sqrt(disc);
      const t0 = (-b - sqrt) / a;
      const t1 = (-b + sqrt) / a;
      for (const t of [t0, t1]) {
        if (!(t >= 0) || t > maxT) continue;
        const y = from.y + dir.y * t;
        if (y >= bot.y && y <= top.y) consider(t);
      }
    }
  }

  if (best == null) return null;
  return {
    distance: best,
    point: {
      x: from.x + dir.x * best,
      y: from.y + dir.y * best,
      z: from.z + dir.z * best,
    },
  };
}

export function playerHitVolume(physics) {
  const center = physics?.getPlayerPositionMeters?.() || null;
  if (!center) return null;
  const capsule = physics?._playerCapsule;
  return {
    center,
    halfHeight: Number(capsule?.halfHeight) > 0 ? Number(capsule.halfHeight) : DEFAULT_PLAYER_HALF_HEIGHT,
    radius: Number(capsule?.radius) > 0 ? Number(capsule.radius) : DEFAULT_PLAYER_RADIUS,
  };
}

/**
 * @returns {{ kind: 'player'|'world'|'miss'|'blocked', playerHit?: object, worldHit?: object }}
 */
export function resolveEnemyShot({
  origin,
  target,
  rangeMeters,
  playerVolume,
  worldHit = null,
  direction = null,
} = {}) {
  const from = vec3(origin);
  const to = vec3(target);
  const dir = normalizeDir(direction || { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
  const range = Number(rangeMeters);
  if (!dir || !(range > 0) || !playerVolume?.center) return { kind: 'miss' };

  const playerHit = rayHitsVerticalCapsule(
    from,
    dir,
    playerVolume.center,
    playerVolume.halfHeight,
    playerVolume.radius,
    range,
  );
  const worldDist = Number(worldHit?.distance);
  const hasWorld = Boolean(worldHit) && Number.isFinite(worldDist) && worldDist <= range;
  if (playerHit && (!hasWorld || playerHit.distance <= worldDist + 1e-4)) {
    return { kind: 'player', playerHit, worldHit: hasWorld ? worldHit : null };
  }
  if (hasWorld) return { kind: 'world', worldHit };
  return { kind: 'miss' };
}
