/**
 * Play / player equipped weapon. First slice always loads the Engine Content Pistol.
 */
import { createDefaultWeaponBlock, PISTOL_PREFAB_ID } from '../../prefabs/weaponPrefab.js';
import { resolvePrefabInstance } from '../../prefabs/prefabInstance.js';

export { PISTOL_PREFAB_ID };

export function defaultPlayWeapon() {
  return createDefaultWeaponBlock();
}

export async function loadEquippedPlayWeapon(resolver) {
  try {
    const def = await resolver?.getPrefabDefinition?.(PISTOL_PREFAB_ID);
    if (def?.weapon) return def.weapon;
    if (def?.parentId) {
      const parent = await resolver?.getPrefabDefinition?.(def.parentId);
      const resolved = resolvePrefabInstance(def, parent).definition;
      if (resolved?.weapon) return resolved.weapon;
    }
  } catch {
    /* keep Play-matching defaults */
  }
  return defaultPlayWeapon();
}
