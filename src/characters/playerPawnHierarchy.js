/**
 * Engine-neutral PlayerPawn hierarchy authored on Character documents.
 * Built-in sockets match runtime PlayerPawn slots; custom nodes nest under them.
 * Collision shapes under `collision` drive Play physics and wireframe preview.
 */

export const BUILTIN_PAWN_NODE_IDS = Object.freeze([
  'root',
  'collision',
  'mesh',
  'boom',
  'camera',
  'attachments',
]);

export const COLLISION_SHAPE_IDS = Object.freeze([
  'capsule',
  'sphere',
  'box',
  'cylinder',
]);

export const DEFAULT_COLLISION_SHAPE = Object.freeze({
  shape: 'capsule',
  height: 160,
  radius: 30,
  width: 60,
  depth: 60,
});

export const DEFAULT_PLAYER_PAWN_NODES = Object.freeze([
  Object.freeze({
    id: 'root',
    name: 'Root',
    parentId: null,
    kind: 'root',
    locked: true,
    position: Object.freeze({ x: 0, y: 0, z: 0 }),
    meshAssetId: null,
  }),
  Object.freeze({
    id: 'collision',
    name: 'Collision',
    parentId: 'root',
    kind: 'collisionFolder',
    locked: true,
    position: Object.freeze({ x: 0, y: 0, z: 0 }),
    meshAssetId: null,
  }),
  Object.freeze({
    id: 'mesh',
    name: 'Mesh',
    parentId: 'root',
    kind: 'mesh',
    locked: true,
    position: Object.freeze({ x: 0, y: 0, z: 0 }),
    meshAssetId: null,
  }),
  Object.freeze({
    id: 'boom',
    name: 'Boom',
    parentId: 'root',
    kind: 'boom',
    locked: true,
    position: Object.freeze({ x: 0, y: 0, z: 0 }),
    meshAssetId: null,
  }),
  Object.freeze({
    id: 'camera',
    name: 'Camera',
    parentId: 'boom',
    kind: 'camera',
    locked: true,
    position: Object.freeze({ x: 0, y: 0, z: 0 }),
    meshAssetId: null,
  }),
  Object.freeze({
    id: 'attachments',
    name: 'Attachments',
    parentId: 'root',
    kind: 'attachments',
    locked: true,
    position: Object.freeze({ x: 0, y: 0, z: 0 }),
    meshAssetId: null,
  }),
]);

function clampNum(value, fallback, min = -Infinity, max = Infinity) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizeVec3(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    x: clampNum(src.x, 0),
    y: clampNum(src.y, 0),
    z: clampNum(src.z, 0),
  };
}

function newSocketId(prefix = 'socket') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeCollisionShapeFields(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_COLLISION_SHAPE;
  const shape = COLLISION_SHAPE_IDS.includes(src.shape) ? src.shape : d.shape;
  return {
    shape,
    height: clampNum(src.height, d.height, 10, 800),
    radius: clampNum(src.radius, d.radius, 5, 400),
    width: clampNum(src.width, d.width, 10, 800),
    depth: clampNum(src.depth, d.depth, 10, 800),
  };
}

function makeDefaultBodyCollision() {
  return {
    id: 'collision_body',
    name: 'Body Capsule',
    parentId: 'collision',
    kind: 'collision',
    locked: false,
    position: { x: 0, y: 0, z: 0 },
    meshAssetId: null,
    ...normalizeCollisionShapeFields(DEFAULT_COLLISION_SHAPE),
  };
}

function normalizeCustomNode(entry) {
  const id = String(entry.id || '').trim();
  const kindRaw = String(entry.kind || 'socket');
  const isCollision = kindRaw === 'collision' || COLLISION_SHAPE_IDS.includes(entry.shape);
  const parentId = String(
    entry.parentId || (isCollision ? 'collision' : 'attachments'),
  ).trim() || (isCollision ? 'collision' : 'attachments');
  const base = {
    id,
    name: String(entry.name || (isCollision ? 'Collision' : 'Socket')).trim()
      || (isCollision ? 'Collision' : 'Socket'),
    parentId,
    kind: isCollision ? 'collision' : 'socket',
    locked: false,
    position: normalizeVec3(entry.position),
    meshAssetId: entry.meshAssetId == null || entry.meshAssetId === ''
      ? null
      : String(entry.meshAssetId),
  };
  if (isCollision) {
    return { ...base, ...normalizeCollisionShapeFields(entry) };
  }
  return base;
}

