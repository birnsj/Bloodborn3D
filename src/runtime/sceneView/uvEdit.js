// Methods of SceneView, grouped by concern. Attached to SceneView.prototype in SceneView.js.
// UV edit mode (Level Editor): face frames for mouse / arrow edits and live visual refresh.
import { computeSurfaceUvFrame } from '../uvFrame.js';

export class UvEditMethods {
  /**
   * Frame of one surface (see runtime/uvFrame.js). `surfaceId` null picks the actor's largest face.
   * @param {number[]|null} nearPoint world metres under the cursor
   * @param {number[]|null} viewPos camera position in world metres
   */
  getUvEditFrame(actorId, surfaceId = null, nearPoint = null, viewPos = null) {
    const entry = this._actorMeshes.get(actorId);
    if (!entry?.group) return null;
    return computeSurfaceUvFrame(entry.group, { actorId, surfaceId, nearPoint, viewPos });
  }

  /** UV edit mode hides the move / rotate / scale gizmo: the mouse drags the texture instead. */
  setUvEditMode(enabled) {
    const on = Boolean(enabled);
    if (this._uvEditMode === on) return;
    this._uvEditMode = on;
    this._applyEditorOverlayVisibility();
    if (this.selectedActorIds?.length) this._updateGizmo(this.world);
  }

  /**
   * Rebuild the meshes of actors whose UVs changed during a live drag, then restore the
   * selection tint and the face highlight that sat on the old meshes.
   */
  refreshUvActors(actors, world) {
    for (const actor of actors) {
      if (actor) this.rebuildActorVisual(actor, world || actor.world);
    }
    this.setSurfaceSelection(this.selectedSurface);
  }
}
