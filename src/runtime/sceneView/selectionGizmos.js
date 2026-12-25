// Methods of SceneView, grouped by concern. Attached to SceneView.prototype in SceneView.js.
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { getWorldMatrix, getWorldTransform } from '../../core/hierarchy.js';
import { mat4TransformPoint } from '../../core/math3d.js';
import { edgesCentroidLocal, facesCentroidLocal, parseEdgeKey, verticesCentroidLocal } from '../../geometry/edits.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { disposeObject } from './shared.js';

export class SelectionGizmoMethods {
  /**
   * @param {string|string[]|null} actorIds
   * @param {import('../core/World.js').World|null} world optional, for gizmo brush sizes
   */
  setSelection(actorIds, world = null) {
    const ids = !actorIds
      ? []
      : Array.isArray(actorIds)
        ? [...actorIds]
        : [actorIds];
    this.selectedActorIds = ids;
    this._clearSelectionHelpers();
    this._clearObjectHighlights();

    for (const id of ids) {
      // A selected face is shown by its own tint; skip the whole-brush box for that actor.
      const hasFacePick = (this.selectedSurfaces || []).some((s) => s.actorId === id)
        || this.selectedSurface?.actorId === id;
      // Geometry Face/Edge/Vertex uses element overlays + gizmo; whole-brush gold reads as object select.
      const hasGeometryPick = (this.geometrySelection?.items || []).some((it) => it.actorId === id);
      if (hasFacePick || hasGeometryPick) continue;
      const entry = this._actorMeshes.get(id);
      if (!entry) continue;
      this._addObjectHighlight(entry.group);
      const box = this._selectionBoundsForEntry(entry);
      if (!box || box.isEmpty()) continue;
      const helper = new THREE.Box3Helper(box, this.viewportColors.selection);
      helper.name = 'SelectionHelper';
      helper.visible = this._showSelectionChrome() && this.selectionBoundsVisible !== false;
      this.scene.add(helper);
      this._selectionHelpers.push(helper);
    }

    this._updateGizmo(world);
  }

  setTransformMode(mode) {
    this.gizmo?.setMode?.(mode);
    this._uvTransformMode = mode === 'rotate' || mode === 'scale' ? mode : 'move';
    this.uvFaceWidget?.setMode?.(this._uvTransformMode);
    this.refreshUvFaceWidget?.();
  }

  /** @param {'face'|'gizmo'} style */
  setScaleHandleStyle(style) {
    this.gizmo?.setScaleHandleStyle?.(style);
  }

  /**
   * Geometry Face/Edge/Vertex selection overlays + gizmo (Phase 2F.1).
   * @param {object|null} selection
   * @param {object|null} world
   * @param {{ faceNormalWorld?: {x:number,y:number,z:number}|null } } [options]
   */
  setGeometrySelection(selection, world = null, options = {}) {
    this.geometrySelection = selection && selection.items?.length
      ? {
          mode: selection.mode || 'face',
          items: selection.items.map((it) => ({
            actorId: it.actorId,
            ids: [...it.ids],
          })),
          primary: selection.primary || null,
        }
      : null;
    this._refreshGeometryFaceOverlays(world);
    if (this.geometrySelection) {
      this.gizmo?.setGeometryElementMode?.(true, options.faceNormalWorld || null);
      this._updateGeometryGizmo(world, options.gizmoCenter || null);
    } else {
      this.gizmo?.setGeometryElementMode?.(false, null);
      this._updateGizmo(world);
    }
    // Re-apply actor chrome so geometry picks drop the whole-brush highlight.
    this.setSelection(this.selectedActorIds, world);
  }

  _clearGeometryFaceOverlays() {
    for (const overlay of this._geometryFaceOverlays) {
      overlay.parent?.remove(overlay);
      disposeObject(overlay);
    }
    this._geometryFaceOverlays = [];
  }

