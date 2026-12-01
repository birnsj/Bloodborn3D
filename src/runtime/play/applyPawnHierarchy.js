import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { normalizePlayerPawnHierarchy } from '../../characters/playerPawnHierarchy.js';

/**
 * Apply authored Character pawn hierarchy onto a live PlayerPawn (meters).
 * Built-in boom/camera poses still come from the active controller each frame;
 * this wires custom sockets and optional local offsets on builtins.
 */
export function applyPawnHierarchy(pawn, hierarchy) {
  if (!pawn?.root) return;
  const { nodes } = normalizePlayerPawnHierarchy(hierarchy);
  const byId = new Map(nodes.map((n) => [n.id, n]));

  // Clear previous custom sockets.
  for (const child of [...(pawn.slots.attachments?.children || [])]) {
    if (child.userData?.bbPawnSocket) {
      pawn.slots.attachments.remove(child);
      child.traverse?.((obj) => {
        obj.geometry?.dispose?.();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
          else obj.material.dispose?.();
        }
      });
    }
  }

  const meshNode = byId.get('mesh');
  if (meshNode?.position) {
    pawn.slots.mesh.position.set(
      toMeters(meshNode.position.x),
      toMeters(meshNode.position.y),
      toMeters(meshNode.position.z),
    );
  }

  // Root / boom / camera poses are driven by the controller each frame; the authored
  // positions are added on top as offsets so editing them in Characters has an effect.
  const metersOf = (node) => (node?.position ? {
    x: toMeters(node.position.x),
    y: toMeters(node.position.y),
    z: toMeters(node.position.z),
  } : null);
  pawn.setAuthoredOffsets?.({
    root: metersOf(byId.get('root')),
    boom: metersOf(byId.get('boom')),
    camera: metersOf(byId.get('camera')),
  });

  const attachmentsNode = byId.get('attachments');
  if (attachmentsNode?.position) {
    pawn.slots.attachments.position.set(
      toMeters(attachmentsNode.position.x),
      toMeters(attachmentsNode.position.y),
      toMeters(attachmentsNode.position.z),
    );
  }

  const objects = new Map();
  objects.set('root', pawn.root);
  objects.set('mesh', pawn.slots.mesh);
  objects.set('boom', pawn.slots.boom);
  objects.set('camera', pawn.camera);
  objects.set('attachments', pawn.slots.attachments);

  for (const node of nodes) {
    if (node.locked || node.kind === 'collision') continue;
    const obj = new THREE.Object3D();
    obj.name = `PlayerPawn.${node.name || node.id}`;
    obj.userData.bbPawnSocket = true;
    obj.userData.bbPawnNodeId = node.id;
    obj.position.set(
      toMeters(node.position.x),
      toMeters(node.position.y),
      toMeters(node.position.z),
    );
    objects.set(node.id, obj);
  }

  for (const node of nodes) {
    if (node.locked || node.kind === 'collision') continue;
    const obj = objects.get(node.id);
    const parent = objects.get(node.parentId) || pawn.slots.attachments;
    parent.add(obj);
  }
}
