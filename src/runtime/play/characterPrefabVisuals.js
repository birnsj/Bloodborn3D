/**
 * Draw a Character Prefab's actors and sockets on a Play pawn or NPC (meters).
 * Mesh actors may parent to sockets; sockets still receive their pose.
 */
import * as THREE from 'three';
import { World } from '../../core/World.js';
import { instantiatePrefab } from '../../prefabs/prefabOps.js';
import { clonePrefabSockets } from '../../prefabs/prefabSockets.js';
import { cloneLoadedMesh } from '../meshLoader.js';
import { createParticleEmitterVisual } from '../particles/createParticleEmitterVisual.js';
import { disposeObjectTree } from '../gpuResources.js';
import {
  actorMeshId,
  actorParticleId,
  applyLocalPose,
  createUnassignedMeshHelper,
  nestLocalNodes,
} from './characterPrefabHierarchy.js';
import {
  bindCharacterPrefabSocketsToBones,
  updateCharacterPrefabBoneBinds,
} from './characterPrefabBoneBind.js';
import {
  bindCharacterPrefabSkeletalFollow,
  updateCharacterPrefabSkeletalFollow,
} from './characterPrefabSkeletonFollow.js';

function restoreAuthoredLocals(definition, world, idMap) {
  const map = idMap && typeof idMap === 'object' ? idMap : {};
  for (const tpl of definition?.actors || []) {
    const actor = world.getActor(map[tpl.id]);
    if (!actor) continue;
    actor.parentId = tpl.parentId ? (map[tpl.parentId] || tpl.parentId) : null;
    const t = tpl.transform || {};
    actor.transform.position = { ...(t.position || { x: 0, y: 0, z: 0 }) };
    actor.transform.rotation = { ...(t.rotation || { x: 0, y: 0, z: 0 }) };
    actor.transform.scale = { ...(t.scale || { x: 1, y: 1, z: 1 }) };
  }
}

function remapPlaySockets(sockets, idMap) {
  const map = idMap && typeof idMap === 'object' ? idMap : {};
  return clonePrefabSockets(sockets).map((socket) => ({
    ...socket,
    id: map[socket.id] || socket.id,
    parentId: socket.parentId ? (map[socket.parentId] || socket.parentId) : null,
  }));
}

async function fillActorVisual(node, actor, assetResolver, isCurrent, token, generation) {
  const meshId = actorMeshId(actor);
  const particleId = actorParticleId(actor);
  node.userData.bbCharacterPrefabMesh = Boolean(meshId);
  node.userData.bbCharacterPrefabFx = Boolean(particleId);
  if (meshId && assetResolver?.getMeshUrl) {
    const url = assetResolver.getMeshUrl(meshId);
    const clone = url ? await cloneLoadedMesh(url) : null;
    if (!isCurrent() || token !== generation) {
      if (clone?.root) disposeObjectTree(clone.root);
      return false;
    }
    if (clone?.root) node.add(clone.root);
    else node.add(createUnassignedMeshHelper());
  } else if (particleId && assetResolver?.getParticleDefinition) {
    const def = await assetResolver.getParticleDefinition(particleId);
    if (!isCurrent() || token !== generation) return false;
    if (def) {
      const visual = await createParticleEmitterVisual(def, {
        resolveTextureUrl: assetResolver.getTextureUrl,
        editMode: false,
      });
      if (!isCurrent() || token !== generation) {
        visual?.dispose?.();
        return false;
      }
      if (visual?.root) {
        node.add(visual.root);
        node.userData.disposeVisual = visual.dispose;
      }
    }
  } else if (actor.getComponent?.('StaticMesh')) {
    node.add(createUnassignedMeshHelper());
    node.userData.bbCharacterPrefabMesh = true;
  }
  return true;
}

