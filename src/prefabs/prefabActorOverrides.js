/**
 * Sparse actor overrides for child prefabs. Engine-neutral and pure.
 *
 * A child stores only what differs from its parent, so the rest keeps inheriting:
 *   actor.<templateId>.<field>                       name, parentId, position, rotation, ...
 *   actor.<templateId>.component.<Type>.<field>      one component field
 *   actor.<templateId>.component.<Type>              component added (object) or removed (null)
 *   actorAdd.<templateId>                            an actor only the child has
 *   actorRemove.<templateId>                         a parent actor the child drops
 * Component fields keep their names at the end of the key, so the asset dependency graph
 * reads `...characterId` like any other reference.
 */
import { Actor } from '../core/Actor.js';
import { createComponentFromJSON } from '../components/componentRegistry.js';

const TRANSFORM_KEYS = Object.freeze(['position', 'rotation', 'scale']);

export function isActorOverrideKey(key) {
  return /^actor(Add|Remove)?\./.test(String(key || ''));
}

/** The shape an actor has after a load and save, so file formatting never counts as a change. */
function canonicalActor(json) {
  const out = Actor.fromJSON(structuredClone(json), createComponentFromJSON).toJSON();
  delete out.authoringLayerId;
  if (out.prefab) {
    const { prefabId, templateId, isRoot } = out.prefab;
    out.prefab = { prefabId, templateId, isRoot };
  }
  return out;
}

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

const same = (a, b) => stable(a) === stable(b);

const byType = (components) => new Map(components.map((c) => [c.type, c]));

function diffComponents(prefix, before, after, out) {
  const was = byType(before);
  const now = byType(after);
  // Types are the address; with duplicates there is no safe one, so keep the whole list.
  if (was.size !== before.length || now.size !== after.length) {
    const strip = (list) => list.map(({ id: _id, ...rest }) => rest);
    if (!same(strip(before), strip(after))) out[`${prefix}components`] = after;
    return;
  }
  for (const type of new Set([...was.keys(), ...now.keys()])) {
    const a = was.get(type);
    const b = now.get(type);
    if (!a || !b) {
      out[`${prefix}component.${type}`] = b || null;
      continue;
    }
    for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (field === 'id' || field === 'type' || same(a[field], b[field])) continue;
      out[`${prefix}component.${type}.${field}`] = b[field] ?? null;
    }
  }
}

function diffActor(before, after, out) {
  const prefix = `actor.${after.id}.`;
  for (const field of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (field === 'id' || field === 'components' || field === 'transform') continue;
    if (!same(before[field], after[field])) out[`${prefix}${field}`] = after[field] ?? null;
  }
  for (const field of TRANSFORM_KEYS) {
    if (!same(before.transform[field], after.transform[field])) {
      out[`${prefix}${field}`] = after.transform[field];
    }
  }
  diffComponents(prefix, before.components, after.components, out);
}

/** Override entries that turn `parentActors` into `childActors`. */
export function diffPrefabActors(parentActors = [], childActors = []) {
  const out = {};
  const parentById = new Map(parentActors.map((a) => [a.id, a]));
  const childIds = new Set(childActors.map((a) => a.id));
  for (const child of childActors) {
    const parent = parentById.get(child.id);
    if (parent) diffActor(canonicalActor(parent), canonicalActor(child), out);
    else out[`actorAdd.${child.id}`] = canonicalActor(child);
  }
  for (const id of parentById.keys()) {
    if (!childIds.has(id)) out[`actorRemove.${id}`] = true;
  }
  return out;
}

function parseKey(key) {
  const [head, templateId, ...rest] = String(key).split('.');
  return { head, templateId, rest };
}

function applyToActor(actor, path, value) {
  const [field, type, componentField] = path;
  if (TRANSFORM_KEYS.includes(field)) {
    actor.transform = { ...actor.transform, [field]: structuredClone(value) };
    return;
  }
  if (field !== 'component') {
    actor[field] = structuredClone(value);
    return;
  }
  const components = actor.components || [];
  const index = components.findIndex((c) => c.type === type);
  if (componentField) {
    // The parent dropped this component: the child's field has nothing left to change.
    if (index >= 0) components[index] = { ...components[index], [componentField]: structuredClone(value) };
  } else if (value == null) {
    if (index >= 0) components.splice(index, 1);
  } else if (index >= 0) {
    components[index] = structuredClone(value);
  } else {
    components.push(structuredClone(value));
  }
  actor.components = components;
}

/** Parent actors with the child's changes applied. Changes to actors the parent no longer has are inert. */
export function applyPrefabActorOverrides(parentActors = [], overrides = {}) {
  const actors = structuredClone(parentActors);
  const byId = new Map(actors.map((a) => [a.id, a]));
  const removed = new Set();
  const added = [];
  for (const [key, value] of Object.entries(overrides)) {
    if (!isActorOverrideKey(key)) continue;
    const { head, templateId, rest } = parseKey(key);
    if (head === 'actorRemove') removed.add(templateId);
    else if (head === 'actorAdd') {
      if (!byId.has(templateId)) added.push(structuredClone(value));
    } else if (byId.has(templateId)) {
      applyToActor(byId.get(templateId), rest, value);
    }
  }
  return [...actors.filter((a) => !removed.has(a.id)), ...added];
}

/** Root order: the parent's roots that are still roots, then any other unparented actor. */
export function mergedRootTemplateIds(parentRootIds = [], actors = []) {
  const roots = actors.filter((a) => !a.parentId).map((a) => a.id);
  const isRoot = new Set(roots);
  const kept = parentRootIds.filter((id) => isRoot.has(id));
  return [...kept, ...roots.filter((id) => !kept.includes(id))];
}

/** Readable text for an override row, e.g. "Slide · StaticMesh · materialId". */
export function prefabOverrideLabel(key, ...actorLists) {
  if (!isActorOverrideKey(key)) return key;
  const { head, templateId, rest } = parseKey(key);
  const name = actorLists.flat().find((a) => a?.id === templateId)?.name || templateId;
  if (head === 'actorAdd') return `${name} · added`;
  if (head === 'actorRemove') return `${name} · removed`;
  return [name, ...rest.filter((part) => part !== 'component')].join(' · ');
}
