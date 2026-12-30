/**
 * SceneView socket groups. Actor groups parent to these so a socket-local
 * mesh follows the socket pose. Helpers stay on the Prefab Editor addon.
 */
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import {
  collectPrefabInstanceIds,
  rebuildWorldPrefabSockets,
  rebuildWorldPrefabSocketsSync,
} from '../../prefabs/prefabSocketParenting.js';

function applySocketGroupPose(group, socket) {
  group.position.set(
    toMeters(socket.position?.x || 0),
    toMeters(socket.position?.y || 0),
    toMeters(socket.position?.z || 0),
  );
  group.rotation.set(
    THREE.MathUtils.degToRad(socket.rotation?.x || 0),
    THREE.MathUtils.degToRad(socket.rotation?.y || 0),
    THREE.MathUtils.degToRad(socket.rotation?.z || 0),
  );
  group.scale.set(
    socket.scale?.x || 1,
    socket.scale?.y || 1,
    socket.scale?.z || 1,
  );
}

export function rebuildScenePrefabSockets(view, world) {
  if (!world) return;
  const resolver = view?.assetResolver;
  const getSync = (id) => resolver?.getPrefabDefinitionSync?.(id) || null;
  rebuildWorldPrefabSocketsSync(world, getSync);
  const instances = collectPrefabInstanceIds(world);
  if (!instances.size || typeof resolver?.getPrefabDefinition !== 'function') return;
  const missing = [...instances.values()].some((id) => !getSync(id));
  if (!missing) return;
  const token = (view._prefabSocketRebuildToken || 0) + 1;
  view._prefabSocketRebuildToken = token;
  void rebuildWorldPrefabSockets(world, (id) => resolver.getPrefabDefinition(id)).then(() => {
    if (view._prefabSocketRebuildToken !== token || view.world !== world) return;
    view.syncFromWorld?.(world);
  });
}

export function clearPrefabSocketGroups(view) {
  if (!view?._socketMeshes) return;
  for (const entry of view._socketMeshes.values()) {
    entry.group.parent?.remove(entry.group);
  }
  view._socketMeshes.clear();
}

export function detachPrefabSocketGroups(view, parentGroup) {
  if (!view?._socketMeshes || !parentGroup) return;
  for (const entry of view._socketMeshes.values()) {
    if (entry.group.parent === parentGroup) parentGroup.remove(entry.group);
  }
}

export function syncPrefabSocketGroups(view, world) {
  if (!view) return;
  if (!view._socketMeshes) view._socketMeshes = new Map();
  const keep = new Set();
  for (const socket of world?.sockets || []) {
    if (!socket?.id) continue;
    keep.add(socket.id);
    let entry = view._socketMeshes.get(socket.id);
    if (!entry) {
      const group = new THREE.Group();
      group.name = socket.id;
      group.userData.bbPrefabSocket = true;
      group.userData.socketId = socket.id;
      entry = { group };
      view._socketMeshes.set(socket.id, entry);
    }
    applySocketGroupPose(entry.group, socket);
    const parentActor = socket.parentId ? view._actorMeshes?.get(socket.parentId)?.group : null;
    const parentSocket = socket.parentId ? view._socketMeshes.get(socket.parentId)?.group : null;
    const desired = parentActor || parentSocket || view.root;
    if (desired && entry.group.parent !== desired) desired.add(entry.group);
  }
  for (const [id, entry] of view._socketMeshes) {
    if (keep.has(id)) continue;
    entry.group.parent?.remove(entry.group);
    view._socketMeshes.delete(id);
  }
}

export function desiredActorParentGroup(view, actor) {
  if (!actor?.parentId) return view.root;
  return view._actorMeshes?.get(actor.parentId)?.group
    || view._socketMeshes?.get(actor.parentId)?.group
    || null;
}
