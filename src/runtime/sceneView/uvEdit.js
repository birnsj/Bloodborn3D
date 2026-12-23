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

  /**
   * Last face used by the UV widget. Object target clears the face tint, so the
   * widget cannot rely on selectedSurface alone.
   */
  setUvWidgetSurface(pick) {
    this._uvWidgetSurface = pick?.actorId && pick?.surfaceId
      ? { actorId: pick.actorId, surfaceId: pick.surfaceId, meshUuid: pick.meshUuid || null, faceIndex: pick.faceIndex }
      : null;
    this.refreshUvFaceWidget();
  }

  getUvWidgetSurface() {
    return this.selectedSurface || this._uvWidgetSurface || null;
  }

  /** Place the on-face UV widget, or hide it when UV mode is off or there is no face. */
  refreshUvFaceWidget() {
    const widget = this.uvFaceWidget;
    if (!widget) return;
    if (!this._uvEditMode || !(this._gameViewShows?.('uvWidget') ?? this._showEditorOverlays())) {
      widget.setVisible(false);
      return;
    }
    const pick = this.getUvWidgetSurface();
    if (!pick?.actorId || !pick?.surfaceId) {
      widget.setVisible(false);
      return;
    }
    const cam = this.camera;
    const viewPos = cam ? [cam.position.x, cam.position.y, cam.position.z] : null;
    const frame = this.getUvEditFrame(pick.actorId, pick.surfaceId, null, viewPos);
    if (!frame) {
      widget.setVisible(false);
      return;
    }
    widget.update(frame, this._uvTransformMode || 'move');
    widget.setVisible(true);
    if (cam) widget.updateScreenScale(cam);
  }

  /** UV edit mode hides the move / rotate / scale gizmo: the mouse drags the texture instead. */
  setUvEditMode(enabled) {
    const on = Boolean(enabled);
    if (this._uvEditMode === on) {
      this.refreshUvFaceWidget();
      return;
    }
    this._uvEditMode = on;
    this._applyEditorOverlayVisibility();
    if (this.selectedActorIds?.length) this._updateGizmo(this.world);
    this.refreshUvFaceWidget();
  }

  /**
   * Rebuild the meshes of actors whose UVs changed during a live drag, then restore the
   * selection tint and the face highlight that sat on the old meshes.
   */
  refreshUvActors(actors, world) {
    for (const actor of actors) {
      if (actor) this.rebuildActorVisual(actor, world || actor.world);
    }
    this.setSurfaceSelection(
      this.selectedSurfaces?.length ? this.selectedSurfaces : this.selectedSurface,
    );
    this.refreshUvFaceWidget();
  }
}
