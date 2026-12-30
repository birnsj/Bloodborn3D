/**
 * Play / player equipped weapon. With no Player prefab, Play still loads the Engine Content Pistol.
 */
import { createDefaultWeaponBlock, PISTOL_PREFAB_ID } from '../../prefabs/weaponPrefab.js';
import { resolvePrefabInstance } from '../../prefabs/prefabInstance.js';

export { PISTOL_PREFAB_ID };

export function defaultPlayWeapon() {
  return createDefaultWeaponBlock();
}

/** Flatten a Weapon prefab, including a child instance, for Play and the standalone player. */
export async function loadResolvedPlayWeaponPrefab(resolver, prefabId = PISTOL_PREFAB_ID) {
  const id = prefabId || PISTOL_PREFAB_ID;
  try {
    const def = await resolver?.getPrefabDefinition?.(id);
    if (!def) return null;
    if (!def.parentId) return def;
    const parent = await resolver?.getPrefabDefinition?.(def.parentId);
    return resolvePrefabInstance(def, parent).definition || def;
  } catch {
    return null;
  }
}

export async function loadEquippedPlayWeapon(resolver, prefabId = PISTOL_PREFAB_ID) {
  const resolved = await loadResolvedPlayWeaponPrefab(resolver, prefabId);
  if (resolved?.weapon) return resolved.weapon;
  return defaultPlayWeapon();
}
