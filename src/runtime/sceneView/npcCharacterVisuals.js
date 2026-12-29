/**
 * Edit-mode visual for NpcCharacter: capsule placeholder, then Characters mesh.
 * Hidden for the whole actor group in Play (see applyEditorVisibilityFilters);
 * npcPlaySystem owns the live looping / ragdoll bodies.
 */
import { assetUrl } from '../materialFactory.js';
import { cloneLoadedMesh } from '../meshLoader.js';
import { disposeObjectTree } from '../gpuResources.js';
import { orientCharacterMeshForPlay } from '../play/attachPlayerMesh.js';
import { seatNpcMeshFeetOnOrigin } from '../play/npcPlaySystem.js';
import { stampViewportDisplayContent } from '../viewport/viewportDisplay.js';
import { createNpcCharacterMarker } from './npcCharacterMarker.js';
import { disposeObject } from './shared.js';

function stampNpcPick(obj, actorId) {
  obj.userData.actorId = actorId;
  obj.userData.pickable = true;
  obj.userData.editorOnly = true;
  obj.userData.bbCharacterPreview = true;
}

/** Character body: still Game-View-hidden (`editorOnly`), but follows Lit / Unlit / Wireframe. */
function stampNpcDisplayContent(obj, actorId) {
  stampNpcPick(obj, actorId);
  stampViewportDisplayContent(obj);
}

export class NpcCharacterVisualMethods {
  /**
   * @param {import('three').Object3D} group
   * @param {object} actor
   * @param {object} comp NpcCharacterComponent
   * @param {number} syncToken
   */
  _addNpcCharacterVisual(group, actor, comp, syncToken) {
    if (!this.editMode) return;

    const marker = createNpcCharacterMarker();
    marker.traverse((obj) => {
      stampNpcPick(obj, actor.id);
    });
    group.add(marker);
    this._applyEditorOverlayVisibility?.();

    const characterId = comp?.characterId ? String(comp.characterId) : '';
    if (!characterId) return;
    marker.userData.characterPending = true;

    const visualEpoch = this._actorMeshes.get(actor.id)?.visualEpoch;
    const resolveCharacter = this.resolveCharacter || null;
    const resolver = this.assetResolver;

    void (async () => {
      let characterDoc = null;
      try {
        characterDoc = typeof resolveCharacter === 'function'
          ? await resolveCharacter(characterId)
          : null;
      } catch {
        characterDoc = null;
      }
      // Play may have started while the GLB was still loading — do not attach a
      // second T-pose body next to the live npcPlaySystem mesh.
      if (!this.editMode) return;
      if (!characterDoc?.meshAssetId) return;
      if (!this._isActorVisualCurrent(actor.id, syncToken, visualEpoch)) return;

      const path = resolver?.getMeshUrl?.(characterDoc.meshAssetId);
      if (!path) return;
      let loaded = null;
      try {
        loaded = await cloneLoadedMesh(assetUrl(path) || path);
      } catch {
        return;
      }
      if (!loaded?.root) return;
      if (!this.editMode || !this._isActorVisualCurrent(actor.id, syncToken, visualEpoch)) {
        disposeObjectTree(loaded.root);
        return;
      }

      const mesh = loaded.root;
      orientCharacterMeshForPlay(mesh);
      const heightM = Number(characterDoc.heightMeters) > 0
        ? Number(characterDoc.heightMeters)
        : 1.7;
      seatNpcMeshFeetOnOrigin(mesh, heightM);
      mesh.name = 'NpcCharacterPreview';
      mesh.traverse((obj) => {
        stampNpcDisplayContent(obj, actor.id);
        if (obj.isMesh) this._stampActorVisual?.(obj, actor.id);
      });
      const show = (typeof this._gameViewShows === 'function'
        ? this._gameViewShows('characters')
        : (typeof this._showEditorOverlays === 'function'
          ? this._showEditorOverlays()
          : this.editMode)) && this.showCharacters !== false;
      mesh.visible = show;
      mesh.traverse((obj) => {
        if (obj.userData?.editorOnly) obj.visible = show;
      });

      if (marker.parent) marker.parent.remove(marker);
      disposeObject(marker);
      group.add(mesh);
      this._applyEditorOverlayVisibility?.();
      if (this.selectedActorIds?.includes(actor.id)) {
        this.setSelection(this.selectedActorIds, actor.world);
      }
    })().finally(() => {
      marker.userData.characterPending = false;
    });
  }
}
