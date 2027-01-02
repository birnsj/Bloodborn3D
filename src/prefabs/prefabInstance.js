/**
 * Prefab instances: a prefab that points at a standalone parent and overrides a few fields.
 *
 * Engine-neutral and pure. Resolution flattens instance + parent into an ordinary effective prefab
 * so placement, nested sync, and the player keep instantiating from a plain actor list.
 *
 * Rules (single level, same as materials):
 * - The parent must itself be a standalone prefab (no chains, no cycles, not itself).
 * - A missing or invalid parent never blocks loading: the instance keeps its own actors/weapon/health/player and
 *   a diagnostic is returned for the UI.
 */

import { normalizePrefabDefinition } from './PrefabDefinition.js';
import { normalizeWeaponBlock, WEAPON_FIELD_KEYS } from './weaponPrefab.js';
import {
  HEALTH_FIELD_KEYS,
  createDisabledHealthBlock,
  normalizeHealthBlock,
} from './healthPrefab.js';
import {
  PLAYER_FIELD_KEYS,
  normalizePlayerBlock,
  readPlayerField,
  writePlayerField,
} from './playerPrefab.js';
import {
  ENEMY_FIELD_KEYS,
  normalizeEnemyBlock,
  readEnemyField,
  writeEnemyField,
} from './enemyPrefab.js';
import { clonePrefabSockets } from './prefabSockets.js';
import {
  applyPrefabActorOverrides,
  diffPrefabActors,
  isActorOverrideKey,
  mergedRootTemplateIds,
} from './prefabActorOverrides.js';

export const PREFAB_INSTANCE_DIAGNOSTICS = Object.freeze({
  MISSING_PARENT: 'MISSING_PARENT',
  SELF_PARENT: 'SELF_PARENT',
  PARENT_IS_INSTANCE: 'PARENT_IS_INSTANCE',
  OVERRIDE_IGNORED: 'OVERRIDE_IGNORED',
});

/** Whole-list actor overrides: still read from older files, rewritten as per-actor keys on save. */
const LEGACY_ACTOR_KEYS = Object.freeze(['actors', 'rootTemplateIds', 'nestedPrefabIds']);
const STRUCTURAL_KEYS = Object.freeze([...LEGACY_ACTOR_KEYS, 'sockets']);

export function isPrefabInstance(def) {
  return Boolean(def && typeof def === 'object' && def.parentId);
}

export function overridablePrefabKeys(parentDef = null) {
  const keys = [...STRUCTURAL_KEYS];
  const weapon = parentDef ? parentDef.weapon : true;
  if (weapon) {
    for (const field of WEAPON_FIELD_KEYS) keys.push(`weapon.${field}`);
  }
  for (const field of HEALTH_FIELD_KEYS) keys.push(`health.${field}`);
  const player = parentDef ? parentDef.player : true;
  if (player) {
    for (const field of PLAYER_FIELD_KEYS) keys.push(`player.${field}`);
  }
  const enemy = parentDef ? parentDef.enemy : true;
  if (enemy) {
    for (const field of ENEMY_FIELD_KEYS) keys.push(`enemy.${field}`);
  }
  return keys;
}

function diag(code, message, extra = {}) {
  return { code, message, ...extra };
}

