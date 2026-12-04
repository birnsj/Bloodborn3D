/**
 * Look fields for the procedural sky (plain data, no three.js).
 * World Settings (World.sky) and the placeable Sky actor (EnvironmentComponent) both use these
 * so they clamp the same way. The runtime turns them into shader values (src/runtime/proceduralSky.js).
 *
 * The look is a tint on top of the physical sky model: with tintStrength 0 and white colours the
 * sky is exactly the physical model, so existing levels keep their look.
 */

export const SKY_LOOK_DEFAULTS = Object.freeze({
  horizonColor: '#ffffff',
  zenithColor: '#ffffff',
  tintStrength: 0,
  sunSize: 1,
});

export const SKY_TINT_STRENGTH_RANGE = Object.freeze({ min: 0, max: 1 });
/** Multiplier on the sun disc's angular size (1 = the physical model's disc). */
export const SKY_SUN_SIZE_RANGE = Object.freeze({ min: 0.1, max: 10 });

export function normalizeSkyColor(value, fallback = SKY_LOOK_DEFAULTS.horizonColor) {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
    ? value.toLowerCase()
    : fallback;
}

function clampedNumber(value, min, max, fallback) {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Returns all four look fields, filling defaults for anything missing or invalid. */
export function normalizeSkyLook(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    horizonColor: normalizeSkyColor(src.horizonColor, SKY_LOOK_DEFAULTS.horizonColor),
    zenithColor: normalizeSkyColor(src.zenithColor, SKY_LOOK_DEFAULTS.zenithColor),
    tintStrength: clampedNumber(
      src.tintStrength,
      SKY_TINT_STRENGTH_RANGE.min,
      SKY_TINT_STRENGTH_RANGE.max,
      SKY_LOOK_DEFAULTS.tintStrength,
    ),
    sunSize: clampedNumber(
      src.sunSize,
      SKY_SUN_SIZE_RANGE.min,
      SKY_SUN_SIZE_RANGE.max,
      SKY_LOOK_DEFAULTS.sunSize,
    ),
  };
}
