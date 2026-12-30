/**
 * Play / player NPC hitscan after Health exists.
 * Prefab-linked NPCs wait for Health init so a shot cannot skip Health or ragdoll early.
 */

export function actorHasPrefabLink(actor) {
  return Boolean(actor?.prefab?.prefabId && actor?.prefab?.instanceId);
}

/**
 * @param {{
 *   actorId: string,
 *   actor?: object|null,
 *   playHealth?: { isReady?: () => boolean, whenReady?: () => Promise<void>, get?: (id: string) => object|null, damage?: (id: string, amount: number) => object|null }|null,
 *   getWeaponDamage?: () => number,
 *   waitForWeapon?: () => Promise<unknown>|null,
 *   isCurrent?: () => boolean,
 * }} options
 * @returns {Promise<{ ragdoll: boolean, health: object|null }>}
 */
export async function resolvePlayNpcHit({
  actorId,
  actor = null,
  playHealth = null,
  getWeaponDamage = () => 0,
  waitForWeapon = null,
  isCurrent = () => true,
} = {}) {
  if (!actorId) return { ragdoll: false, health: null };

  if (actorHasPrefabLink(actor) && playHealth && playHealth.isReady?.() !== true) {
    try {
      await playHealth.whenReady?.();
    } catch {
      /* A failed Health start leaves this NPC on the post-wait lookup. */
    }
    if (!isCurrent()) return { ragdoll: false, health: null };
  }

  const health = playHealth?.get?.(actorId) || null;
  if (!health) return { ragdoll: true, health: null };
  if (health.dead) return { ragdoll: true, health };

  if (typeof waitForWeapon === 'function') {
    try {
      await waitForWeapon();
    } catch {
      /* Keep the currently equipped weapon if the prefab load fails. */
    }
    if (!isCurrent()) return { ragdoll: false, health };
  }

  const live = playHealth?.get?.(actorId) || health;
  if (live.dead) return { ragdoll: true, health: live };

  const damage = Number(getWeaponDamage?.());
  const after = playHealth?.damage?.(actorId, Number.isFinite(damage) ? damage : 0) || live;
  return { ragdoll: Boolean(after?.dead), health: after };
}
