/**
 * Prefab socket parenting. An actor parentId may name another actor or a socket.
 * Sockets still parent only to actors. Instance sockets use deterministic ids so
 * two placements of the same prefab keep distinct attach points.
 */
import { clonePrefabSockets, normalizePrefabSockets } from './prefabSockets.js';

export const IDENTITY_LOCAL_TRANSFORM = Object.freeze({
  position: Object.freeze({ x: 0, y: 0, z: 0 }),
  rotation: Object.freeze({ x: 0, y: 0, z: 0 }),
  scale: Object.freeze({ x: 1, y: 1, z: 1 }),
});

export function instanceSocketId(instanceId, templateSocketId) {
  const instance = String(instanceId || '').trim();
  const socket = String(templateSocketId || '').trim();
  if (!instance || !socket) return socket || null;
  return `${instance}::${socket}`;
}

export function worldSockets(world) {
  return Array.isArray(world?.sockets) ? world.sockets : [];
}

export function getWorldSocket(world, socketId) {
  if (!world || !socketId) return null;
  return worldSockets(world).find((socket) => socket.id === socketId) || null;
}

export function socketChildActors(world, socketId) {
  if (!world || !socketId) return [];
  return (world.actors || []).filter((actor) => actor.parentId === socketId);
}

export function actorParentSocket(actor, world) {
  return getWorldSocket(world, actor?.parentId);
}

export function wouldCreateSocketParentCycle(actorId, socket, world) {
  if (!actorId || !socket || !world) return false;
  if (socketChildActors(world, socket.id).some((child) => child.id === actorId)) return false;
  let parentId = socket.parentId;
  const seen = new Set();
  while (parentId) {
    if (parentId === actorId) return true;
    if (seen.has(parentId)) return true;
    seen.add(parentId);
    const parentActor = world.getActor(parentId);
    if (parentActor) {
      parentId = parentActor.parentId;
      continue;
    }
    const parentSocket = getWorldSocket(world, parentId);
    parentId = parentSocket?.parentId || null;
  }
  return socketChildIsAncestor(actorId, socket.id, world);
}

function socketChildIsAncestor(actorId, socketId, world) {
  const stack = [...socketChildActors(world, socketId)];
  const seen = new Set();
  while (stack.length) {
    const child = stack.pop();
    if (!child || seen.has(child.id)) continue;
    seen.add(child.id);
    if (child.id === actorId) return true;
    for (const nested of world.actors || []) {
      if (nested.parentId === child.id) stack.push(nested);
    }
    for (const nestedSocket of worldSockets(world)) {
      if (nestedSocket.parentId === child.id) {
        stack.push(...socketChildActors(world, nestedSocket.id));
      }
    }
  }
  return false;
}

export function remapPrefabSockets(sockets, idMap, { instanceId = null } = {}) {
  const map = idMap instanceof Map ? idMap : new Map(Object.entries(idMap || {}));
  return clonePrefabSockets(sockets).map((socket) => ({
    ...socket,
    id: instanceId ? instanceSocketId(instanceId, socket.id) : (map.get(socket.id) || socket.id),
    parentId: socket.parentId ? (map.get(socket.parentId) || socket.parentId) : null,
    templateId: socket.id,
    instanceId: instanceId || null,
  }));
}

export function templateIdMapFromInstance(world, instanceId, definition) {
  const map = new Map();
  const actorIds = new Set((definition?.actors || []).map((actor) => actor.id));
  for (const actor of world?.actors || []) {
    if (actor.prefab?.instanceId === instanceId && actor.prefab?.templateId && actorIds.has(actor.prefab.templateId)) {
      map.set(actor.prefab.templateId, actor.id);
    }
    if (actor.prefab?.ownerInstanceId === instanceId && actor.prefab?.ownerTemplateId && actorIds.has(actor.prefab.ownerTemplateId)) {
      map.set(actor.prefab.ownerTemplateId, actor.id);
    }
  }
  for (const socket of definition?.sockets || []) {
    map.set(socket.id, instanceSocketId(instanceId, socket.id));
  }
  return map;
}

export function socketsForPrefabInstance(definition, world, instanceId) {
  const defSockets = normalizePrefabSockets(definition?.sockets);
  if (!defSockets.length || !instanceId) return [];
  const idMap = templateIdMapFromInstance(world, instanceId, definition);
  return remapPrefabSockets(defSockets, idMap, { instanceId });
}

export function collectPrefabInstanceIds(world) {
  const ids = new Map();
  for (const actor of world?.actors || []) {
    const instanceId = actor.prefab?.instanceId;
    const prefabId = actor.prefab?.prefabId;
    if (instanceId && prefabId && !ids.has(instanceId)) ids.set(instanceId, prefabId);
  }
  return ids;
}

function authoredWorldSockets(world) {
  return worldSockets(world).filter((socket) => !socket?.instanceId);
}

function instanceSocketsFromDefinitions(world, instances, definitions) {
  const sockets = [];
  for (const [instanceId, prefabId] of instances) {
    const raw = definitions.get(prefabId);
    if (!raw) {
      sockets.push(...worldSockets(world).filter((socket) => socket.instanceId === instanceId));
      continue;
    }
    sockets.push(...socketsForPrefabInstance(raw, world, instanceId));
  }
  return sockets;
}

export async function rebuildWorldPrefabSockets(world, getDefinition) {
  if (!world) return [];
  const instances = collectPrefabInstanceIds(world);
  const authored = authoredWorldSockets(world);
  if (!instances.size) return worldSockets(world);
  const definitions = new Map();
  for (const prefabId of new Set(instances.values())) {
    const raw = typeof getDefinition === 'function' ? await getDefinition(prefabId) : null;
    if (raw) definitions.set(prefabId, raw);
  }
  world.sockets = [...authored, ...instanceSocketsFromDefinitions(world, instances, definitions)];
  return world.sockets;
}

export function rebuildWorldPrefabSocketsSync(world, getDefinition) {
  if (!world) return [];
  const instances = collectPrefabInstanceIds(world);
  const authored = authoredWorldSockets(world);
  if (!instances.size) return worldSockets(world);
  const definitions = new Map();
  for (const prefabId of new Set(instances.values())) {
    const raw = typeof getDefinition === 'function' ? getDefinition(prefabId) : null;
    if (raw) definitions.set(prefabId, raw);
  }
  world.sockets = [...authored, ...instanceSocketsFromDefinitions(world, instances, definitions)];
  return world.sockets;
}

/** Remap a duplicate's parent when the source parent is a copied actor or an instance socket. */
export function remapDuplicatedParentId(parentId, actorIdMap, instanceRemap) {
  if (!parentId) return null;
  const id = String(parentId);
  if (actorIdMap?.has(id)) return actorIdMap.get(id);
  const split = id.indexOf('::');
  if (split > 0 && instanceRemap) {
    const instanceId = id.slice(0, split);
    const socketId = id.slice(split + 2);
    const nextInstance = instanceRemap.get(instanceId);
    if (nextInstance && socketId) return instanceSocketId(nextInstance, socketId);
  }
  return id;
}

export function validPrefabParentIds(actors, sockets) {
  const ids = new Set();
  for (const actor of actors || []) {
    if (actor?.id) ids.add(String(actor.id));
  }
  for (const socket of sockets || []) {
    if (socket?.id) ids.add(String(socket.id));
  }
  return ids;
}

export function detachActorsFromSocket(world, socket) {
  if (!world || !socket) return [];
  const nextParent = socket.parentId || null;
  const moved = [];
  for (const actor of socketChildActors(world, socket.id)) {
    actor.parentId = nextParent;
    moved.push(actor);
  }
  return moved;
}