  _refreshGeometryFaceOverlays(world = null) {
    this._clearGeometryFaceOverlays();
    if (!this.geometrySelection?.items?.length || !this.editMode) return;
    const mode = this.geometrySelection.mode || 'face';

    for (const item of this.geometrySelection.items) {
      const actor = world?.getActor?.(item.actorId)
        || this._actorMeshes.get(item.actorId)?.actor;
      const convex = actor?.getComponent?.('ConvexBrush');
      const entry = this._actorMeshes.get(item.actorId);
      if (!convex?.geometry || !entry?.group) continue;
      const want = new Set(item.ids);

      if (mode === 'edge') {
        for (const key of want) {
          const overlay = this._buildEdgeOverlayLine(convex.geometry, key);
          if (!overlay) continue;
          entry.group.add(overlay);
          this._geometryFaceOverlays.push(overlay);
        }
        continue;
      }

      if (mode === 'vertex') {
        for (const vid of want) {
          const overlay = this._buildVertexOverlayHandle(convex.geometry, vid);
          if (!overlay) continue;
          entry.group.add(overlay);
          this._geometryFaceOverlays.push(overlay);
        }
        continue;
      }

      for (const face of convex.geometry.faces || []) {
        if (!want.has(face.id)) continue;
        const overlay = this._buildFaceOverlayMesh(convex.geometry, face);
        if (!overlay) continue;
        // Parent under actor group so local coords match.
        entry.group.add(overlay);
        this._geometryFaceOverlays.push(overlay);
      }
    }
  }

