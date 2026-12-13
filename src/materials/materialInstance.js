/**
 * Material instances: a material that points at a standalone parent and overrides a few fields.
 *
 * Engine-neutral and pure (no Three.js, no React, no I/O). The saved asset is the same `material`
 * kind with two extra fields, `parentId` and a sparse `overrides` object whose keys are existing
 * MaterialDefinition field names. Resolution flattens instance + parent into an ordinary effective
 * definition, so the runtime, previews, thumbnails and the player keep building one material per
 * placement from a plain definition.
 *
 * Rules (single level):
 * - The parent must itself be a standalone material (no chains, no cycles, not itself).
 * - `shadingModel` is not overridable: the instance always uses its parent's, so the compiled shader
 *   program stays compatible. Physical-only fields are overridable only on a physical parent.
 * - A missing or invalid parent never blocks loading: the instance resolves against defaults and a
 *   diagnostic is returned for the UI.
 */
import {
  createMaterialDefinition,
  normalizeMaterialDefinition,
  overridableMaterialKeys,
} from './MaterialDefinition.js';

/** Fields that only exist on a physical material; ignored on instances of other shading models. */
export const PHYSICAL_ONLY_KEYS = Object.freeze([
  'clearcoat', 'clearcoatRoughness', 'clearcoatMapId', 'clearcoatNormalMapId', 'clearcoatNormalScale',
  'clearcoatRoughnessMapId', 'transmission', 'transmissionMapId', 'thickness', 'thicknessMapId',
  'attenuationDistance', 'attenuationColor', 'ior', 'sheen', 'sheenRoughness', 'sheenColor',
  'sheenColorMapId', 'sheenRoughnessMapId', 'specularIntensity', 'specularColor',
  'specularIntensityMapId', 'specularColorMapId', 'iridescence', 'iridescenceIOR',
  'iridescenceThicknessMin', 'iridescenceThicknessMax', 'iridescenceMapId',
  'iridescenceThicknessMapId', 'anisotropy', 'anisotropyRotation', 'anisotropyMapId', 'dispersion',
]);

const PHYSICAL_ONLY = new Set(PHYSICAL_ONLY_KEYS);

/** Diagnostic codes returned by resolveMaterialInstance / validateMaterialInstance. */
export const INSTANCE_DIAGNOSTICS = Object.freeze({
  MISSING_PARENT: 'MISSING_PARENT',
  SELF_PARENT: 'SELF_PARENT',
  PARENT_IS_INSTANCE: 'PARENT_IS_INSTANCE',
  OVERRIDE_IGNORED: 'OVERRIDE_IGNORED',
});

/** True when the definition points at a parent. */
export function isMaterialInstance(def) {
  return Boolean(def && typeof def === 'object' && def.parentId);
}

/**
 * Keys an instance of `parentDef` may override. With no parent given, every overridable key.
 * @param {object|null} [parentDef]
 * @returns {string[]}
 */
export function overridableKeysFor(parentDef = null) {
  const keys = [...overridableMaterialKeys()];
  if (!parentDef) return keys;
  const physical = parentDef.shadingModel === 'physical';
  return physical ? keys : keys.filter((k) => !PHYSICAL_ONLY.has(k));
}

function diag(code, message, extra = {}) {
  return { code, message, ...extra };
}

/**
 * Why a parent cannot be used, or null when it is fine.
 * @param {{ id?: string }} instanceDef
 * @param {object|null|undefined} parentDef the definition found for `instanceDef.parentId`
 */
export function parentProblem(instanceDef, parentDef) {
  const parentId = instanceDef?.parentId;
  if (!parentId) return null;
  if (parentId === instanceDef.id) {
    return diag(INSTANCE_DIAGNOSTICS.SELF_PARENT, 'A material cannot be its own parent.');
  }
  if (!parentDef) {
    return diag(
      INSTANCE_DIAGNOSTICS.MISSING_PARENT,
      `Parent material "${parentId}" was not found; using default values.`,
      { parentId },
    );
  }
  if (isMaterialInstance(parentDef)) {
    return diag(
      INSTANCE_DIAGNOSTICS.PARENT_IS_INSTANCE,
      'The parent is itself an instance. An instance must use a standalone material as its parent.',
      { parentId },
    );
  }
  return null;
}