function sameValue(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a === 'object' || typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

export function parentProblem(instanceDef, parentDef) {
  const parentId = instanceDef?.parentId;
  if (!parentId) return null;
  if (parentId === instanceDef.id) {
    return diag(PREFAB_INSTANCE_DIAGNOSTICS.SELF_PARENT, 'A prefab cannot be its own parent.');
  }
  if (!parentDef) {
    return diag(
      PREFAB_INSTANCE_DIAGNOSTICS.MISSING_PARENT,
      `Parent prefab "${parentId}" was not found; using the child's own values.`,
      { parentId },
    );
  }
  if (isPrefabInstance(parentDef)) {
    return diag(
      PREFAB_INSTANCE_DIAGNOSTICS.PARENT_IS_INSTANCE,
      'The parent is itself an instance. An instance must use a standalone prefab as its parent.',
      { parentId },
    );
  }
  return null;
}

function readWeaponField(def, field) {
  return def?.weapon ? def.weapon[field] : undefined;
}

function writeWeaponField(weapon, field, value) {
  const next = { ...(weapon || {}) };
  next[field] = value;
  return normalizeWeaponBlock(next);
}

function readHealthField(def, field) {
  const health = def?.health || createDisabledHealthBlock();
  return health[field];
}

function writeHealthField(health, field, value) {
  const next = { ...(health || {}) };
  next[field] = value;
  return normalizeHealthBlock(next);
}

function readPlayerOverride(def, field) {
  return def?.player ? readPlayerField(def.player, field) : undefined;
}

function readEnemyOverride(def, field) {
  return def?.enemy ? readEnemyField(def.enemy, field) : undefined;
}

/**
 * Flatten an instance and its parent into an effective definition.
 * A standalone prefab is returned unchanged with no diagnostics.
 * The result keeps `parentId` and `overrides` so editors can still tell it is an instance.
 */
export function resolvePrefabInstance(instanceDef, parentDef) {
  const instance = normalizePrefabDefinition(instanceDef);
  if (!instance) return { definition: null, diagnostics: [] };
  if (!isPrefabInstance(instance)) return { definition: instance, diagnostics: [] };

  const diagnostics = [];
  const parent = parentDef ? normalizePrefabDefinition(parentDef) : null;
  const problem = parentProblem(instance, parent);
  if (problem) diagnostics.push(problem);

  const base = problem ? instance : parent;
  const allowed = new Set(overridablePrefabKeys(problem ? instance : parent));
  const applied = {};
  const ignored = [];
  for (const [key, value] of Object.entries(instance.overrides || {})) {
    if (allowed.has(key) || isActorOverrideKey(key)) applied[key] = value;
    else ignored.push(key);
  }
  if (ignored.length) {
    diagnostics.push(diag(
      PREFAB_INSTANCE_DIAGNOSTICS.OVERRIDE_IGNORED,
      `Ignored overrides that do not apply to the parent: ${ignored.join(', ')}.`,
      { keys: ignored },
    ));
  }

  const actors = applyPrefabActorOverrides(
    Object.prototype.hasOwnProperty.call(applied, 'actors') ? applied.actors : (base.actors || []),
    applied,
  );
  const actorIds = new Set((actors || []).filter((a) => a?.id).map((a) => String(a.id)));
  let rootTemplateIds = (base.rootTemplateIds || []).map(String);
  if (Object.prototype.hasOwnProperty.call(applied, 'rootTemplateIds')) {
    rootTemplateIds = applied.rootTemplateIds.map(String).filter((tid) => actorIds.has(tid));
  } else if (Object.keys(applied).some(isActorOverrideKey)) {
    rootTemplateIds = mergedRootTemplateIds(rootTemplateIds, actors);
  }
  const nestedPrefabIds = Object.prototype.hasOwnProperty.call(applied, 'nestedPrefabIds')
    ? [...applied.nestedPrefabIds.map(String)]
    : [...(base.nestedPrefabIds || [])];
  const sockets = Object.prototype.hasOwnProperty.call(applied, 'sockets')
    ? clonePrefabSockets(applied.sockets)
    : clonePrefabSockets(base.sockets);

  let weapon = base.weapon ? structuredClone(base.weapon) : (instance.weapon ? structuredClone(instance.weapon) : null);
  for (const field of WEAPON_FIELD_KEYS) {
    const key = `weapon.${field}`;
    if (Object.prototype.hasOwnProperty.call(applied, key)) {
      weapon = writeWeaponField(weapon, field, applied[key]);
    }
  }
  if (weapon) weapon = normalizeWeaponBlock(weapon);

  let health = base.health ? structuredClone(base.health) : (instance.health ? structuredClone(instance.health) : null);
  const healthTouched = HEALTH_FIELD_KEYS.some((field) => (
    Object.prototype.hasOwnProperty.call(applied, `health.${field}`)
  ));
  if (!health && healthTouched) health = createDisabledHealthBlock();
  for (const field of HEALTH_FIELD_KEYS) {
    const key = `health.${field}`;
    if (Object.prototype.hasOwnProperty.call(applied, key)) {
      health = writeHealthField(health, field, applied[key]);
    }
  }
  if (health) health = normalizeHealthBlock(health);

  let player = base.player ? structuredClone(base.player) : (instance.player ? structuredClone(instance.player) : null);
  for (const field of PLAYER_FIELD_KEYS) {
    const key = `player.${field}`;
    if (Object.prototype.hasOwnProperty.call(applied, key)) {
      player = writePlayerField(player, field, applied[key]);
    }
  }
  if (player) player = normalizePlayerBlock(player);

  let enemy = base.enemy ? structuredClone(base.enemy) : (instance.enemy ? structuredClone(instance.enemy) : null);
  for (const field of ENEMY_FIELD_KEYS) {
    const key = `enemy.${field}`;
    if (Object.prototype.hasOwnProperty.call(applied, key)) {
      enemy = writeEnemyField(enemy, field, applied[key]);
    }
  }
  if (enemy) enemy = normalizeEnemyBlock(enemy);

  const definition = normalizePrefabDefinition({
    ...base,
    id: instance.id,
    name: instance.name,
    parentId: instance.parentId,
    overrides: instance.overrides,
    actors,
    rootTemplateIds,
    nestedPrefabIds,
    sockets,
    weapon: weapon || undefined,
    health: health || undefined,
    player: player || undefined,
    enemy: enemy || undefined,
    createdAt: instance.createdAt,
    updatedAt: Math.max(Number(instance.updatedAt) || 0, Number(base.updatedAt) || 0) || undefined,
  });
  return { definition, diagnostics };
}

export function resolvePrefabDefinition(def, getDefinition) {
  if (!isPrefabInstance(def)) return { definition: def, diagnostics: [] };
  const parent = typeof getDefinition === 'function' ? getDefinition(def.parentId) : null;
  return resolvePrefabInstance(def, parent);
}

export function effectivePrefabDefinition(def, getDefinition) {
  const normalized = normalizePrefabDefinition(def);
  if (!normalized) return null;
  return resolvePrefabDefinition(normalized, getDefinition).definition;
}

export function validatePrefabInstance(def, getDefinition) {
  if (!isPrefabInstance(def)) return { ok: true, diagnostics: [] };
  const problem = parentProblem(def, getDefinition(def.parentId));
  return problem ? { ok: false, diagnostics: [problem] } : { ok: true, diagnostics: [] };
}

export function createPrefabInstance(parentDef, { name, overrides = {}, id } = {}) {
  const parent = normalizePrefabDefinition(parentDef);
  if (!parent?.id) throw new Error('A prefab instance needs a parent prefab.');
  if (isPrefabInstance(parent)) {
    throw new Error('A prefab instance must use a standalone prefab as its parent.');
  }
  const allowed = new Set(overridablePrefabKeys(parent));
  const kept = {};
  for (const [key, value] of Object.entries(overrides)) {
    if (allowed.has(key) || isActorOverrideKey(key)) kept[key] = value;
  }
  return normalizePrefabDefinition({
    id: id || `${parent.id}_instance`,
    name: name || `${parent.name || 'Prefab'} Instance`,
    parentId: parent.id,
    overrides: kept,
    actors: [],
    sockets: [],
    rootTemplateIds: [],
    nestedPrefabIds: [],
  });
}

export function resetOverride(instanceDef, key) {
  if (!isPrefabInstance(instanceDef)) return instanceDef;
  const { [key]: _removed, ...rest } = instanceDef.overrides || {};
  return { ...instanceDef, overrides: rest };
}

export function resetAllOverrides(instanceDef) {
  if (!isPrefabInstance(instanceDef)) return instanceDef;
  return { ...instanceDef, overrides: {} };
}

function parentValueForKey(parentDef, key) {
  if (key.startsWith('weapon.')) return readWeaponField(parentDef, key.slice(7));
  if (key.startsWith('health.')) return readHealthField(parentDef, key.slice(7));
  if (key.startsWith('player.')) return readPlayerOverride(parentDef, key.slice(7));
  if (key.startsWith('enemy.')) return readEnemyOverride(parentDef, key.slice(6));
  return parentDef ? parentDef[key] : undefined;
}

function effectiveValueForKey(effective, key) {
  if (key.startsWith('weapon.')) return readWeaponField(effective, key.slice(7));
  if (key.startsWith('health.')) return readHealthField(effective, key.slice(7));
  if (key.startsWith('player.')) return readPlayerOverride(effective, key.slice(7));
  if (key.startsWith('enemy.')) return readEnemyOverride(effective, key.slice(6));
  return effective ? effective[key] : undefined;
}

export function setOverride(instanceDef, key, value, parentDef) {
  if (!isPrefabInstance(instanceDef)) return instanceDef;
  if (!overridablePrefabKeys(parentDef).includes(key)) return instanceDef;
  const parent = parentDef ? normalizePrefabDefinition(parentDef) : null;
  if (parent && sameValue(value, parentValueForKey(parent, key))) {
    return resetOverride(instanceDef, key);
  }
  return { ...instanceDef, overrides: { ...(instanceDef.overrides || {}), [key]: value } };
}

/** Replace every actor override on `instanceDef` with what `actors` changes from the parent. */
function withActorOverrides(instanceDef, actors, parent) {
  const kept = Object.entries(instanceDef.overrides || {})
    .filter(([key]) => !isActorOverrideKey(key) && !LEGACY_ACTOR_KEYS.includes(key));
  return {
    ...instanceDef,
    overrides: { ...Object.fromEntries(kept), ...diffPrefabActors(parent.actors, actors) },
  };
}

/**
 * Turn an edit on the effective draft back into sparse overrides.
 * Name stays on the child. Actors compare one by one against the parent.
 */
export function applyInstanceEdit(prev, next, parentDef) {
  if (!isPrefabInstance(prev) || !next) return next;
  let out = {
    ...next,
    parentId: prev.parentId,
    overrides: { ...(prev.overrides || {}) },
  };
  for (const key of overridablePrefabKeys(parentDef)) {
    if (LEGACY_ACTOR_KEYS.includes(key)) continue;
    if (!sameValue(effectiveValueForKey(prev, key), effectiveValueForKey(next, key))) {
      out = setOverride(out, key, effectiveValueForKey(next, key), parentDef);
    }
  }
  const parent = parentDef ? normalizePrefabDefinition(parentDef) : null;
  // Without the parent there is nothing to compare with; keep the stored actor overrides.
  if (parent && Array.isArray(next.actors)) out = withActorOverrides(out, next.actors, parent);
  return out;
}

export function rebaseInstanceDraft(draft, parentDef) {
  if (!isPrefabInstance(draft)) return draft;
  return resolvePrefabInstance(draft, parentDef).definition;
}

export function listOverrides(instanceDef, parentDef) {
  if (!isPrefabInstance(instanceDef)) return [];
  const parent = parentDef ? normalizePrefabDefinition(parentDef) : null;
  return Object.keys(instanceDef.overrides || {}).map((key) => ({
    key,
    value: instanceDef.overrides[key],
    parentValue: parent ? parentValueForKey(parent, key) : undefined,
  }));
}

/** Disk payload for a child: identity + parentId + sparse overrides. */
export function prefabInstanceForDisk(definition) {
  const def = normalizePrefabDefinition(definition);
  if (!def || !isPrefabInstance(def)) return def;
  return {
    schemaVersion: def.schemaVersion,
    id: def.id,
    name: def.name,
    type: 'prefab',
    parentId: def.parentId,
    overrides: structuredClone(def.overrides || {}),
    rootTemplateIds: [],
    actors: [],
    sockets: [],
    nestedPrefabIds: [],
    createdAt: def.createdAt,
    updatedAt: def.updatedAt,
  };
}
