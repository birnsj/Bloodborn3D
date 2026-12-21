/**
 * Character-owned Prefabs. Characters are global (`public/characters`), so each
 * Character Prefab lives beside them rather than in a project's Prefabs folder.
 * The Character document keeps mesh / play / pawn / ragdoll and points at prefabId.
 */
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { createId } from '../core/ids.js';
import { createComponentFromJSON } from '../components/componentRegistry.js';
import {
  createEmptyPrefabDefinition,
  normalizePrefabDefinition,
} from '../prefabs/PrefabDefinition.js';
import { createPrefabFromActors } from '../prefabs/prefabOps.js';

export function ownedCharacterPrefabId(characterId) {
  const id = String(characterId || '').trim();
  return id ? `prefab_${id}` : null;
}

export function characterPrefabRelPath(prefabId) {
  const id = String(prefabId || '').trim();
  if (!id) return null;
  return `characters/prefabs/${id}.json`;
}

export function isCharacterPrefabPath(relPath) {
  const rel = String(relPath || '').replace(/\\/g, '/');
  return /^characters\/prefabs\/[A-Za-z0-9_.-]+\.json$/.test(rel);
}

export function createEmptyCharacterPrefab({ id, name } = {}) {
  return createEmptyPrefabDefinition({
    id: id || null,
    name: name || 'Character',
  });
}

/** Convert a leftover character map (level JSON) into a Prefab definition. */
export function characterPrefabFromMap(mapData, { id, name } = {}) {
  const prefabId = id || null;
  const world = new World({ name: name || prefabId || 'Character', schemaVersion: 2 });
  const actors = Array.isArray(mapData?.actors) ? mapData.actors : [];
  for (const actorJson of actors) {
    if (!actorJson?.id) continue;
    world.addActor(Actor.fromJSON(actorJson, createComponentFromJSON));
  }
  return prefabFromWorld(world, { id: prefabId, name });
}

/**
 * Place Prefab source actors into a world for editing. Does not stamp instance
 * links to the Character Prefab itself, so a later save cannot nest the Prefab in itself.
 */
export function placePrefabSourceActors(definition, world) {
  const def = normalizePrefabDefinition(definition);
  if (!def || !world) return [];
  const idMap = new Map();
  for (const tpl of def.actors) {
    idMap.set(tpl.id, createId('actor'));
  }
  const placed = [];
  for (const tpl of def.actors) {
    const json = structuredClone(tpl);
    json.id = idMap.get(tpl.id);
    json.parentId = tpl.parentId ? (idMap.get(tpl.parentId) || null) : null;
    const actor = Actor.fromJSON(json, createComponentFromJSON);
    world.addActor(actor);
    placed.push(actor);
  }
  return placed;
}

export function prefabFromWorld(world, { id, name } = {}) {
  const prefabId = id || createId('prefab');
  const actorIds = (world?.actors || []).map((actor) => actor.id);
  if (!actorIds.length) {
    return createEmptyCharacterPrefab({ id: prefabId, name });
  }
  const created = createPrefabFromActors(world, actorIds, { id: prefabId, name });
  if (!created.ok) {
    throw new Error(created.error || 'Could not save the Character Prefab');
  }
  return created.definition;
}

export function levelDataFromPrefab(definition, name) {
  const world = new World({ name: name || 'Character', schemaVersion: 2 });
  placePrefabSourceActors(definition, world);
  return {
    schemaVersion: 2,
    name: name || 'Character',
    actors: world.actors.map((actor) => actor.toJSON()),
  };
}
