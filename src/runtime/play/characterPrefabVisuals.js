/**
 * Draw a Character Prefab's actors on a Play pawn or NPC (meters).
 * Socket attach is later work: actors keep their authored offsets on the attachments slot.
 */
import * as THREE from 'three';
import { World } from '../../core/World.js';
import { toMeters } from '../../core/units.js';
import { instantiatePrefab } from '../../prefabs/prefabOps.js';
import { cloneLoadedMesh } from '../meshLoader.js';
import { createParticleEmitterVisual } from '../particles/createParticleEmitterVisual.js';
import { disposeObjectTree } from '../gpuResources.js';

function actorMeshId(actor) {
  return actor.getComponent?.('StaticMesh')?.assetId || null;
}

function actorParticleId(actor) {
  return actor.getComponent?.('ParticleEmitter')?.particleAssetId || null;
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

export function createCharacterPrefabVisuals() {
  const root = new THREE.Group();
  root.name = 'character-prefab';
  let generation = 0;

  return {
    root,
    async sync({ definition, assetResolver, isCurrent = () => true }) {
      const token = ++generation;
      if (!definition?.actors?.length) {
        this.disposeChildren();
        return root;
      }
      const world = new World({ name: definition.name || 'Character', schemaVersion: 2 });
      instantiatePrefab(definition, world, { position: { x: 0, y: 0, z: 0 } });
      const keep = new Set();
      for (const actor of world.actors) {
        if (!isCurrent() || token !== generation) return root;
        keep.add(actor.id);
        let node = root.getObjectByName(actor.id);
        if (!node) {
          node = new THREE.Group();
          node.name = actor.id;
          root.add(node);
          const meshId = actorMeshId(actor);
          const particleId = actorParticleId(actor);
          if (meshId && assetResolver?.getMeshUrl) {
            const url = assetResolver.getMeshUrl(meshId);
            const clone = url ? await cloneLoadedMesh(url) : null;
            if (!isCurrent() || token !== generation) return root;
            if (clone) node.add(clone);
          } else if (particleId && assetResolver?.getParticleDefinition) {
            const def = await assetResolver.getParticleDefinition(particleId);
            if (!isCurrent() || token !== generation) return root;
            if (def) {
              const visual = await createParticleEmitterVisual(def, {
                resolveTextureUrl: assetResolver.getTextureUrl,
                editMode: false,
              });
              if (!isCurrent() || token !== generation) {
                visual?.dispose?.();
                return root;
              }
              if (visual?.root) {
                node.add(visual.root);
                node.userData.disposeVisual = visual.dispose;
              }
            }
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
      return root;
    },
    disposeChildren() {
      for (const child of [...root.children]) {
        child.userData.disposeVisual?.();
        disposeObjectTree(child);
        root.remove(child);
      }
    },
    dispose() {
      generation += 1;
      this.disposeChildren();
      if (root.parent) root.parent.remove(root);
    },
  };
}

export async function attachCharacterPrefabVisuals({
  parent,
  definition,
  assetResolver,
  isCurrent = () => true,
}) {
  if (!parent || !definition?.actors?.length) return null;
  const visuals = createCharacterPrefabVisuals();
  parent.add(visuals.root);
  await visuals.sync({ definition, assetResolver, isCurrent });
  if (!isCurrent()) {
    visuals.dispose();
    return null;
  }
  return visuals;
}
