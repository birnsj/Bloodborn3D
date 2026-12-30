/**
 * Engine-neutral Player block stored on a prefab.
 * Controller camera, move, look, and pawn collision stay on the Controller asset.
 * Character mesh, locomotion, and owned visuals stay on the Character document.
 */

import { PISTOL_PREFAB_ID } from './weaponPrefab.js';

export const PLAYER_PREFAB_ID = 'prefab_player';
export const DEFAULT_PLAYER_CONTROLLER_ASSET_ID = 'controller_firstPerson';

export const PLAYER_FIELD_KEYS = Object.freeze([
  'controllerAssetId',
  'characterId',
  'startingWeaponPrefabId',
  'weaponAttach.position.x',
  'weaponAttach.position.y',
  'weaponAttach.position.z',
  'weaponAttach.rotation.x',
  'weaponAttach.rotation.y',
  'weaponAttach.rotation.z',
  'weaponAttach.scale.x',
  'weaponAttach.scale.y',
  'weaponAttach.scale.z',
]);

function finiteNumber(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function optionalId(raw) {
  if (raw == null) return '';
  return String(raw).trim();
}

function vec3(raw, fallback) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    x: finiteNumber(src.x, fallback.x),
    y: finiteNumber(src.y, fallback.y),
    z: finiteNumber(src.z, fallback.z),
  };
}

const IDENTITY_ATTACH = Object.freeze({
  position: Object.freeze({ x: 0, y: 0, z: 0 }),
  rotation: Object.freeze({ x: 0, y: 0, z: 0 }),
  scale: Object.freeze({ x: 1, y: 1, z: 1 }),
});

/** Designer defaults: first-person controller, no character, Pistol, identity attach. */
export function createDefaultPlayerBlock(partial = {}) {
  return normalizePlayerBlock({
    controllerAssetId: DEFAULT_PLAYER_CONTROLLER_ASSET_ID,
    characterId: '',
    startingWeaponPrefabId: PISTOL_PREFAB_ID,
    weaponAttach: IDENTITY_ATTACH,
    ...partial,
  });
}

/**
 * @param {unknown} raw
 * @returns {object|null} null when the prefab has no Player block
 */
export function normalizePlayerBlock(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const attach = raw.weaponAttach && typeof raw.weaponAttach === 'object' ? raw.weaponAttach : {};
  return {
    controllerAssetId: optionalId(raw.controllerAssetId),
    characterId: optionalId(raw.characterId),
    startingWeaponPrefabId: optionalId(raw.startingWeaponPrefabId),
    weaponAttach: {
      position: vec3(attach.position, IDENTITY_ATTACH.position),
      rotation: vec3(attach.rotation, IDENTITY_ATTACH.rotation),
      scale: vec3(attach.scale, IDENTITY_ATTACH.scale),
    },
  };
}

export function readPlayerField(player, field) {
  if (!player || !field) return undefined;
  const parts = String(field).split('.');
  let node = player;
  for (const part of parts) {
    if (node == null || typeof node !== 'object') return undefined;
    node = node[part];
  }
  return node;
}

export function writePlayerField(player, field, value) {
  const next = normalizePlayerBlock(player) || createDefaultPlayerBlock();
  const parts = String(field).split('.');
  if (parts.length === 1) {
    next[parts[0]] = value;
    return normalizePlayerBlock(next);
  }
  let node = next;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    node[key] = node[key] && typeof node[key] === 'object' ? { ...node[key] } : {};
    node = node[key];
  }
  node[parts[parts.length - 1]] = value;
  return normalizePlayerBlock(next);
}
