/**
 * Draw owned character-map actors and sockets in the Characters preview (meters).
 * Pawn / ragdoll stay in DefaultPawnCylinderPreview.
 */
import * as THREE from 'three';
import { cloneLoadedMesh } from '../../runtime/meshLoader.js';
import { createParticleEmitterVisual } from '../../runtime/particles/createParticleEmitterVisual.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';
import {
  actorMeshId,
  actorParticleId,
  applyLocalPose,
  createUnassignedMeshHelper,
  nestLocalNodes,
} from '../../runtime/play/characterPrefabHierarchy.js';
import {
  bindCharacterPrefabSocketsToBones,
  updateCharacterPrefabBoneBinds,
} from '../../runtime/play/characterPrefabBoneBind.js';
import {
  bindCharacterPrefabSkeletalFollow,
  updateCharacterPrefabSkeletalFollow,
} from '../../runtime/play/characterPrefabSkeletonFollow.js';

async function ensureActorContents(node, actor, { getMeshUrl, getParticleDefinition, resolveTextureUrl }, token, generation) {
  const meshId = actorMeshId(actor);
  const particleId = actorParticleId(actor);
  if (
    node.userData.prefabContentsReady
    && node.userData.meshAssetId === meshId
    && node.userData.particleAssetId === particleId
  ) {
    return true;
  }
  for (const child of [...node.children]) {
    child.userData.disposeVisual?.();
    disposeObjectTree(child);
    node.remove(child);
  }
  node.userData.disposeVisual?.();
  node.userData.disposeVisual = null;
  node.userData.prefabContentsReady = false;
  node.userData.meshAssetId = meshId;
  node.userData.particleAssetId = particleId;
  node.userData.bbCharacterPrefabMesh = Boolean(meshId || actor.getComponent?.('StaticMesh')
    || actor.components?.some?.((c) => c.type === 'StaticMesh'));
  node.userData.bbCharacterPrefabFx = Boolean(particleId);
  const stale = () => {
    node.userData.prefabContentsReady = false;
    node.userData.meshAssetId = undefined;
    node.userData.particleAssetId = undefined;
  };
  if (meshId && getMeshUrl) {
    const url = getMeshUrl(meshId);
    const clone = url ? await cloneLoadedMesh(url) : null;
    if (token !== generation) {
      if (clone?.root) disposeObjectTree(clone.root);
      stale();
      return false;
    }
    if (clone?.root) node.add(clone.root);
    else node.add(createUnassignedMeshHelper());
  } else if (particleId && getParticleDefinition) {
    const def = await getParticleDefinition(particleId);
    if (token !== generation) {
      stale();
      return false;
    }
    if (def) {
      const visual = await createParticleEmitterVisual(def, {
        resolveTextureUrl,
        editMode: true,
      });
      if (token !== generation) {
        visual?.dispose?.();
        stale();
        return false;
      }
      if (visual?.root) {
        node.add(visual.root);
        node.userData.disposeVisual = visual.dispose;
      }
    }
  } else {
    node.add(createUnassignedMeshHelper());
  }
  node.userData.prefabContentsReady = true;
  return true;
}

export function createCharacterMapVisuals() {
  const root = new THREE.Group();
  root.name = 'character-map';
  let generation = 0;
  let lastSockets = [];
  let lastMesh = null;

  return {
    root,
    async sync({
      world,
      sockets = [],
      getMeshUrl,
      getParticleDefinition,
      resolveTextureUrl,
      characterMesh = null,
    }) {
      const token = ++generation;
      const keep = new Set();
      const nodes = new Map();
      const actors = world?.actors || [];
      for (const actor of actors) {
        keep.add(actor.id);
        let node = nodes.get(actor.id) || root.getObjectByName(actor.id);
        if (!node) {
          node = new THREE.Group();
          node.name = actor.id;
          node.userData.bbCharacterPrefabNode = true;
        }
        const ok = await ensureActorContents(
          node,
          actor,
          { getMeshUrl, getParticleDefinition, resolveTextureUrl },
          token,
          generation,
        );
        if (!ok) return;
        applyLocalPose(node, actor.transform);
        nodes.set(actor.id, node);
      }
      for (const socket of sockets || []) {
        keep.add(socket.id);
        let node = root.getObjectByName(socket.id) || nodes.get(socket.id);
        if (!node) {
          node = new THREE.Group();
          node.name = socket.id;
          const helper = new THREE.AxesHelper(0.12);
          node.add(helper);
          node.userData.bbCharacterPrefabSocket = true;
          node.userData.bbCharacterPrefabNode = true;
        }
        applyLocalPose(node, socket);
        nodes.set(socket.id, node);
      }
      nestLocalNodes(root, nodes, [...actors, ...(sockets || [])]);
      prunePrefabNodes(root, keep);
      lastSockets = sockets || [];
      lastMesh = characterMesh || lastMesh;
      bindCharacterPrefabSocketsToBones({
        prefabRoot: root,
        characterMesh: lastMesh,
        sockets: lastSockets,
      });
      bindCharacterPrefabSkeletalFollow(root, lastMesh);
      updateCharacterPrefabSkeletalFollow(root, lastMesh);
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
    dispose() {
      generation += 1;
      lastSockets = [];
      prunePrefabNodes(root, new Set());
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
