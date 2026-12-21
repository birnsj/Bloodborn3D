/**
 * Draw owned character-map actors in the Characters preview scene (meters).
 * Pawn / ragdoll stay in DefaultPawnCylinderPreview.
 */
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { cloneLoadedMesh } from '../../runtime/meshLoader.js';
import { createParticleEmitterVisual } from '../../runtime/particles/createParticleEmitterVisual.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';

function actorMeshId(actor) {
  const mesh = actor.components?.find?.((c) => c.type === 'StaticMesh')
    || actor.getComponent?.('StaticMesh');
  return mesh?.assetId || null;
}

function actorParticleId(actor) {
  const particle = actor.components?.find?.((c) => c.type === 'ParticleEmitter')
    || actor.getComponent?.('ParticleEmitter');
  return particle?.particleAssetId || null;
}

function applyActorPose(object, actor) {
  const t = actor.transform || {};
  const p = t.position || {};
  const r = t.rotation || {};
  const s = t.scale || {};
  object.position.set(toMeters(p.x || 0), toMeters(p.y || 0), toMeters(p.z || 0));
  object.rotation.set(
    THREE.MathUtils.degToRad(r.x || 0),
    THREE.MathUtils.degToRad(r.y || 0),
    THREE.MathUtils.degToRad(r.z || 0),
  );
  object.scale.set(s.x ?? 1, s.y ?? 1, s.z ?? 1);
}

export function createCharacterMapVisuals() {
  const root = new THREE.Group();
  root.name = 'character-map';
  let generation = 0;

  return {
    root,
    async sync({ world, getMeshUrl, getParticleDefinition, resolveTextureUrl }) {
      const token = ++generation;
      const keep = new Set();
      const actors = world?.actors || [];
      for (const actor of actors) {
        keep.add(actor.id);
        let node = root.getObjectByName(actor.id);
        if (!node) {
          node = new THREE.Group();
          node.name = actor.id;
          root.add(node);
          const meshId = actorMeshId(actor);
          const particleId = actorParticleId(actor);
          if (meshId && getMeshUrl) {
            const url = getMeshUrl(meshId);
            const clone = url ? await cloneLoadedMesh(url) : null;
            if (token !== generation) return;
            if (clone) node.add(clone);
          } else if (particleId && getParticleDefinition) {
            const def = await getParticleDefinition(particleId);
            if (token !== generation) return;
            if (def) {
              const visual = await createParticleEmitterVisual(def, {
                resolveTextureUrl,
                editMode: true,
              });
              if (token !== generation) {
                visual?.dispose?.();
                return;
              }
              if (visual?.root) {
                node.add(visual.root);
                node.userData.disposeVisual = visual.dispose;
              }
            }
          } else {
            const helper = new THREE.Mesh(
              new THREE.BoxGeometry(0.4, 0.4, 0.4),
              new THREE.MeshStandardMaterial({ color: 0x88aacc, transparent: true, opacity: 0.55 }),
            );
            node.add(helper);
          }
        }
        applyActorPose(node, actor);
      }
      for (const child of [...root.children]) {
        if (keep.has(child.name)) continue;
        child.userData.disposeVisual?.();
        disposeObjectTree(child);
        root.remove(child);
      }
    },
    dispose() {
      generation += 1;
      for (const child of [...root.children]) {
        child.userData.disposeVisual?.();
        disposeObjectTree(child);
        root.remove(child);
      }
    },
  };
}
