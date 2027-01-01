/**
 * Prefab socket parenting. An actor parentId may name another actor or a socket.
 * Sockets still parent only to actors. Instance sockets use deterministic ids so
 * two placements of the same prefab keep distinct attach points.
 */
import { clonePrefabSockets, normalizePrefabSockets } from './prefabSockets.js';
import { isPrefabInstance, resolvePrefabInstance } from './prefabInstance.js';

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

export function addWorldSockets(world, sockets) {
  if (world && sockets?.length) world.sockets = [...worldSockets(world), ...sockets];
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
  // A deleted part takes its socket with it; naming a missing parent would refuse the level.
  return remapPrefabSockets(defSockets, idMap, { instanceId })
    .filter((socket) => !socket.parentId || world?.getActor(socket.parentId));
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

/**
 * Sockets a rebuild cannot derive from a definition and must carry over: authored
 * ones, and those of an unpacked instance that still have an owner actor, or (with
 * no owner at all) something attached to them.
 */
function carriedWorldSockets(world, instances) {
  return worldSockets(world).filter((socket) => {
    if (!socket?.instanceId) return true;
    if (instances.has(socket.instanceId)) return false;
    if (socket.parentId) return Boolean(world.getActor(socket.parentId));
    return socketChildActors(world, socket.id).length > 0;
  });
}

/** A child prefab keeps no sockets of its own on disk; read them through its parent. */
function withParentSockets(raw, parent) {
  if (!isPrefabInstance(raw)) return raw;
  return parent ? resolvePrefabInstance(raw, parent).definition : null;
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
  if (!instances.size) return worldSockets(world);
  const read = async (id) => (typeof getDefinition === 'function' ? getDefinition(id) : null);
  const definitions = new Map();
  for (const prefabId of new Set(instances.values())) {
    const raw = await read(prefabId);
    const parent = isPrefabInstance(raw) ? await read(raw.parentId) : null;
    const definition = withParentSockets(raw, parent);
    if (definition) definitions.set(prefabId, definition);
  }
  // Read the world after the awaits, so sockets edited meanwhile are not lost.
  const current = collectPrefabInstanceIds(world);
  world.sockets = [
    ...carriedWorldSockets(world, current),
    ...instanceSocketsFromDefinitions(world, current, definitions),
  ];
  return world.sockets;
}

export function rebuildWorldPrefabSocketsSync(world, getDefinition) {
  if (!world) return [];
  const instances = collectPrefabInstanceIds(world);
  if (!instances.size) return worldSockets(world);
  const read = (id) => (typeof getDefinition === 'function' ? getDefinition(id) : null);
  const definitions = new Map();
  for (const prefabId of new Set(instances.values())) {
    const raw = read(prefabId);
    const definition = withParentSockets(raw, isPrefabInstance(raw) ? read(raw.parentId) : null);
    if (definition) definitions.set(prefabId, definition);
  }
  world.sockets = [
    ...carriedWorldSockets(world, instances),
    ...instanceSocketsFromDefinitions(world, instances, definitions),
  ];
  return world.sockets;
}

/**
 * Plan the sockets and parent links of a duplicate. An unpacked object's sockets are
 * not derived from a prefab, so copies of their owners need copies of them. A copy
 * follows a socket only when the socket's owner was copied too; otherwise it stays
 * on the original.
 * @returns {{ sockets: object[], remapParent: (parentId: string|null) => string|null }}
 */
export function planDuplicatedSockets(world, actorIdMap, instanceRemap, createInstanceId) {
  const live = collectPrefabInstanceIds(world);
  const instances = new Map();
  const copies = new Map();
  const copy = (socket, parentId) => {
    if (!instances.has(socket.instanceId)) instances.set(socket.instanceId, createInstanceId());
    const instanceId = instances.get(socket.instanceId);
    const templateId = socket.templateId || socket.id.slice(socket.id.indexOf('::') + 2);
    copies.set(socket.id, {
      ...structuredClone(socket),
      id: instanceSocketId(instanceId, templateId),
      parentId,
      instanceId,
      templateId,
    });
  };
  const unpacked = worldSockets(world)
    .filter((socket) => socket.instanceId && !live.has(socket.instanceId));
  for (const socket of unpacked) {
    const owner = actorIdMap.get(socket.parentId);
    if (owner) copy(socket, owner);
  }
  // An ownerless socket (a weapon's Aim point) goes along when every owned one of its object does.
  const partial = new Set(unpacked
    .filter((socket) => socket.parentId && !actorIdMap.has(socket.parentId))
    .map((socket) => socket.instanceId));
  for (const socket of unpacked) {
    if (!socket.parentId && instances.has(socket.instanceId) && !partial.has(socket.instanceId)) {
      copy(socket, null);
    }
  }
  const remapParent = (parentId) => {
    if (!parentId) return null;
    const id = String(parentId);
    if (actorIdMap.has(id)) return actorIdMap.get(id);
    if (copies.has(id)) return copies.get(id).id;
    const split = id.indexOf('::');
    const nextInstance = split > 0 ? instanceRemap.get(id.slice(0, split)) : null;
    const owner = getWorldSocket(world, id)?.parentId;
    if (nextInstance && (!owner || actorIdMap.has(owner))) {
      return instanceSocketId(nextInstance, id.slice(split + 2));
    }
    return id;
  };
  return { sockets: [...copies.values()], remapParent };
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
