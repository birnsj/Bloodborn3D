/**
 * Shared Character Prefab pose helpers. Actor and socket transforms stay local
 * so parenting a node under another applies the parent pose.
 */
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';

export function actorMeshId(actor) {
  const mesh = actor?.getComponent?.('StaticMesh')
    || actor?.components?.find?.((c) => c.type === 'StaticMesh');
  return mesh?.assetId || null;
}

export function actorParticleId(actor) {
  const particle = actor?.getComponent?.('ParticleEmitter')
    || actor?.components?.find?.((c) => c.type === 'ParticleEmitter');
  return particle?.particleAssetId || null;
}

export function applyLocalPose(object, transform) {
  const p = transform?.position || {};
  const r = transform?.rotation || {};
  const s = transform?.scale || {};
  object.position.set(toMeters(p.x || 0), toMeters(p.y || 0), toMeters(p.z || 0));
  object.rotation.set(
    THREE.MathUtils.degToRad(r.x || 0),
    THREE.MathUtils.degToRad(r.y || 0),
    THREE.MathUtils.degToRad(r.z || 0),
  );
  object.scale.set(s.x ?? 1, s.y ?? 1, s.z ?? 1);
}

/** Parent each node under its parentId node, or under `root` when the parent is missing. */
export function nestLocalNodes(root, nodesById, items) {
  if (!root) return;
  for (const item of items || []) {
    const node = nodesById.get(item.id);
    if (!node) continue;
    const parent = item.parentId ? nodesById.get(item.parentId) : null;
    (parent || root).add(node);
  }
}

export function hideCharacterPrefabMeshes(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.userData?.bbCharacterPrefabMesh) obj.visible = false;
  });
}

export function createUnassignedMeshHelper() {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x88aacc, transparent: true, opacity: 0.55 }),
  );
}
