/**
 * Default Play hit decals. Engine Content ids, so a packaged game can ship them
 * without any project material naming them.
 */

export const HIT_DECAL_NONE = 'none';

export const DEFAULT_HIT_DECAL_WEAPON_ID = 'prefab_weapon_pistol';
export const WEAPON_HIT_DECAL_PREFAB_IDS = Object.freeze(['prefab_weapon', 'prefab_weapon_pistol']);

export const HIT_DECAL_VARIATIONS = Object.freeze(['fixed', 'cycle']);
export const HIT_DECAL_ROTATIONS = Object.freeze(['none', 'step']);

export const DEFAULT_HIT_DECAL_MATERIAL_IDS = Object.freeze([
  'mat_hitdecal_bullet_01',
  'mat_hitdecal_bullet_02',
  'mat_hitdecal_bullet_03',
  'mat_hitdecal_bullet_04',
]);

export function defaultHitDecalMaterialId(index = 0) {
  const ids = DEFAULT_HIT_DECAL_MATERIAL_IDS;
  const n = Number(index);
  const i = Number.isFinite(n) ? Math.abs(Math.trunc(n)) % ids.length : 0;
  return ids[i];
}

export function isHitDecalNone(id) {
  return id === HIT_DECAL_NONE;
}

export function normalizeHitDecalWeaponId(raw) {
  const id = typeof raw === 'string' ? raw.trim() : '';
  if (!id || id === 'default') return DEFAULT_HIT_DECAL_WEAPON_ID;
  return id;
}

export function normalizeHitDecalVariation(raw) {
  const value = String(raw || '').trim();
  return HIT_DECAL_VARIATIONS.includes(value) ? value : 'fixed';
}

export function normalizeHitDecalRotation(raw) {
  const value = String(raw || '').trim();
  return HIT_DECAL_ROTATIONS.includes(value) ? value : 'none';
}