export function createCharacterPrefabVisuals() {
  const root = new THREE.Group();
  root.name = 'character-prefab';
  let generation = 0;
  let lastSockets = [];
  let lastMesh = null;

  return {
    root,
    async sync({ definition, assetResolver, characterMesh = null, isCurrent = () => true }) {
      const token = ++generation;
      const actors = definition?.actors || [];
      const sockets = definition?.sockets || [];
      if (!actors.length && !sockets.length) {
        this.disposeChildren();
        lastMesh = characterMesh || lastMesh;
        return root;
      }
      const world = new World({ name: definition.name || 'Character', schemaVersion: 2 });
      const placed = actors.length
        ? instantiatePrefab(definition, world, { position: { x: 0, y: 0, z: 0 } })
        : { actors: [], idMap: {} };
      restoreAuthoredLocals(definition, world, placed.idMap);
      world.sockets = placed.sockets || remapPlaySockets(sockets, placed.idMap);
      const playSockets = world.sockets;
      const keep = new Set();
      const nodes = new Map();
      for (const actor of world.actors) {
        if (!isCurrent() || token !== generation) return root;
        keep.add(actor.id);
        let node = root.getObjectByName(actor.id);
        if (!node) {
          node = new THREE.Group();
          node.name = actor.id;
          node.userData.bbCharacterPrefabNode = true;
          const ok = await fillActorVisual(
            node,
            actor,
            assetResolver,
            isCurrent,
            token,
            generation,
          );
          if (!ok) return root;
        }
        applyLocalPose(node, actor.transform);
        nodes.set(actor.id, node);
      }
      for (const socket of playSockets) {
        keep.add(socket.id);
        let node = root.getObjectByName(socket.id);
        if (!node) {
          node = new THREE.Group();
          node.name = socket.id;
          node.userData.bbCharacterPrefabSocket = true;
          node.userData.bbCharacterPrefabNode = true;
        }
        applyLocalPose(node, socket);
        nodes.set(socket.id, node);
      }
      nestLocalNodes(root, nodes, [...world.actors, ...playSockets]);
      prunePrefabNodes(root, keep);
      lastSockets = playSockets;
      lastMesh = characterMesh || lastMesh;
      bindCharacterPrefabSocketsToBones({
        prefabRoot: root,
        characterMesh: lastMesh,
        sockets: lastSockets,
      });
      bindCharacterPrefabSkeletalFollow(root, lastMesh);
      updateCharacterPrefabSkeletalFollow(root, lastMesh);
      return root;
    },
    bindToCharacterMesh(characterMesh) {
      lastMesh = characterMesh || null;
      bindCharacterPrefabSocketsToBones({
        prefabRoot: root,
        characterMesh: lastMesh,
        sockets: lastSockets,
      });
      bindCharacterPrefabSkeletalFollow(root, lastMesh);
      updateCharacterPrefabSkeletalFollow(root, lastMesh);
    },
    updateBoneBinds(characterMesh = lastMesh) {
      if (characterMesh) lastMesh = characterMesh;
      updateCharacterPrefabBoneBinds(root, lastMesh);
      updateCharacterPrefabSkeletalFollow(root, lastMesh);
    },
    disposeChildren() {
      lastSockets = [];
      prunePrefabNodes(root, new Set());
    },
    dispose() {
      generation += 1;
      this.disposeChildren();
      if (root.parent) root.parent.remove(root);
    },
  };
}

function prunePrefabNodes(node, keep) {
  for (const child of [...node.children]) {
    if (child.userData?.bbCharacterPrefabNode && keep.has(child.name)) {
      prunePrefabNodes(child, keep);
      continue;
    }
    if (!child.userData?.bbCharacterPrefabNode) continue;
    child.userData.disposeVisual?.();
    disposeObjectTree(child);
    node.remove(child);
  }
}

export async function attachCharacterPrefabVisuals({
  parent,
  definition,
  assetResolver,
  characterMesh = null,
  isCurrent = () => true,
}) {
  const actors = definition?.actors || [];
  const sockets = definition?.sockets || [];
  if (!parent || (!actors.length && !sockets.length)) return null;
  const visuals = createCharacterPrefabVisuals();
  parent.add(visuals.root);
  await visuals.sync({ definition, assetResolver, characterMesh, isCurrent });
  if (!isCurrent()) {
    visuals.dispose();
    return null;
  }
  return visuals;
}