/**
 * Flatten an instance and its parent into an effective definition.
 * A standalone material is returned unchanged with no diagnostics.
 *
 * The result keeps `parentId` and `overrides` so editors can still tell it is an instance.
 * `shadingModel` and the legacy flags always come from the parent.
 *
 * @param {object} instanceDef
 * @param {object|null|undefined} parentDef
 * @returns {{ definition: object, diagnostics: object[] }}
 */
export function resolveMaterialInstance(instanceDef, parentDef) {
  if (!isMaterialInstance(instanceDef)) return { definition: instanceDef, diagnostics: [] };

  const diagnostics = [];
  const problem = parentProblem(instanceDef, parentDef);
  if (problem) diagnostics.push(problem);
  const base = problem ? null : normalizeMaterialDefinition(parentDef);

  const allowed = new Set(overridableKeysFor(base));
  const applied = {};
  const ignored = [];
  for (const [key, value] of Object.entries(instanceDef.overrides || {})) {
    if (allowed.has(key)) applied[key] = value;
    else ignored.push(key);
  }
  if (ignored.length) {
    diagnostics.push(diag(
      INSTANCE_DIAGNOSTICS.OVERRIDE_IGNORED,
      `Ignored overrides that do not apply to the parent: ${ignored.join(', ')}.`,
      { keys: ignored },
    ));
  }

  // A fresh object, not the parent: nothing here may alias the parent's nested values.
  const source = base ? JSON.parse(JSON.stringify(base)) : {};
  const definition = createMaterialDefinition({
    ...source,
    // Infinity is not JSON-safe; restore it from the parent when the clone dropped it.
    attenuationDistance: base ? base.attenuationDistance : undefined,
    ...applied,
    id: instanceDef.id,
    name: instanceDef.name,
    parentId: instanceDef.parentId,
    overrides: instanceDef.overrides,
    shadingModel: base ? base.shadingModel : 'standard',
    previewPath: instanceDef.previewPath,
    createdAt: instanceDef.createdAt,
    updatedAt: Math.max(Number(instanceDef.updatedAt) || 0, Number(base?.updatedAt) || 0) || undefined,
  });
  return { definition, diagnostics };
}

/**
 * Resolve a definition through a lookup. Convenience over resolveMaterialInstance for callers that
 * hold a map or a loader instead of the parent itself.
 * @param {object|null} def
 * @param {(id: string) => object|null|undefined} getDefinition synchronous lookup of a raw definition
 */
export function resolveMaterialDefinition(def, getDefinition) {
  if (!isMaterialInstance(def)) return { definition: def, diagnostics: [] };
  return resolveMaterialInstance(def, getDefinition(def.parentId));
}

/**
 * Save-time check. Unlike resolve, this is for rejecting a bad edit, not for loading.
 * @param {object} def candidate definition (instance or standalone)
 * @param {(id: string) => object|null|undefined} getDefinition raw definition lookup
 * @returns {{ ok: boolean, diagnostics: object[] }}
 */
export function validateMaterialInstance(def, getDefinition) {
  if (!isMaterialInstance(def)) return { ok: true, diagnostics: [] };
  const problem = parentProblem(def, getDefinition(def.parentId));
  return problem ? { ok: false, diagnostics: [problem] } : { ok: true, diagnostics: [] };
}

/**
 * A new instance of a standalone material. Overrides are filtered to what the parent allows.
 * @param {object} parentDef
 * @param {{ name?: string, overrides?: object, id?: string }} [options]
 */
export function createMaterialInstance(parentDef, { name, overrides = {}, id } = {}) {
  if (!parentDef?.id) throw new Error('A material instance needs a parent material.');
  if (isMaterialInstance(parentDef)) {
    throw new Error('A material instance must use a standalone material as its parent.');
  }
  const allowed = new Set(overridableKeysFor(parentDef));
  const kept = {};
  for (const [key, value] of Object.entries(overrides)) {
    if (allowed.has(key)) kept[key] = value;
  }
  return createMaterialDefinition({
    ...(id ? { id } : {}),
    name: name || `${parentDef.name || 'Material'} Instance`,
    shadingModel: parentDef.shadingModel,
    parentId: parentDef.id,
    overrides: kept,
  });
}

