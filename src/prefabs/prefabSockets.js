/**
 * Engine-neutral prefab sockets. A socket is a named attach point with local
 * position (editor units), rotation (degrees), and scale. Character Prefab
 * sockets may also name a body bone; a missing bone is kept on load.
 */

export const PREFAB_SOCKET_KIND = 'socket';

function finiteNumber(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function vec3(raw, fallback) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    x: finiteNumber(src.x, fallback.x),
    y: finiteNumber(src.y, fallback.y),
    z: finiteNumber(src.z, fallback.z),
  };
}

const ZERO = Object.freeze({ x: 0, y: 0, z: 0 });
const ONE = Object.freeze({ x: 1, y: 1, z: 1 });

export function createPrefabSocketId() {
  return `sock_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * @param {unknown} raw
 * @returns {object|null}
 */
export function normalizePrefabSocket(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = String(raw.id || '').trim();
  if (!id) return null;
  const parentId = raw.parentId == null || raw.parentId === ''
    ? null
    : String(raw.parentId);
  const bone = String(raw.bone || '').trim();
  const socket = {
    id,
    name: String(raw.name || 'Socket').trim() || 'Socket',
    parentId,
    position: vec3(raw.position, ZERO),
    rotation: vec3(raw.rotation, ZERO),
    scale: vec3(raw.scale, ONE),
  };
  if (bone) socket.bone = bone;
  return socket;
}

/**
 * @param {unknown} raw
 * @returns {object[]}
 */
export function normalizePrefabSockets(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const sockets = [];
  for (const entry of raw) {
    const socket = normalizePrefabSocket(entry);
    if (!socket || seen.has(socket.id)) continue;
    seen.add(socket.id);
    sockets.push(socket);
  }
  return sockets;
}

export function createPrefabSocket({
  id,
  name = 'Socket',
  parentId = null,
  bone,
  position,
  rotation,
  scale,
} = {}) {
  return normalizePrefabSocket({
    id: id || createPrefabSocketId(),
    name,
    parentId,
    bone,
    position,
    rotation,
    scale,
  });
}

/** First socket whose name is Grip, ignoring case. */
function findNamedSocket(sockets, name) {
  const list = Array.isArray(sockets) ? sockets : [];
  return list.find((socket) => String(socket?.name || '').trim().toLowerCase() === name) || null;
}

export function findGripSocket(sockets) {
  return findNamedSocket(sockets, 'grip');
}

export function findMuzzleSocket(sockets) {
  return findNamedSocket(sockets, 'muzzle');
}

/** The point on the sight line that sits at the center of the view while aiming. */
export function findAimSocket(sockets) {
  return findNamedSocket(sockets, 'aim');
}

/** First socket bound to `boneName`, or named the same when no bone is set. */
export function findSocketByBone(sockets, boneName) {
  const want = String(boneName || '').trim();
  if (!want) return null;
  const list = Array.isArray(sockets) ? sockets : [];
  return list.find((socket) => String(socket?.bone || '').trim() === want)
    || findNamedSocket(list, want.toLowerCase());
}

export function clonePrefabSockets(sockets) {
  return normalizePrefabSockets(sockets).map((socket) => ({
    ...socket,
    position: { ...socket.position },
    rotation: { ...socket.rotation },
    scale: { ...socket.scale },
  }));
}

/** Ids an actor's parentId may name: other actors and sockets. */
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
