/**
 * Find the Weapon prefab that owns an animation clip.
 * Several weapons may share a clip; the lowest prefab id wins.
 */

export const WEAPON_CLIP_FIELDS = Object.freeze([
  'fireAnimationId',
  'equipAnimationId',
  'reloadAnimationId',
  'holsterAnimationId',
  'idleAnimationId',
  'walkAnimationId',
]);

export function weaponOwnsClip(definition, clipId) {
  const id = String(clipId || '').trim();
  if (!id || !definition?.weapon) return false;
  return WEAPON_CLIP_FIELDS.some((field) => String(definition.weapon[field] || '').trim() === id);
}

/**
 * @param {string} clipId
 * @param {object[]} definitions resolved prefab definitions
 * @returns {object|null}
 */
export function findWeaponDefinitionForClip(clipId, definitions) {
  const hits = (Array.isArray(definitions) ? definitions : [])
    .filter((def) => def?.id && weaponOwnsClip(def, clipId))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return hits[0] || null;
}