function sameValue(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a === 'object' || typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

/**
 * Overridable fields whose values differ between two standalone materials. The guided "Convert to
 * instance of..." shows this before anything is changed, and the duplicate analysis groups by it.
 * @returns {{ key: string, from: any, to: any }[]} `from` is `candidate`'s value, `to` the parent's.
 */
export function diffMaterialFields(candidate, parentDef) {
  const a = normalizeMaterialDefinition(candidate);
  const b = normalizeMaterialDefinition(parentDef);
  if (!a || !b) return [];
  const out = [];
  for (const key of overridableKeysFor(b)) {
    if (!sameValue(a[key], b[key])) out.push({ key, from: a[key], to: b[key] });
  }
  return out;
}

/**
 * Overrides that turn `parentDef` into `candidate`: its differing fields, with the candidate's values.
 * Fails (returns null) when the shading models differ, because that cannot be an override.
 */
export function overridesFromDiff(candidate, parentDef) {
  if (!candidate || !parentDef) return null;
  if (candidate.shadingModel !== parentDef.shadingModel) return null;
  const overrides = {};
  for (const { key, from } of diffMaterialFields(candidate, parentDef)) overrides[key] = from;
  return overrides;
}

/** Remove one override so the field follows the parent again. Returns a new definition. */
export function resetOverride(instanceDef, key) {
  if (!isMaterialInstance(instanceDef)) return instanceDef;
  const { [key]: _removed, ...rest } = instanceDef.overrides || {};
  return { ...instanceDef, overrides: rest };
}

/** Remove every override. Returns a new definition. */
export function resetAllOverrides(instanceDef) {
  if (!isMaterialInstance(instanceDef)) return instanceDef;
  return { ...instanceDef, overrides: {} };
}

/**
 * Set one override from an edited effective value. If the value equals the parent's, the override
 * is dropped instead (so "overridden" always means "different from the parent").
 */
export function setOverride(instanceDef, key, value, parentDef) {
  if (!isMaterialInstance(instanceDef)) return instanceDef;
  if (!overridableKeysFor(parentDef).includes(key)) return instanceDef;
  const normalizedParent = normalizeMaterialDefinition(parentDef);
  if (normalizedParent && sameValue(value, normalizedParent[key])) {
    return resetOverride(instanceDef, key);
  }
  return { ...instanceDef, overrides: { ...(instanceDef.overrides || {}), [key]: value } };
}

/**
 * Editing support: the editors show and edit the *effective* values, while the saved asset keeps only
 * overrides. `applyInstanceEdit` turns a form change on the effective draft back into overrides.
 * `shadingModel` and `parentId` are never changed by an edit.
 * @param {object} prev effective draft before the edit
 * @param {object} next effective draft after the edit
 * @param {object|null} parentDef raw parent definition
 */
export function applyInstanceEdit(prev, next, parentDef) {
  if (!isMaterialInstance(prev) || !next) return next;
  let out = {
    ...next,
    parentId: prev.parentId,
    shadingModel: prev.shadingModel,
    overrides: { ...(prev.overrides || {}) },
  };
  for (const key of overridableKeysFor(parentDef)) {
    if (!sameValue(prev[key], next[key])) out = setOverride(out, key, next[key], parentDef);
  }
  return out;
}

/** Re-derive the effective values of an instance draft from its overrides (after a reset). */
export function rebaseInstanceDraft(draft, parentDef) {
  if (!isMaterialInstance(draft)) return draft;
  return resolveMaterialInstance(draft, parentDef).definition;
}

/**
 * The fields an instance overrides, with the parent's value for "reset" displays.
 * @returns {{ key: string, value: any, parentValue: any }[]}
 */
export function listOverrides(instanceDef, parentDef) {
  if (!isMaterialInstance(instanceDef)) return [];
  const parent = parentDef ? normalizeMaterialDefinition(parentDef) : null;
  return Object.keys(instanceDef.overrides || {}).map((key) => ({
    key,
    value: instanceDef.overrides[key],
    parentValue: parent ? parent[key] : undefined,
  }));
}
