import { wouldCreatePrefabCycle } from '../../prefabs/prefabOps.js';

async function loadPrefabDefinitionChain(getPrefabDefinition, startId) {
  const defs = {};
  const stack = [startId];
  while (stack.length) {
    const id = stack.pop();
    if (!id || Object.prototype.hasOwnProperty.call(defs, id)) continue;
    const raw = getPrefabDefinition ? await getPrefabDefinition(id) : null;
    defs[id] = raw || null;
    if (!raw) continue;
    for (const nestedId of raw.nestedPrefabIds || []) stack.push(nestedId);
    for (const actor of raw.actors || []) {
      if (actor?.prefab?.prefabId) stack.push(actor.prefab.prefabId);
    }
  }
  return defs;
}

/** Refusal message when dropping `dropId` into the open prefab `prefabId` would nest it in itself. */
export async function prefabNestingRefusal(prefabId, dropId, getPrefabDefinition) {
  if (!prefabId) return null;
  const defs = await loadPrefabDefinitionChain(getPrefabDefinition, dropId);
  return wouldCreatePrefabCycle(prefabId, [dropId], (id) => defs[id])
    ? 'That prefab cannot nest inside itself.'
    : null;
}
