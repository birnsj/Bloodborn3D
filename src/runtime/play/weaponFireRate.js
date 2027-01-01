/**
 * Shared Play fire-rate rule.
 * `fireRate` is shots per second. Default 0 means no extra cooldown, which keeps
 * current Player click-to-fire. Each weapon instance keeps its own remaining cooldown.
 * Enemy AI applies Fire Interval on top of the shared Weapon cooldown.
 */

export function weaponFireIntervalSeconds(fireRate) {
  const rate = Number(fireRate);
  if (!Number.isFinite(rate) || !(rate > 0)) return 0;
  return 1 / rate;
}

export function createWeaponFireCooldown() {
  let remaining = 0;
  return {
    reset() {
      remaining = 0;
    },
    remaining() {
      return remaining;
    },
    canFire() {
      return remaining <= 0;
    },
    noteFired(fireRate) {
      remaining = weaponFireIntervalSeconds(fireRate);
    },
    update(dt) {
      const step = Math.max(0, Number(dt) || 0);
      remaining = Math.max(0, remaining - step);
    },
  };
}
