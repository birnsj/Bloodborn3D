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
import { clonePrefabSockets } from '../prefabs/prefabSockets.js';
import { validPrefabParentIds } from '../prefabs/prefabSocketParenting.js';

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

function remapSocketParents(sockets, idMap) {
  return clonePrefabSockets(sockets).map((socket) => ({
    ...socket,
    parentId: socket.parentId ? (idMap.get(socket.parentId) || socket.parentId) : null,
  }));
}

/**
 * Place Prefab source actors into a world for editing. Does not stamp instance
 * links to the Character Prefab itself, so a later save cannot nest the Prefab in itself.
 * @returns {{ actors: object[], idMap: Map<string, string> }}
 */
export function placePrefabSourceActors(definition, world) {
  const def = normalizePrefabDefinition(definition);
  if (!def || !world) return { actors: [], idMap: new Map() };
  const idMap = new Map();
  for (const tpl of def.actors) {
    idMap.set(tpl.id, createId('actor'));
  }
  const placed = [];
  for (const tpl of def.actors) {
    const json = structuredClone(tpl);
    json.id = idMap.get(tpl.id);
    json.parentId = tpl.parentId
      ? (idMap.get(tpl.parentId) || (def.sockets.some((socket) => socket.id === tpl.parentId) ? tpl.parentId : null))
      : null;
    const actor = Actor.fromJSON(json, createComponentFromJSON);
    world.addActor(actor);
    placed.push(actor);
  }
  return { actors: placed, idMap };
}

export function prefabFromWorld(world, { id, name, sockets } = {}) {
  const prefabId = id || createId('prefab');
  const actors = (world?.actors || []).map((actor) => {
    const json = actor.toJSON();
    if (json.prefab?.prefabId) {
      json.prefab = {
        prefabId: json.prefab.prefabId,
        templateId: json.prefab.templateId || null,
        isRoot: Boolean(json.prefab.isRoot),
      };
    } else {
      delete json.prefab;
    }
    delete json.authoringLayerId;
    return json;
  });
  const ids = validPrefabParentIds(actors, sockets);
  for (const actor of actors) {
    if (actor.parentId && !ids.has(String(actor.parentId))) actor.parentId = null;
  }
  const nested = new Set();
  for (const actor of actors) {
    const pid = actor.prefab?.prefabId;
    if (pid) nested.add(String(pid));
  }
  return normalizePrefabDefinition({
    ...createEmptyCharacterPrefab({ id: prefabId, name }),
    actors,
    sockets: clonePrefabSockets(sockets),
    rootTemplateIds: actors.filter((actor) => !actor.parentId).map((actor) => actor.id),
    nestedPrefabIds: [...nested],
  });
}

export function levelDataFromPrefab(definition, name) {
  const loaded = characterPrefabEditState(definition, name);
  return loaded.level;
}

/** Actors plus remapped sockets for Avatars editing. */
export function characterPrefabEditState(definition, name) {
  const world = new World({ name: name || 'Character', schemaVersion: 2 });
  const { idMap } = placePrefabSourceActors(definition, world);
  const def = normalizePrefabDefinition(definition);
  const sockets = remapSocketParents(def?.sockets, idMap);
  world.sockets = sockets;
  return {
    level: {
      schemaVersion: 2,
      name: name || 'Character',
      actors: world.actors.map((actor) => actor.toJSON()),
      sockets,
    },
    sockets,
  };
}
