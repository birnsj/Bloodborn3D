/**
 * Draw Character Prefab attachments on a mesh preview (Avatars clip playback
 * and Motion Shop). Uses the same map visuals and bone bind as the standing preview.
 */
import { createCharacterMapVisuals } from './characterMapVisuals.js';
import { listCharacterBoneNames } from '../../runtime/play/characterPrefabBoneBind.js';

export function createCharacterPrefabPreviewOverlay(scene) {
  const visuals = createCharacterMapVisuals();
  scene?.add(visuals.root);
  let characterMesh = null;

  return {
    root: visuals.root,
    setCharacterMesh(mesh) {
      characterMesh = mesh || null;
      visuals.bindToCharacterMesh(characterMesh);
    },
    async sync({
      world,
      sockets = [],
      getMeshUrl,
      getParticleDefinition,
      resolveTextureUrl,
    } = {}) {
      if (!world && !(sockets || []).length) {
        await visuals.sync({
          world: { actors: [] },
          sockets: [],
          characterMesh,
        });
        return;
      }
      await visuals.sync({
        world,
        sockets,
        getMeshUrl,
        getParticleDefinition,
        resolveTextureUrl,
        characterMesh,
      });
    },
    update() {
      visuals.updateBoneBinds(characterMesh);
    },
    boneNames() {
      return listCharacterBoneNames(characterMesh);
    },
    dispose() {
      visuals.dispose();
      if (visuals.root.parent) visuals.root.parent.remove(visuals.root);
    },
  };
}
