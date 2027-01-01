/**
 * Engine-neutral Enemy block stored on a prefab.
 * Same fields as Player: Controller, Character, Starting Weapon, weapon attachment.
 * Camera ownership, human input and first-person presentation stay on Player.
 */

import {
  PLAYER_FIELD_KEYS,
  normalizePlayerBlock,
  readPlayerField,
  writePlayerField,
} from './playerPrefab.js';

export const ENEMY_PREFAB_ID = 'prefab_enemy';
export const DEFAULT_ENEMY_CONTROLLER_ASSET_ID = 'controller_thirdPerson';

export const ENEMY_FIELD_KEYS = PLAYER_FIELD_KEYS;

/** Designer defaults: third-person controller, no character, no starting weapon. */
export function createDefaultEnemyBlock(partial = {}) {
  return normalizeEnemyBlock({
    controllerAssetId: DEFAULT_ENEMY_CONTROLLER_ASSET_ID,
    characterId: '',
    startingWeaponPrefabId: '',
    weaponAttach: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
    ...partial,
  });
}

export function normalizeEnemyBlock(raw) {
  return normalizePlayerBlock(raw);
}

export function readEnemyField(enemy, field) {
  return readPlayerField(enemy, field);
}

export function writeEnemyField(enemy, field, value) {
  return writePlayerField(enemy, field, value);
}