/**
 * @param {unknown} raw
 * @returns {{ nodes: Array<object> }}
 */
export function normalizePlayerPawnHierarchy(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const list = Array.isArray(src.nodes) ? src.nodes : [];
  const byId = new Map();

  for (const builtin of DEFAULT_PLAYER_PAWN_NODES) {
    byId.set(builtin.id, {
      ...builtin,
      position: { ...builtin.position },
      meshAssetId: null,
      locked: true,
    });
  }

  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const id = String(entry.id || '').trim();
    if (!id) continue;
    if (BUILTIN_PAWN_NODE_IDS.includes(id)) {
      const prev = byId.get(id);
      byId.set(id, {
        ...prev,
        name: String(entry.name || prev.name).trim() || prev.name,
        position: normalizeVec3(entry.position ?? prev.position),
        meshAssetId: entry.meshAssetId == null || entry.meshAssetId === ''
          ? null
          : String(entry.meshAssetId),
        locked: true,
        kind: prev.kind,
        parentId: prev.parentId,
      });
      continue;
    }
    byId.set(id, normalizeCustomNode(entry));
  }

  // Drop custom nodes whose parent chain is broken.
  const ids = new Set(byId.keys());
  for (const node of [...byId.values()]) {
    if (node.locked) continue;
    let p = node.parentId;
    const seen = new Set([node.id]);
    let ok = false;
    while (p && ids.has(p) && !seen.has(p)) {
      if (p === 'root' || BUILTIN_PAWN_NODE_IDS.includes(p)) {
        ok = true;
        break;
      }
      seen.add(p);
      p = byId.get(p)?.parentId;
    }
    if (!ok) byId.delete(node.id);
  }

  const hasCollisionShape = [...byId.values()].some((n) => n.kind === 'collision');
  if (!hasCollisionShape) {
    const body = makeDefaultBodyCollision();
    byId.set(body.id, body);
  }

  return { nodes: [...byId.values()] };
}

export function createDefaultPlayerPawnHierarchy() {
  return normalizePlayerPawnHierarchy({ nodes: DEFAULT_PLAYER_PAWN_NODES });
}

/** Collision shape nodes in hierarchy order. */
export function listCollisionShapes(hierarchy) {
  return normalizePlayerPawnHierarchy(hierarchy).nodes.filter((n) => n.kind === 'collision');
}

/** Children of parentId (builtins first by fixed order, then customs by array order). */
export function listPawnChildren(hierarchy, parentId) {
  const nodes = normalizePlayerPawnHierarchy(hierarchy).nodes;
  const indexOf = (id) => nodes.findIndex((n) => n.id === id);
  const kids = nodes.filter((n) => n.parentId === parentId);
  kids.sort((a, b) => {
    const ai = BUILTIN_PAWN_NODE_IDS.indexOf(a.id);
    const bi = BUILTIN_PAWN_NODE_IDS.indexOf(b.id);
    if (ai >= 0 || bi >= 0) {
      if (ai < 0) return 1;
      if (bi < 0) return -1;
      return ai - bi;
    }
    return indexOf(a.id) - indexOf(b.id);
  });
  return kids;
}

/**
 * Reparent / reorder a custom socket relative to a drop target.
 * @param {'before'|'after'|'into'} edge
 */
