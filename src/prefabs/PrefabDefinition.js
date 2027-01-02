/**
 * Engine-neutral prefab asset definition.
 * Actors use stable template IDs; parentId on an actor references another actor or a socket.
 * Schema 2 adds prefab parent/child inheritance (`parentId` + sparse `overrides`) and optional
 * `weapon`, `health` and `player` blocks plus `sockets`. Schema 3 lets an actor parent to a socket.
 * Schema 4 lets a Character Prefab socket name a body bone. Schema 5 stores a child's actor
 * changes per actor and field (see prefabActorOverrides.js). Schema 1–4 files migrate on load.
 * Health and Player are configuration only.
 */

import { normalizeWeaponBlock } from './weaponPrefab.js';
import { migrateHealthOverrides, normalizeHealthBlock } from './healthPrefab.js';
import { normalizePlayerBlock } from './playerPrefab.js';
import { normalizeEnemyBlock } from './enemyPrefab.js';
import { clonePrefabSockets, normalizePrefabSockets, validPrefabParentIds } from './prefabSockets.js';

export const PREFAB_SCHEMA_VERSION = 5;
export const MIN_SUPPORTED_PREFAB_SCHEMA_VERSION = 1;

export function assertSupportedPrefabSchemaVersion(version) {
  if (version == null || version === '') return MIN_SUPPORTED_PREFAB_SCHEMA_VERSION;
  const n = Number(version);
  if (!Number.isInteger(n)) {
    throw new Error(`Invalid prefab schemaVersion: ${JSON.stringify(version)}`);
  }
  if (n < MIN_SUPPORTED_PREFAB_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported prefab schemaVersion ${n}: minimum is ${MIN_SUPPORTED_PREFAB_SCHEMA_VERSION}.`,
    );
  }
  if (n > PREFAB_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported prefab schemaVersion ${n}: this editor supports versions ${MIN_SUPPORTED_PREFAB_SCHEMA_VERSION}–${PREFAB_SCHEMA_VERSION}. Update the editor to open this prefab.`,
    );
  }
  return n;
}

function cloneOverrides(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!key) continue;
    out[key] = value && typeof value === 'object' ? structuredClone(value) : value;
  }
  return out;
}

export function createEmptyPrefabDefinition({
  id,
  name = 'Prefab',
} = {}) {
  return {
    schemaVersion: PREFAB_SCHEMA_VERSION,
    id: id || null,
    name,
    type: 'prefab',
    parentId: null,
    overrides: {},
    rootTemplateIds: [],
    actors: [],
    sockets: [],
    nestedPrefabIds: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function normalizePrefabDefinition(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id ? String(raw.id) : null;
  if (!id) return null;

  let fromVersion;
  try {
    fromVersion = assertSupportedPrefabSchemaVersion(raw.schemaVersion);
  } catch {
    return null;
  }

  const actors = Array.isArray(raw.actors)
    ? raw.actors.filter((a) => a && a.id).map((a) => structuredClone(a))
    : [];

  // Drop duplicate template ids (keep first) and clear orphan parent links.
  const seen = new Set();
  const uniqueActors = [];
  for (const actor of actors) {
    const tid = String(actor.id);
    if (seen.has(tid)) continue;
    seen.add(tid);
    uniqueActors.push(actor);
  }

  const sockets = normalizePrefabSockets(raw.sockets).map((socket) => {
    if (socket.parentId && !seen.has(String(socket.parentId))) {
      return { ...socket, parentId: null };
    }
    return socket;
  });
  const parentIds = validPrefabParentIds(uniqueActors, sockets);
  for (const actor of uniqueActors) {
    if (actor.parentId && !parentIds.has(String(actor.parentId))) {
      actor.parentId = null;
    }
  }

  const rootTemplateIds = Array.isArray(raw.rootTemplateIds)
    ? raw.rootTemplateIds.map(String).filter((tid) => seen.has(tid))
    : uniqueActors.filter((a) => !a.parentId).map((a) => a.id);

  const nested = new Set(
    Array.isArray(raw.nestedPrefabIds) ? raw.nestedPrefabIds.map(String) : [],
  );
  for (const actor of uniqueActors) {
    const pid = actor.prefab?.prefabId;
    if (pid) nested.add(String(pid));
  }

  const parentId = typeof raw.parentId === 'string' && raw.parentId.trim()
    ? raw.parentId.trim()
    : null;
  const weapon = normalizeWeaponBlock(raw.weapon);
  const health = normalizeHealthBlock(raw.health);
  const player = normalizePlayerBlock(raw.player);
  const enemy = normalizeEnemyBlock(raw.enemy);
  const next = {
    schemaVersion: PREFAB_SCHEMA_VERSION,
    id,
    name: String(raw.name || id),
    type: 'prefab',
    parentId,
    overrides: parentId ? migrateHealthOverrides(cloneOverrides(raw.overrides)) : {},
    rootTemplateIds,
    actors: uniqueActors,
    sockets,
    nestedPrefabIds: [...nested],
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
  if (weapon) next.weapon = weapon;
  if (health) next.health = health;
  if (player) next.player = player;
  if (enemy) next.enemy = enemy;
  // Schema 1 had no parent/overrides/weapon/health/player; migrate leaves them at defaults unless authored.
  void fromVersion;
  return next;
}

/** Create payload from an existing prefab (API assigns a new id). */
export function prefabDefinitionForDuplicate(source, nameSuffix = ' Copy') {
  const def = normalizePrefabDefinition(source);
  if (!def) return null;
  const payload = {
    name: `${def.name || 'Prefab'}${nameSuffix}`,
    parentId: def.parentId,
    overrides: structuredClone(def.overrides || {}),
    rootTemplateIds: def.rootTemplateIds,
    actors: def.actors.map((a) => structuredClone(a)),
    sockets: clonePrefabSockets(def.sockets),
    nestedPrefabIds: [...def.nestedPrefabIds],
  };
  if (def.weapon) payload.weapon = structuredClone(def.weapon);
  if (def.health) payload.health = structuredClone(def.health);
  if (def.player) payload.player = structuredClone(def.player);
  if (def.enemy) payload.enemy = structuredClone(def.enemy);
  return payload;
}
