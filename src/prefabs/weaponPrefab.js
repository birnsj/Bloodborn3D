/**
 * Engine-neutral weapon block stored on a prefab.
 * Play reads range, force, damage, and hit-decal fields. Ammo is stored for later.
 */

import {
  DEFAULT_HIT_DECAL_MATERIAL_IDS,
  normalizeHitDecalRotation,
  normalizeHitDecalVariation,
} from '../materials/hitDecalDefaults.js';

export const WEAPON_PREFAB_ID = 'prefab_weapon';
export const PISTOL_PREFAB_ID = 'prefab_weapon_pistol';
export const PISTOL_FIRE_SOUND_ID = 'aud_a8b13eab5576';

export const WEAPON_FIRE_MODES = Object.freeze(['semi']);

export const WEAPON_FIELD_KEYS = Object.freeze([
  'fireMode',
  'fireRate',
  'damage',
  'range',
  'magazineSize',
  'ammo',
  'reloadSeconds',
  'fireSoundId',
  'fireAnimationId',
  'equipAnimationId',
  'reloadAnimationId',
  'holsterAnimationId',
  'idleAnimationId',
  'walkAnimationId',
  'aimZoom',
  'aimSeconds',
  'muzzleFlashParticleAssetId',
  'muzzleLightColor',
  'muzzleLightIntensity',
  'muzzleLightRange',
  'reloadSoundId',
  'emptySoundId',
  'hitDecalMaterialId',
  'hitDecalVariation',
  'hitDecalRotation',
  'npcForce',
]);

function finiteNumber(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function nonNegative(raw, fallback) {
  return Math.max(0, finiteNumber(raw, fallback));
}

function optionalId(raw) {
  if (raw == null) return '';
  return String(raw).trim();
}

/** Play-matching defaults: 2 m hitscan, force 0.68, no ammo, Pistol fire sound. */
export function createDefaultWeaponBlock(partial = {}) {
  return normalizeWeaponBlock({ fireSoundId: PISTOL_FIRE_SOUND_ID, ...partial })
    || normalizeWeaponBlock({ fireSoundId: PISTOL_FIRE_SOUND_ID });
}

/**
 * @param {unknown} raw
 * @returns {object|null} null when the prefab has no weapon block
 */
export function normalizeWeaponBlock(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const fireMode = WEAPON_FIRE_MODES.includes(raw.fireMode) ? raw.fireMode : 'semi';
  const hole = optionalId(raw.hitDecalMaterialId);
  return {
    fireMode,
    fireRate: nonNegative(raw.fireRate, 0),
    damage: nonNegative(raw.damage, 0),
    range: Math.max(1, finiteNumber(raw.range, 200)),
    magazineSize: Math.max(0, Math.trunc(finiteNumber(raw.magazineSize, 0))),
    ammo: Math.max(0, Math.trunc(finiteNumber(raw.ammo, 0))),
    reloadSeconds: nonNegative(raw.reloadSeconds, 0),
    fireSoundId: optionalId(raw.fireSoundId),
    fireAnimationId: optionalId(raw.fireAnimationId),
    equipAnimationId: optionalId(raw.equipAnimationId),
    reloadAnimationId: optionalId(raw.reloadAnimationId),
    holsterAnimationId: optionalId(raw.holsterAnimationId),
    idleAnimationId: optionalId(raw.idleAnimationId),
    walkAnimationId: optionalId(raw.walkAnimationId),
    /** Magnification while aiming down sights; 1 keeps the normal view. */
    aimZoom: Math.min(8, Math.max(1, finiteNumber(raw.aimZoom, 1.25))),
    aimSeconds: Math.min(3, Math.max(0, finiteNumber(raw.aimSeconds, 0.18))),
    muzzleFlashParticleAssetId: optionalId(raw.muzzleFlashParticleAssetId),
    muzzleLightColor: /^#[0-9a-f]{6}$/i.test(String(raw.muzzleLightColor || ''))
      ? String(raw.muzzleLightColor).toLowerCase()
      : '#ffb45a',
    /** 0 turns the flash light off. */
    muzzleLightIntensity: Math.min(100, nonNegative(raw.muzzleLightIntensity, 0)),
    muzzleLightRange: Math.min(5000, Math.max(10, finiteNumber(raw.muzzleLightRange, 600))),
    reloadSoundId: optionalId(raw.reloadSoundId),
    emptySoundId: optionalId(raw.emptySoundId),
    hitDecalMaterialId: hole || DEFAULT_HIT_DECAL_MATERIAL_IDS[0],
    hitDecalVariation: normalizeHitDecalVariation(raw.hitDecalVariation),
    hitDecalRotation: normalizeHitDecalRotation(raw.hitDecalRotation),
    npcForce: Math.min(1.5, Math.max(0, finiteNumber(raw.npcForce, 0.68))),
  };
}

export function isWeaponPrefab(def) {
  return Boolean(def && typeof def === 'object' && def.weapon && typeof def.weapon === 'object');
}

/** Prefabs the material Hit decal Weapon dropdown lists. */
export function isListedWeaponPrefabId(id) {
  return id === WEAPON_PREFAB_ID || id === PISTOL_PREFAB_ID;
}
