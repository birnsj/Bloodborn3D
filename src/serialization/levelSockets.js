/**
 * Engine-neutral level sockets. Instance sockets keep instanceId / templateId
 * so a saved level can resolve socket parents before prefab definitions load.
 */
import { normalizePrefabSocket } from '../prefabs/prefabSockets.js';

export function normalizeLevelSocket(raw) {
  const socket = normalizePrefabSocket(raw);
  if (!socket) return null;
  const instanceId = raw?.instanceId ? String(raw.instanceId).trim() : '';
  const templateId = raw?.templateId ? String(raw.templateId).trim() : '';
  return {
    ...socket,
    ...(instanceId ? { instanceId } : {}),
    ...(templateId ? { templateId } : {}),
  };
}

export function cloneLevelSockets(sockets) {
  if (!Array.isArray(sockets)) return [];
  return sockets.map((raw) => {
    const socket = normalizeLevelSocket(raw);
    if (!socket) return null;
    return {
      ...socket,
      position: { ...socket.position },
      rotation: { ...socket.rotation },
      scale: { ...socket.scale },
    };
  }).filter(Boolean);
}

export function socketsForSerialize(world) {
  const sockets = cloneLevelSockets(world?.sockets);
  return sockets.length ? sockets : null;
}
