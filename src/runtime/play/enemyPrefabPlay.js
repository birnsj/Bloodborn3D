/**
 * Resolve whether a placed prefab instance is an Enemy.
 * Editor Play returns the raw child; the player returns the flattened definition.
 */

import { loadResolvedPrefabDefinition } from './playPlayerPossession.js';

export async function resolveEnemyPrefab(prefabId, getPrefabDefinition) {
  if (!prefabId) return null;
  const loaded = await loadResolvedPrefabDefinition(prefabId, getPrefabDefinition, 'Enemy prefab');
  return loaded.definition?.enemy ? loaded.definition : null;
}

export function listEnemyInstanceRoots(world) {
  const roots = [];
  for (const actor of world?.actors || []) {
    if (!actor?.prefab?.isRoot || !actor.prefab.prefabId || !actor.prefab.instanceId) continue;
    roots.push(actor);
  }
  return roots;
}
