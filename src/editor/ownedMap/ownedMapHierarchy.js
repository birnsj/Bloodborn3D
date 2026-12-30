/**
 * Owned-map hierarchy helpers. Actors keep local transforms and parentId.
 */
import { getChildren, getRootActors, wouldCreateCycle } from '../../core/hierarchy.js';
import { getWorldSocket, socketChildActors, wouldCreateSocketParentCycle } from '../../prefabs/prefabSocketParenting.js';
import { LIST_DROP_AFTER, LIST_DROP_BEFORE, LIST_DROP_INTO } from '../dnd/listDropEdge.js';

export function ownedMapActorKind(actor) {
  if (!actor) return 'actor';
  if (actor.prefab?.prefabId) return 'prefab';
  if (actor.getComponent?.('Cell')) return 'folder';
  if (actor.getComponent?.('StaticMesh')) {
    return (Array.isArray(actor.tags) && actor.tags.includes('skeletal')) ? 'skeletal' : 'mesh';
  }
  if (actor.getComponent?.('ParticleEmitter')) return 'fx';
  if (actor.getComponent?.('NpcCharacter')) return 'npc';
  if (actor.getComponent?.('PrimitiveMesh')) return 'shape';
  return actor.components?.[0]?.type?.toLowerCase() || 'actor';
}

/** First unused map name: `Box`, then `Box 1`, `Box 2`, … */
export function nextOwnedMapActorName(world, baseName) {
  const base = String(baseName || '').trim() || 'Actor';
  const used = new Set((world?.actors || []).map((actor) => actor.name));
  if (!used.has(base)) return base;
  for (let n = 1; n < 10000; n += 1) {
    const candidate = `${base} ${n}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${base} ${Date.now()}`;
}

export function visibleOwnedMapActorIds(world, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle || !world) return null;
  const ids = new Set();
  for (const actor of world.actors || []) {
    const name = String(actor.name || '').toLowerCase();
    const id = String(actor.id || '').toLowerCase();
    const kind = ownedMapActorKind(actor);
    if (!name.includes(needle) && !id.includes(needle) && !kind.includes(needle)) continue;
    ids.add(actor.id);
    let parentId = actor.parentId;
    const seen = new Set();
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      ids.add(parentId);
      parentId = world.getActor(parentId)?.parentId
        || getWorldSocket(world, parentId)?.parentId
        || null;
    }
  }
  return ids;
}

export function ownedMapHierarchyRoots(world) {
  return getRootActors(world);
}

export function ownedMapHierarchyChildren(world, parentId) {
  return getChildren(parentId, world);
}

export function ownedMapActorsWithChildren(world) {
  const ids = new Set();
  for (const actor of world?.actors || []) {
    if (getChildren(actor.id, world).length) ids.add(actor.id);
  }
  return ids;
}

export function nestedOwnedMapActorsWithChildren(world) {
  const ids = ownedMapActorsWithChildren(world);
  for (const root of getRootActors(world)) ids.delete(root.id);
  return ids;
}

/**
 * Plan a hierarchy drop. `into` parents under the target. Before/after keep
 * the target's parent and move the dragged actor beside it.
 */
export function planOwnedMapActorPlace(world, dragId, { targetId, edge } = {}) {
  if (!world || !dragId || !targetId || dragId === targetId) return null;
  const drag = world.getActor(dragId);
  const target = world.getActor(targetId);
  if (!drag || !target) return null;

  const nextParentId = edge === LIST_DROP_INTO ? target.id : (target.parentId || null);
  if (nextParentId && wouldCreateCycle(dragId, nextParentId, world)) return null;

  const ids = world.actors.map((actor) => actor.id).filter((id) => id !== dragId);
  if (edge === LIST_DROP_INTO) {
    ids.push(dragId);
  } else {
    const at = ids.indexOf(targetId);
    if (at < 0) return null;
    ids.splice(edge === LIST_DROP_BEFORE ? at : at + 1, 0, dragId);
  }
  if (ids.length !== world.actors.length) return null;
  if (ids.every((id, i) => id === world.actors[i].id) && (drag.parentId || null) === nextParentId) {
    return null;
  }
  return {
    parentId: nextParentId,
    afterIds: ids,
    edge: edge || LIST_DROP_AFTER,
  };
}

export function planOwnedMapSocketPlace(world, dragId, socketId) {
  if (!world || !dragId || !socketId) return null;
  const drag = world.getActor(dragId);
  const socket = getWorldSocket(world, socketId);
  if (!drag || !socket) return null;
  if (wouldCreateCycle(dragId, socketId, world) || wouldCreateSocketParentCycle(dragId, socket, world)) {
    return null;
  }
  if ((drag.parentId || null) === socketId) return null;
  return {
    parentId: socketId,
    afterIds: world.actors.map((actor) => actor.id),
    edge: 'into',
    snapIdentity: true,
    socketId,
  };
}

export function ownedMapSocketChildren(world, socketId) {
  return socketChildActors(world, socketId);
}
