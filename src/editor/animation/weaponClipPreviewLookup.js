import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { resolvePrefabInstance } from '../../prefabs/prefabInstance.js';
import { findWeaponDefinitionForClip } from '../../prefabs/weaponClipLookup.js';

/**
 * Resolve every Weapon prefab so Motion Shop can find the gun for a clip.
 * Lowest prefab id wins when several Weapons share a clip.
 */
export async function loadResolvedWeaponDefinitions(registry, getPrefabDefinition) {
  const entries = listByKind(registry, ASSET_KINDS.prefab);
  const defs = [];
  for (const entry of entries) {
    const raw = await getPrefabDefinition(entry.id);
    if (!raw) continue;
    let resolved = raw;
    if (raw.parentId) {
      const parent = await getPrefabDefinition(raw.parentId);
      resolved = resolvePrefabInstance(raw, parent).definition || raw;
    }
    if (resolved?.weapon) defs.push(resolved);
  }
  return defs;
}

export async function findWeaponForClip(clipId, registry, getPrefabDefinition) {
  const defs = await loadResolvedWeaponDefinitions(registry, getPrefabDefinition);
  return findWeaponDefinitionForClip(clipId, defs);
}

export async function loadResolvedWeaponDefinition(prefabId, registry, getPrefabDefinition) {
  const id = String(prefabId || '').trim();
  if (!id) return null;
  const defs = await loadResolvedWeaponDefinitions(registry, getPrefabDefinition);
  return defs.find((def) => def.id === id) || null;
}
