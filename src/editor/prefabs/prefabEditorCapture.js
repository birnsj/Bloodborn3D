/**
 * Capture the Prefab Editor owned map back into a prefab definition.
 * Template ids stay the actor ids loaded from the prefab source.
 */
import { normalizePrefabDefinition } from '../../prefabs/PrefabDefinition.js';

export function capturePrefabActorsFromWorld(world, sockets = []) {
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
  const ids = new Set(actors.map((a) => String(a.id)));
  for (const socket of sockets || []) {
    if (socket?.id) ids.add(String(socket.id));
  }
  for (const actor of actors) {
    if (actor.parentId && !ids.has(String(actor.parentId))) actor.parentId = null;
  }
  const rootTemplateIds = actors.filter((a) => !a.parentId).map((a) => a.id);
  const nestedPrefabIds = [];
  const nested = new Set();
  for (const actor of actors) {
    const pid = actor.prefab?.prefabId;
    if (pid) nested.add(String(pid));
  }
  nestedPrefabIds.push(...nested);
  return { actors, rootTemplateIds, nestedPrefabIds };
}

export function prefabDefinitionFromOwnedWorld(world, base) {
  const captured = capturePrefabActorsFromWorld(world, base?.sockets);
  return normalizePrefabDefinition({
    ...base,
    actors: captured.actors,
    rootTemplateIds: captured.rootTemplateIds,
    nestedPrefabIds: captured.nestedPrefabIds,
  });
}