  _buildVertexOverlayHandle(geometry, vertexId) {
    const v = (geometry.vertices || []).find((x) => x.id === vertexId);
    if (!v?.p) return null;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 10),
      new THREE.MeshBasicMaterial({
        color: 0xf0c040,
        depthTest: true,
        transparent: true,
        opacity: 0.95,
      }),
    );
    mesh.position.set(toMeters(v.p[0]), toMeters(v.p[1]), toMeters(v.p[2]));
    mesh.renderOrder = 11;
    mesh.userData.editorOnly = true;
    mesh.userData.geometryVertexOverlay = true;
    mesh.userData.pickable = false;
    return mesh;
  }

  _buildEdgeOverlayLine(geometry, edgeKeyStr) {
    const parts = parseEdgeKey(edgeKeyStr);
    if (!parts) return null;
    const vmap = new Map((geometry.vertices || []).map((v) => [v.id, v.p]));
    const p0 = vmap.get(parts[0]);
    const p1 = vmap.get(parts[1]);
    if (!p0 || !p1) return null;
    const positions = [
      toMeters(p0[0]), toMeters(p0[1]), toMeters(p0[2]),
      toMeters(p1[0]), toMeters(p1[1]), toMeters(p1[2]),
    ];
    const lineGeom = new LineGeometry();
    lineGeom.setPositions(positions);
    const size = new THREE.Vector2();
    this.renderer?.getSize?.(size);
    const mat = new LineMaterial({
      color: 0xf0c040,
      linewidth: 3,
      transparent: true,
      opacity: 0.95,
      depthTest: true,
      worldUnits: false,
      resolution: size.x > 0 ? size.clone() : new THREE.Vector2(1, 1),
    });
    const line = new Line2(lineGeom, mat);
    line.computeLineDistances();
    line.renderOrder = 10;
    line.userData.editorOnly = true;
    line.userData.geometryEdgeOverlay = true;
    line.userData.pickable = false;
    return line;
  }

  _buildFaceOverlayMesh(geometry, face) {
    const vmap = new Map((geometry.vertices || []).map((v) => [v.id, v.p]));
    const loop = face.loop || [];
    if (loop.length < 3) return null;
    const linePos = [];
    const fillPos = [];
    const pts = loop.map((id) => vmap.get(id)).filter(Boolean);
    if (pts.length < 3) return null;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      linePos.push(
        toMeters(a[0]), toMeters(a[1]), toMeters(a[2]),
        toMeters(b[0]), toMeters(b[1]), toMeters(b[2]),
      );
    }
    for (let i = 1; i < pts.length - 1; i += 1) {
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        fillPos.push(toMeters(p[0]), toMeters(p[1]), toMeters(p[2]));
      }
    }
    if (!linePos.length || !fillPos.length) return null;

    const group = new THREE.Group();
    group.userData.editorOnly = true;
    group.userData.geometryFaceOverlay = true;
    group.userData.pickable = false;

    const fillGeom = new THREE.BufferGeometry();
    fillGeom.setAttribute('position', new THREE.Float32BufferAttribute(fillPos, 3));
    const fill = new THREE.Mesh(
      fillGeom,
      new THREE.MeshBasicMaterial({
        color: 0xf0c040,
        transparent: true,
        opacity: 0.35,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    fill.renderOrder = 9;
    fill.userData.editorOnly = true;
    fill.userData.geometryFaceOverlay = true;
    fill.userData.pickable = false;
    group.add(fill);

    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    const lines = new THREE.LineSegments(
      lineGeom,
      new THREE.LineBasicMaterial({
        color: 0xf0c040,
        transparent: true,
        opacity: 0.95,
        depthTest: true,
        depthWrite: false,
      }),
    );
    lines.renderOrder = 10;
    lines.userData.editorOnly = true;
    lines.userData.geometryFaceOverlay = true;
    lines.userData.pickable = false;
    group.add(lines);
    return group;
  }

  _updateGeometryGizmo(world, centerOverride = null) {
    if (!this.gizmo || !this.editMode) return;
    const center = centerOverride || this._geometrySelectionWorldCenter(world);
    if (!center) {
      this.gizmo.update([], null);
      return;
    }
    this.gizmo.update([{ position: center }], { position: center });
  }

  _geometrySelectionWorldCenter(world) {
    const sel = this.geometrySelection;
    if (!sel?.items?.length) return null;
    let x = 0;
    let y = 0;
    let z = 0;
    let n = 0;
    const mode = sel.mode || 'face';
    for (const item of sel.items) {
      const actor = world?.getActor?.(item.actorId)
        || this._actorMeshes.get(item.actorId)?.actor;
      const convex = actor?.getComponent?.('ConvexBrush');
      if (!convex?.geometry) continue;
      const local = mode === 'edge'
        ? edgesCentroidLocal(convex.geometry, item.ids)
        : mode === 'vertex'
          ? verticesCentroidLocal(convex.geometry, item.ids)
          : facesCentroidLocal(convex.geometry, item.ids);
      const worldMat = getWorldMatrix(actor, world || actor.world);
      const wp = mat4TransformPoint(worldMat, { x: local[0], y: local[1], z: local[2] });
      x += wp.x;
      y += wp.y;
      z += wp.z;
      n += 1;
    }
    if (!n) return null;
    return { x: x / n, y: y / n, z: z / n };
  }

  setPivotEditMode(enabled) {
    this._pivotEditMode = Boolean(enabled);
    this.gizmo?.setMode?.('move');
  }

  setGizmoSpace(space) {
    this._gizmoSpace = space === 'local' ? 'local' : 'world';
    this.gizmo?.setSpace?.(this._gizmoSpace);
    if (this.selectedActorIds?.length) {
      this._updateGizmo(this.world);
    }
  }

  _updateGizmo(world) {
    if (!this.gizmo || !this._showSelectionChrome() || this._uvEditMode) {
      this.gizmo?.setVisible?.(false);
      return;
    }
    if (this.geometrySelection?.items?.length) {
      this._updateGeometryGizmo(world);
      return;
    }
    this.gizmo.setGeometryElementMode?.(false, null);
    if (this._pivotEditMode) this.gizmo.setMode?.('move');
    this.gizmo.setSpace?.(this._gizmoSpace || 'world');
    if (this._snapHelperSource?.actorId) {
      const refreshed = this.refreshSnapSourceWorld?.(this._snapHelperSource) || this._snapHelperSource;
      this._snapHelperSource = refreshed;
      if (refreshed?.world) {
        this._snapHelperPivot = {
          x: refreshed.world.x,
          y: refreshed.world.y,
          z: refreshed.world.z,
        };
      }
    }
    if (this._snapHelperPivot) {
      const pivot = this._snapHelperPivot;
      const state = { position: { x: pivot.x, y: pivot.y, z: pivot.z } };
      this.gizmo.setLocalRotation?.(null);
      this.gizmo.update([state], state);
      return;
    }
    const brushStates = [];
    let primary = null;
    let primaryActor = null;
    for (const id of this.selectedActorIds) {
      const actor = world?.getActor?.(id) || this._actorMeshes.get(id)?.actor;
      if (!actor) continue;
      const brush = actor.getComponent?.('Brush');
      const worldPos = getWorldTransform(actor, world || actor.world).position;
      const state = {
        position: { ...worldPos },
        // Face-scale handles only for brushes (parametric actors keep size in Details).
        size: brush && !this._pivotEditMode ? { ...brush.size } : undefined,
      };
      brushStates.push(state);
      if (!primary) {
        primary = state;
        primaryActor = actor;
      }
    }
    if (primaryActor && (this._gizmoSpace || 'world') === 'local') {
      const wt = getWorldTransform(primaryActor, world || primaryActor.world);
      this.gizmo.setLocalRotation?.(wt.rotation);
    } else {
      this.gizmo.setLocalRotation?.(null);
    }
    this.gizmo.update(brushStates, primary);
  }

  _clearSelectionHelpers() {
    for (const helper of this._selectionHelpers) {
      this.scene.remove(helper);
      disposeObject(helper);
    }
    this._selectionHelpers = [];
  }

  /**
   * Bounds for selection chrome: authored meshes only (skip World Solid ghost /
   * other editorOnly helpers so subtractive maps don't get a level-sized box).
   * Falls back to the full group when the actor is helper-only (subtract cutters).
   */
  _selectionBoundsForEntry(entry) {
    if (!entry?.group) return null;
    const box = new THREE.Box3();
    let any = false;
    entry.group.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry || !obj.visible) return;
      // Skip gizmos / ghosts; keep stamped edit content (NpcCharacter) in the box.
      if (obj.userData.editorOnly && !obj.userData.viewportDisplayContent) return;
      if (obj.userData.bbSelectionChrome) return;
      const meshBox = new THREE.Box3().setFromObject(obj);
      if (meshBox.isEmpty()) return;
      box.union(meshBox);
      any = true;
    });
    if (any) return box;
    const fallback = new THREE.Box3().setFromObject(entry.group);
    return fallback.isEmpty() ? null : fallback;
  }

  /**
   * Whole-object selection tint: a 50%-opacity overlay in the selection color on
   * every pickable mesh of the selected actor. Overlays share the mesh geometry,
   * so only their materials are disposed.
   * Subtract cutter fills are editorOnly but must still tint when selected.
   * NpcCharacter markers and loaded bodies are editorOnly character previews.
   */
  _addObjectHighlight(group) {
    if (!group) return;
    const tint = new THREE.Color(this.viewportColors.selection);
    if (!this._objectHighlightOverlays) this._objectHighlightOverlays = [];
    group.traverse((obj) => {
      if (!obj.isMesh || !obj.userData.pickable || !obj.geometry) return;
      if (
        obj.userData.editorOnly
        && obj.userData.brushOperation !== 'subtract'
        && !obj.userData.viewportDisplayContent
        && !obj.userData.bbCharacterPreview
      ) return;
      // Keep reflection-probe chrome visible — a solid tint hides the cube-map reflections.
      if (obj.userData.bbProbeProxy) return;
      // Subtract fills are translucent and coplanar with World Solid — bias a bit more
      // so the tint stays readable without depthTest:false (that painted a flat unlit shell
      // and fought the Selection opacity slider).
      const subtractFill = obj.userData.brushOperation === 'subtract';
      const material = new THREE.MeshBasicMaterial({
        color: tint,
        transparent: true,
        opacity: this.selectionHighlightOpacity ?? 0.5,
        depthWrite: false,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: subtractFill ? -4 : -1,
        polygonOffsetUnits: subtractFill ? -4 : -1,
        side: THREE.DoubleSide,
      });
      const overlay = this._createObjectHighlightOverlay(obj, material);
      overlay.name = 'ObjectHighlight';
      overlay.renderOrder = subtractFill ? 10 : 8;
      overlay.userData.editorOnly = true;
      overlay.userData.bbSelectionChrome = true;
      overlay.userData.pickable = false;
      overlay.visible = this._showSelectionChrome();
      obj.add(overlay);
      this._objectHighlightOverlays.push(overlay);
    });
  }

  /**
   * Skinned character / mesh bodies deform in the vertex shader. A regular Mesh
   * overlay would draw the bind pose (often 0.01 scale) and disappear, leaving
   * only the selection box.
   */
  _createObjectHighlightOverlay(source, material) {
    if (source.isSkinnedMesh && source.skeleton) {
      const overlay = new THREE.SkinnedMesh(source.geometry, material);
      overlay.bindMode = source.bindMode;
      overlay.bind(source.skeleton, source.bindMatrix);
      overlay.frustumCulled = source.frustumCulled;
      if (source.morphTargetInfluences) {
        overlay.morphTargetInfluences = source.morphTargetInfluences;
      }
      if (source.morphTargetDictionary) {
        overlay.morphTargetDictionary = source.morphTargetDictionary;
      }
      return overlay;
    }
    const overlay = new THREE.Mesh(source.geometry, material);
    overlay.frustumCulled = source.frustumCulled;
    return overlay;
  }

  _clearObjectHighlights() {
    for (const overlay of this._objectHighlightOverlays || []) {
      overlay.parent?.remove(overlay);
      overlay.material?.dispose?.();
    }
    this._objectHighlightOverlays = [];
  }
}