export function placePawnNode(hierarchy, nodeId, { targetId, edge = 'into' } = {}) {
  const next = normalizePlayerPawnHierarchy(hierarchy);
  const id = String(nodeId || '');
  const tid = String(targetId || '');
  if (!id || !tid || id === tid) return next;
  const node = next.nodes.find((n) => n.id === id);
  const target = next.nodes.find((n) => n.id === tid);
  if (!node || !target || node.locked) return next;

  let parentId = tid;
  if (edge === 'before' || edge === 'after') {
    parentId = target.parentId;
    if (parentId == null) return next;
  }
  if (!canReparentPawnNode(next, id, parentId) && parentId !== node.parentId) {
    if (parentId !== node.parentId) return next;
  }
  if (edge === 'into' && !canReparentPawnNode(next, id, tid)) return next;
  if ((edge === 'before' || edge === 'after') && parentId !== node.parentId) {
    if (!canReparentPawnNode(next, id, parentId)) return next;
  }

  node.parentId = parentId;

  const without = next.nodes.filter((n) => n.id !== id);
  const targetIndex = without.findIndex((n) => n.id === tid);
  if (targetIndex < 0) {
    without.push(node);
    return normalizePlayerPawnHierarchy({ nodes: without });
  }
  let insertAt = targetIndex;
  if (edge === 'after' || edge === 'into') insertAt = targetIndex + 1;
  without.splice(insertAt, 0, node);
  return normalizePlayerPawnHierarchy({ nodes: without });
}

/**
 * Add a custom socket under a parent (default: attachments).
 */
export function addPawnSocket(hierarchy, {
  parentId = 'attachments',
  name = 'Socket',
  position = null,
} = {}) {
  const next = normalizePlayerPawnHierarchy(hierarchy);
  const parent = next.nodes.find((n) => n.id === parentId);
  if (!parent || parent.kind === 'camera') {
    return next;
  }
  const id = newSocketId();
  next.nodes.push({
    id,
    name: String(name || 'Socket').trim() || 'Socket',
    parentId,
    kind: 'socket',
    locked: false,
    position: normalizeVec3(position),
    meshAssetId: null,
  });
  return normalizePlayerPawnHierarchy(next);
}

/**
 * Add a collision shape (capsule / sphere / box / cylinder) under Collision.
 */
export function addCollisionShape(hierarchy, {
  parentId = 'collision',
  name = null,
  shape = 'capsule',
  position = null,
  ...dims
} = {}) {
  const next = normalizePlayerPawnHierarchy(hierarchy);
  const parent = next.nodes.find((n) => n.id === parentId)
    || next.nodes.find((n) => n.id === 'collision');
  if (!parent || parent.kind === 'camera') return next;
  const fields = normalizeCollisionShapeFields({ shape, ...dims });
  const id = newSocketId('col');
  const label = name || ({
    capsule: 'Capsule',
    sphere: 'Sphere',
    box: 'Box',
    cylinder: 'Cylinder',
  }[fields.shape] || 'Collision');
  next.nodes.push({
    id,
    name: String(label).trim() || 'Collision',
    parentId: parent.id,
    kind: 'collision',
    locked: false,
    position: normalizeVec3(position),
    meshAssetId: null,
    ...fields,
  });
  return normalizePlayerPawnHierarchy(next);
}

export function updatePawnNode(hierarchy, nodeId, partial) {
  const next = normalizePlayerPawnHierarchy(hierarchy);
  const id = String(nodeId || '');
  const idx = next.nodes.findIndex((n) => n.id === id);
  if (idx < 0) return next;
  const node = next.nodes[idx];
  const patch = partial && typeof partial === 'object' ? partial : {};
  if (!node.locked) {
    if (patch.name != null) node.name = String(patch.name).trim() || node.name;
    if (patch.parentId != null) {
      const pid = String(patch.parentId).trim();
      if (pid && pid !== node.id) node.parentId = pid;
    }
  }
  if (patch.position) node.position = normalizeVec3({ ...node.position, ...patch.position });
  if (Object.prototype.hasOwnProperty.call(patch, 'meshAssetId')) {
    node.meshAssetId = patch.meshAssetId == null || patch.meshAssetId === ''
      ? null
      : String(patch.meshAssetId);
  }
  if (node.kind === 'collision') {
    const shapePatch = normalizeCollisionShapeFields({ ...node, ...patch });
    Object.assign(node, shapePatch);
  }
  next.nodes[idx] = node;
  return normalizePlayerPawnHierarchy(next);
}

