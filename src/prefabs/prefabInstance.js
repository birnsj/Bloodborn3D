/**
 * Prefab instances: a prefab that points at a standalone parent and overrides a few fields.
 *
 * Engine-neutral and pure. Resolution flattens instance + parent into an ordinary effective prefab
 * so placement, nested sync, and the player keep instantiating from a plain actor list.
 *
 * Rules (single level, same as materials):
 * - The parent must itself be a standalone prefab (no chains, no cycles, not itself).
 * - A missing or invalid parent never blocks loading: the instance keeps its own actors/weapon and
 *   a diagnostic is returned for the UI.
 */

import { normalizePrefabDefinition } from './PrefabDefinition.js';
import { normalizeWeaponBlock, WEAPON_FIELD_KEYS } from './weaponPrefab.js';

export const PREFAB_INSTANCE_DIAGNOSTICS = Object.freeze({
  MISSING_PARENT: 'MISSING_PARENT',
  SELF_PARENT: 'SELF_PARENT',
  PARENT_IS_INSTANCE: 'PARENT_IS_INSTANCE',
  OVERRIDE_IGNORED: 'OVERRIDE_IGNORED',
});

const STRUCTURAL_KEYS = Object.freeze(['actors', 'rootTemplateIds', 'nestedPrefabIds']);

export function isPrefabInstance(def) {
  return Boolean(def && typeof def === 'object' && def.parentId);
}

export function overridablePrefabKeys(parentDef = null) {
  const keys = [...STRUCTURAL_KEYS];
  const weapon = parentDef ? parentDef.weapon : true;
  if (weapon) {
    for (const field of WEAPON_FIELD_KEYS) keys.push(`weapon.${field}`);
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
    if (allowed.has(key)) applied[key] = value;
    else ignored.push(key);
  }
  if (ignored.length) {
    diagnostics.push(diag(
      PREFAB_INSTANCE_DIAGNOSTICS.OVERRIDE_IGNORED,
      `Ignored overrides that do not apply to the parent: ${ignored.join(', ')}.`,
      { keys: ignored },
    ));
  }

  const actors = Object.prototype.hasOwnProperty.call(applied, 'actors')
    ? structuredClone(applied.actors)
    : structuredClone(base.actors || []);
  const actorIds = new Set((actors || []).filter((a) => a?.id).map((a) => String(a.id)));
  const rootTemplateIds = Object.prototype.hasOwnProperty.call(applied, 'rootTemplateIds')
    ? applied.rootTemplateIds.map(String).filter((tid) => actorIds.has(tid))
    : (base.rootTemplateIds || []).map(String);
  const nestedPrefabIds = Object.prototype.hasOwnProperty.call(applied, 'nestedPrefabIds')
    ? [...applied.nestedPrefabIds.map(String)]
    : [...(base.nestedPrefabIds || [])];

  let weapon = base.weapon ? structuredClone(base.weapon) : (instance.weapon ? structuredClone(instance.weapon) : null);
  for (const field of WEAPON_FIELD_KEYS) {
    const key = `weapon.${field}`;
    if (Object.prototype.hasOwnProperty.call(applied, key)) {
      weapon = writeWeaponField(weapon, field, applied[key]);
    }
  }
  if (weapon) weapon = normalizeWeaponBlock(weapon);

  const definition = normalizePrefabDefinition({
    ...base,
    id: instance.id,
    name: instance.name,
    parentId: instance.parentId,
    overrides: instance.overrides,
    actors,
    rootTemplateIds,
    nestedPrefabIds,
    weapon: weapon || undefined,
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
    if (allowed.has(key)) kept[key] = value;
  }
  return normalizePrefabDefinition({
    id: id || `${parent.id}_instance`,
    name: name || `${parent.name || 'Prefab'} Instance`,
    parentId: parent.id,
    overrides: kept,
    actors: [],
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
  return parentDef ? parentDef[key] : undefined;
}

function effectiveValueForKey(effective, key) {
  if (key.startsWith('weapon.')) return readWeaponField(effective, key.slice(7));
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

/**
 * Turn an edit on the effective draft back into sparse overrides.
 * Name stays on the child. Actors compare as a whole list.
 */
export function applyInstanceEdit(prev, next, parentDef) {
  if (!isPrefabInstance(prev) || !next) return next;
  let out = {
    ...next,
    parentId: prev.parentId,
    overrides: { ...(prev.overrides || {}) },
  };
  for (const key of overridablePrefabKeys(parentDef)) {
    if (!sameValue(effectiveValueForKey(prev, key), effectiveValueForKey(next, key))) {
      out = setOverride(out, key, effectiveValueForKey(next, key), parentDef);
    }
  }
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
    nestedPrefabIds: [],
    createdAt: def.createdAt,
    updatedAt: def.updatedAt,
  };
}
