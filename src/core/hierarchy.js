import { matrixToTransform, mat4Invert, mat4Multiply, transformToMatrix } from './math3d.js';

/**
 * Hierarchy helpers. Actor.transform is always LOCAL relative to parent
 * (or world if parentId is null). A parentId may also name a prefab socket
 * stored on `world.sockets`.
 */

function worldSocket(world, socketId) {
  if (!world || !socketId || !Array.isArray(world.sockets)) return null;
  return world.sockets.find((socket) => socket.id === socketId) || null;
}

function socketTransform(socket) {
  return {
    position: socket?.position || { x: 0, y: 0, z: 0 },
    rotation: socket?.rotation || { x: 0, y: 0, z: 0 },
    scale: socket?.scale || { x: 1, y: 1, z: 1 },
  };
}

export function getParent(actor, world) {
  if (!actor?.parentId || !world) return null;
  return world.getActor(actor.parentId);
}

export function getParentSocket(actor, world) {
  if (!actor?.parentId || !world) return null;
  if (world.getActor(actor.parentId)) return null;
  return worldSocket(world, actor.parentId);
}

export function getChildren(actorId, world) {
  if (!world) return [];
  return world.actors.filter((a) => a.parentId === actorId);
}

/** Actor children plus actors parented to sockets that belong to this actor. */
export function getAttachedChildren(actorId, world) {
  const children = getChildren(actorId, world);
  if (!world || !actorId) return children;
  const extra = [];
  for (const socket of world.sockets || []) {
    if (socket.parentId !== actorId) continue;
    extra.push(...world.actors.filter((actor) => actor.parentId === socket.id));
  }
  return extra.length ? [...children, ...extra] : children;
}

export function getDescendants(actorId, world) {
  const result = [];
  const stack = [...getAttachedChildren(actorId, world)];
  while (stack.length) {
    const child = stack.pop();
    result.push(child);
    stack.push(...getAttachedChildren(child.id, world));
  }
  return result;
}

export function getAncestors(actor, world) {
  const result = [];
  let parentId = actor?.parentId || null;
  const seen = new Set();
  while (parentId) {
    if (seen.has(parentId)) break;
    seen.add(parentId);
    const parentActor = world?.getActor?.(parentId);
    if (parentActor) {
      result.push(parentActor);
      parentId = parentActor.parentId;
      continue;
    }
    parentId = worldSocket(world, parentId)?.parentId || null;
  }
  return result;
}

export function getRootActors(world) {
  if (!world) return [];
  return world.actors.filter((a) => !a.parentId);
}

function parentChainIds(startParentId, world) {
  const ids = [];
  let parentId = startParentId;
  const seen = new Set();
  while (parentId) {
    if (seen.has(parentId)) break;
    seen.add(parentId);
    ids.push(parentId);
    const actor = world.getActor(parentId);
    if (actor) {
      parentId = actor.parentId;
      continue;
    }
    const socket = worldSocket(world, parentId);
    parentId = socket?.parentId || null;
  }
  return ids;
}

/** True if making `actorId` a child of `newParentId` would create a cycle. */
export function wouldCreateCycle(actorId, newParentId, world) {
  if (!newParentId) return false;
  if (actorId === newParentId) return true;
  return parentChainIds(newParentId, world).includes(actorId)
    || descendantIdsThroughSockets(actorId, world).includes(newParentId);
}

function descendantIdsThroughSockets(actorId, world) {
  const ids = [];
  const stack = [...getChildren(actorId, world)];
  for (const socket of world?.sockets || []) {
    if (socket.parentId === actorId) {
      stack.push(...(world.actors || []).filter((actor) => actor.parentId === socket.id));
    }
  }
  const seen = new Set();
  while (stack.length) {
    const child = stack.pop();
    if (!child || seen.has(child.id)) continue;
    seen.add(child.id);
    ids.push(child.id);
    stack.push(...getChildren(child.id, world));
    for (const socket of world?.sockets || []) {
      if (socket.parentId === child.id) {
        ids.push(socket.id);
        stack.push(...(world.actors || []).filter((actor) => actor.parentId === socket.id));
      }
    }
  }
  return ids;
}

export function getWorldMatrix(actor, world) {
  let matrix = transformToMatrix(actor.transform);
  let parentId = actor?.parentId || null;
  const seen = new Set([actor.id]);
  while (parentId) {
    if (seen.has(parentId)) break;
    seen.add(parentId);
    const parentActor = world.getActor(parentId);
    if (parentActor) {
      matrix = mat4Multiply(transformToMatrix(parentActor.transform), matrix);
      parentId = parentActor.parentId;
      continue;
    }
    const socket = worldSocket(world, parentId);
    if (!socket) break;
    matrix = mat4Multiply(transformToMatrix(socketTransform(socket)), matrix);
    parentId = socket.parentId;
  }
  return matrix;
}

export function getWorldTransform(actor, world) {
  return matrixToTransform(getWorldMatrix(actor, world));
}

/**
 * Set actor local transform so its world transform equals `worldTransform`.
 */
export function setWorldTransform(actor, worldTransform, world) {
  const parent = getParent(actor, world);
  const parentSocket = parent ? null : getParentSocket(actor, world);
  if (!parent && !parentSocket) {
    actor.transform.copyFrom(worldTransform);
    return actor.transform;
  }
  const parentWorld = parent
    ? getWorldMatrix(parent, world)
    : getSocketWorldMatrix(parentSocket, world);
  const parentInv = mat4Invert(parentWorld);
  const desired = transformToMatrix(worldTransform);
  const local = mat4Multiply(parentInv, desired);
  actor.transform.copyFrom(matrixToTransform(local));
  return actor.transform;
}

function getSocketWorldMatrix(socket, world) {
  let matrix = transformToMatrix(socketTransform(socket));
  let parentId = socket?.parentId || null;
  const seen = new Set([socket?.id].filter(Boolean));
  while (parentId) {
    if (seen.has(parentId)) break;
    seen.add(parentId);
    const parentActor = world.getActor(parentId);
    if (parentActor) {
      matrix = mat4Multiply(getWorldMatrix(parentActor, world), matrix);
      break;
    }
    const parentSocket = worldSocket(world, parentId);
    if (!parentSocket) break;
    matrix = mat4Multiply(transformToMatrix(socketTransform(parentSocket)), matrix);
    parentId = parentSocket.parentId;
  }
  return matrix;
}

/**
 * Reparent actor under newParentId (or null), preserving world transform.
 */
export function reparentActor(actor, newParentId, world) {
  const nextParent = newParentId || null;
  if (actor.parentId === nextParent) return { ok: true, changed: false };
  if (nextParent && !world.getActor(nextParent) && !worldSocket(world, nextParent)) {
    return { ok: false, error: 'Parent actor not found' };
  }
  if (wouldCreateCycle(actor.id, nextParent, world)) {
    return { ok: false, error: 'Circular parenting rejected' };
  }

  const worldXform = getWorldTransform(actor, world);
  actor.parentId = nextParent;
  setWorldTransform(actor, worldXform, world);
  return { ok: true, changed: true };
}

/** Effective visibility (self and all ancestors). */
export function isEffectivelyVisible(actor, world) {
  if (actor.visible === false) return false;
  for (const ancestor of getAncestors(actor, world)) {
    if (ancestor.visible === false) return false;
  }
  return true;
}

/** Effective lock (self or any ancestor). */
export function isEffectivelyLocked(actor, world) {
  if (actor.locked) return true;
  for (const ancestor of getAncestors(actor, world)) {
    if (ancestor.locked) return true;
  }
  return false;
}