export function removePawnNode(hierarchy, nodeId) {
  const id = String(nodeId || '');
  if (!id || BUILTIN_PAWN_NODE_IDS.includes(id)) {
    return normalizePlayerPawnHierarchy(hierarchy);
  }
  const next = normalizePlayerPawnHierarchy(hierarchy);
  const drop = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of next.nodes) {
      if (!drop.has(n.id) && drop.has(n.parentId)) {
        drop.add(n.id);
        grew = true;
      }
    }
  }
  return normalizePlayerPawnHierarchy({
    nodes: next.nodes.filter((n) => !drop.has(n.id)),
  });
}

/** True if parentId can host children and is not nodeId or a descendant of it. */
export function canReparentPawnNode(hierarchy, nodeId, parentId) {
  const next = normalizePlayerPawnHierarchy(hierarchy);
  const id = String(nodeId || '');
  const pid = String(parentId || '');
  if (!id || !pid || id === pid) return false;
  const node = next.nodes.find((n) => n.id === id);
  const parent = next.nodes.find((n) => n.id === pid);
  if (!node || !parent || node.locked) return false;
  if (parent.kind === 'camera') return false;
  if (node.kind === 'collision' && parent.kind !== 'collisionFolder' && parent.kind !== 'collision') {
    // Collision shapes stay under the Collision folder (or another collision group).
    if (parent.id !== 'collision') return false;
  }
  let walk = parent;
  const seen = new Set();
  while (walk) {
    if (walk.id === id) return false;
    if (seen.has(walk.id)) break;
    seen.add(walk.id);
    walk = walk.parentId ? next.nodes.find((n) => n.id === walk.parentId) : null;
  }
  return true;
}

/** Valid parents for Move to… */
export function listPawnReparentTargets(hierarchy, nodeId) {
  const next = normalizePlayerPawnHierarchy(hierarchy);
  return next.nodes.filter((n) => canReparentPawnNode(next, nodeId, n.id));
}

/**
 * Deep-duplicate a custom node (and descendants) under the same parent.
 * @returns {{ hierarchy: object, newRootId: string|null }}
 */
export function duplicatePawnNode(hierarchy, nodeId) {
  const next = normalizePlayerPawnHierarchy(hierarchy);
  const id = String(nodeId || '');
  const root = next.nodes.find((n) => n.id === id);
  if (!root || root.locked || BUILTIN_PAWN_NODE_IDS.includes(id)) {
    return { hierarchy: next, newRootId: null };
  }

  const subtree = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of next.nodes) {
      if (!subtree.has(n.id) && subtree.has(n.parentId)) {
        subtree.add(n.id);
        grew = true;
      }
    }
  }

  const idMap = new Map();
  for (const oldId of subtree) {
    idMap.set(oldId, newSocketId(root.kind === 'collision' ? 'col' : 'socket'));
  }

  const clones = [];
  for (const n of next.nodes) {
    if (!subtree.has(n.id)) continue;
    const clone = {
      ...n,
      id: idMap.get(n.id),
      name: n.id === id ? `${n.name} Copy` : n.name,
      parentId: n.id === id ? n.parentId : idMap.get(n.parentId),
      locked: false,
      position: { ...n.position },
    };
    clones.push(clone);
  }
  return {
    hierarchy: normalizePlayerPawnHierarchy({ nodes: [...next.nodes, ...clones] }),
    newRootId: idMap.get(id),
  };
}

/**
 * Primary capsule dims for eye-height / grounded fallbacks (editor units).
 */
export function primaryCollisionCapsule(hierarchy) {
  const shapes = listCollisionShapes(hierarchy);
  const capsule = shapes.find((s) => s.shape === 'capsule') || shapes[0];
  if (!capsule) {
    return { height: DEFAULT_COLLISION_SHAPE.height, radius: DEFAULT_COLLISION_SHAPE.radius };
  }
  if (capsule.shape === 'sphere') {
    return { height: capsule.radius * 2, radius: capsule.radius };
  }
  if (capsule.shape === 'box') {
    return {
      height: capsule.height,
      radius: Math.max(capsule.width, capsule.depth) * 0.5,
    };
  }
  return {
    height: capsule.height || DEFAULT_COLLISION_SHAPE.height,
    radius: capsule.radius || DEFAULT_COLLISION_SHAPE.radius,
  };
}
