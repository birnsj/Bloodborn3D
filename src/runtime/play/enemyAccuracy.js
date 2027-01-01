/**
 * Enemy aim deviation. Accuracy 100 keeps the perfect muzzle-to-capsule ray.
 * Accuracy 0 uses the full 0.25 rad cone. This is aim error, not a hit-chance roll.
 */

export const ENEMY_ACCURACY_MAX_SPREAD_RADIANS = 0.25;

export function accuracySpreadRadians(accuracyPercent) {
  const accuracy = Math.min(100, Math.max(0, Number(accuracyPercent) || 0));
  return ENEMY_ACCURACY_MAX_SPREAD_RADIANS * (1 - accuracy / 100);
}

function normalizeDir(dir) {
  const x = Number(dir?.x) || 0;
  const y = Number(dir?.y) || 0;
  const z = Number(dir?.z) || 0;
  const len = Math.hypot(x, y, z);
  if (!(len > 1e-8)) return null;
  return { x: x / len, y: y / len, z: z / len };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/** Rotate `direction` by a random offset inside the accuracy cone. */
export function deviateAimDirection(direction, accuracyPercent, random = Math.random) {
  const dir = normalizeDir(direction);
  if (!dir) return null;
  const spread = accuracySpreadRadians(accuracyPercent);
  if (!(spread > 1e-8)) return dir;
  const rand = typeof random === 'function' ? random : Math.random;
  const theta = spread * Math.sqrt(Math.max(0, Math.min(1, rand())));
  const phi = Math.PI * 2 * rand();
  const helper = Math.abs(dir.y) < 0.99 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const tangent = normalizeDir(cross(helper, dir));
  if (!tangent) return dir;
  const bitangent = cross(dir, tangent);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  return normalizeDir({
    x: dir.x * cosT + (tangent.x * cosP + bitangent.x * sinP) * sinT,
    y: dir.y * cosT + (tangent.y * cosP + bitangent.y * sinP) * sinT,
    z: dir.z * cosT + (tangent.z * cosP + bitangent.z * sinP) * sinT,
  });
}
