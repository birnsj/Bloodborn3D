/**
 * Engine-neutral Enemy block stored on a prefab.
 * Controller, Character, Starting Weapon, drop-on-death, and AI combat fields.
 * Camera ownership, human input and first-person presentation stay on Player.
 */

import {
  PLAYER_FIELD_KEYS,
  normalizePlayerBlock,
  readPlayerField,
} from './playerPrefab.js';

export const ENEMY_PREFAB_ID = 'prefab_enemy';
export const DEFAULT_ENEMY_CONTROLLER_ASSET_ID = 'controller_thirdPerson';

export const ENEMY_AI_FIELD_KEYS = Object.freeze([
  'accuracy',
  'movementSpeedMultiplier',
  'reactionTime',
  'fireInterval',
  'detectionRange',
  'stopDistance',
]);

export const ENEMY_FIELD_KEYS = Object.freeze([
  ...PLAYER_FIELD_KEYS,
  'dropWeaponOnDeath',
  ...ENEMY_AI_FIELD_KEYS,
]);

export const DEFAULT_ENEMY_AI = Object.freeze({
  accuracy: 40,
  movementSpeedMultiplier: 0.7,
  reactionTime: 0.5,
  fireInterval: 1,
  detectionRange: 2000,
  stopDistance: 180,
});

function finiteNumber(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(raw, fallback, min, max) {
  const n = finiteNumber(raw, fallback);
  return Math.min(max, Math.max(min, n));
}

function nonNegative(raw, fallback) {
  return Math.max(0, finiteNumber(raw, fallback));
}

function flag(raw, fallback) {
  if (raw == null) return fallback;
  return raw === true;
}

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
    dropWeaponOnDeath: true,
    ...DEFAULT_ENEMY_AI,
    ...partial,
  });
}

export function normalizeEnemyBlock(raw) {
  const player = normalizePlayerBlock(raw);
  if (!player) return null;
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    ...player,
    dropWeaponOnDeath: flag(src.dropWeaponOnDeath, true),
    accuracy: clamp(src.accuracy, DEFAULT_ENEMY_AI.accuracy, 0, 100),
    movementSpeedMultiplier: nonNegative(
      src.movementSpeedMultiplier,
      DEFAULT_ENEMY_AI.movementSpeedMultiplier,
    ),
    reactionTime: nonNegative(src.reactionTime, DEFAULT_ENEMY_AI.reactionTime),
    fireInterval: nonNegative(src.fireInterval, DEFAULT_ENEMY_AI.fireInterval),
    detectionRange: nonNegative(src.detectionRange, DEFAULT_ENEMY_AI.detectionRange),
    stopDistance: nonNegative(src.stopDistance, DEFAULT_ENEMY_AI.stopDistance),
  };
}

export function readEnemyField(enemy, field) {
  return readPlayerField(enemy, field);
}

export function writeEnemyField(enemy, field, value) {
  const next = normalizeEnemyBlock(enemy) || createDefaultEnemyBlock();
  const parts = String(field).split('.');
  if (parts.length === 1) {
    next[parts[0]] = value;
    return normalizeEnemyBlock(next);
  }
  let node = next;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    node[key] = node[key] && typeof node[key] === 'object' ? { ...node[key] } : {};
    node = node[key];
  }
  node[parts[parts.length - 1]] = value;
  return normalizeEnemyBlock(next);
}
