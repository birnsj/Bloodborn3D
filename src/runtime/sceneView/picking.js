// Methods of SceneView, grouped by concern. Attached to SceneView.prototype in SceneView.js.
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { getWorldMatrix } from '../../core/hierarchy.js';
import { mat4TransformPoint } from '../../core/math3d.js';
import { listGeometryEdges, parseEdgeKey } from '../../geometry/edits.js';
import { getStructuralComponent, surfaceIdFromHit } from '../../geometry/surfaces.js';
import { distPointToSegment2D, closestParamOnSegment2D } from './shared.js';
import { screenPxToWorld } from './screenSize.js';
import {
  isPickMeshHierarchyVisible,
  resolveActorIdFromWorldHits,
} from './actorPickPreference.js';
/** Light click target radius in screen pixels: a light is as easy to click far away as close. */
const LIGHT_PICK_RADIUS_PX = 14;
const _lightPickCenter = new THREE.Vector3();
const _lightPickParentScale = new THREE.Vector3();

export class PickingMethods {
  getRaycaster(normalizedX, normalizedY, camera = this.camera) {
    this._pointer.set(normalizedX, normalizedY);
    this._raycaster.setFromCamera(this._pointer, camera);
    return this._raycaster;
  }

  pickGizmo(normalizedX, normalizedY, camera = this.camera) {
    if (!this.gizmo || !this._showSelectionChrome() || this._uvEditMode) return null;
    this.gizmo.updateScreenScale?.(camera);
    const raycaster = this.getRaycaster(normalizedX, normalizedY, camera);
    return this.gizmo.pick(raycaster);
  }

  pickUvFaceWidget(normalizedX, normalizedY, camera = this.camera) {
    if (!this.uvFaceWidget || !this._uvEditMode || !this._gameViewShows?.('uvWidget')) return null;
    this.uvFaceWidget.updateScreenScale?.(camera);
    const raycaster = this.getRaycaster(normalizedX, normalizedY, camera);
    return this.uvFaceWidget.pick(raycaster);
  }

  /**
   * @param {number} normalizedX
   * @param {number} normalizedY
   * @param {object} [camera]
   * @param {{ preferWorldSolid?: boolean, preferSubtractCutters?: boolean }} [options]
   *   Default prefers subtract cutter brushes over whole-level World Solid.
   *   preferWorldSolid (Alt+click): select the substrate instead.
   */
  pickActorId(normalizedX, normalizedY, camera = this.camera, options = {}) {
    const hits = this.pickWorldHits(normalizedX, normalizedY, camera, { includeLightTargets: true });
    return resolveActorIdFromWorldHits(hits, {
      preferSubtractCutters: options.preferSubtractCutters !== false,
      preferWorldSolid: Boolean(options.preferWorldSolid),
      // Spatial room ownership when World Solid is nearest but fill missed the ray.
      world: this.world || options.world || null,
    });
  }

  /**
   * Resize a light's click target for this camera. Returns false (not pickable) while the light's
   * helpers are hidden by the Lights toggle, so an invisible light cannot be clicked.
   */
  _sizeLightPickProxy(proxy, camera) {
    const gizmo = proxy.parent;
    if (!gizmo?.visible) return false;
    proxy.getWorldPosition(_lightPickCenter);
    // The click target is the icon's footprint, so it grows with the Icons slider.
    const radiusPx = Math.max(LIGHT_PICK_RADIUS_PX, (this.lightIconSizePx || 0) / 2);
    const worldRadius = screenPxToWorld(camera, _lightPickCenter, radiusPx);
    _lightPickParentScale.setFromMatrixScale(gizmo.matrixWorld);
    proxy.scale.setScalar(worldRadius / (_lightPickParentScale.x || 1));
    proxy.updateMatrixWorld();
    return true;
  }

  /**
   * Pick a semantic surface under the cursor (Phase 2E.1).
   * @returns {{ actorId: string, surfaceId: string, componentType: string } | null}
   */
  pickSurface(normalizedX, normalizedY, camera = this.camera) {
    const raycaster = this.getRaycaster(normalizedX, normalizedY, camera);
    const meshes = [];
    this.root.traverse((obj) => {
      if (obj.isMesh && obj.userData.pickable && !obj.userData.placementIgnore && !obj.userData.editorOnly) {
        meshes.push(obj);
      }
    });
    const intersects = raycaster.intersectObjects(meshes, false);
    for (const inter of intersects) {
      const actorId = inter.object.userData.actorId;
      if (!actorId) continue;
      const entry = this._actorMeshes.get(actorId);
      const actor = entry?.actor;
      if (actor && !this._isActorEditorVisible(actor, actor.world)) continue;
      // Locked still picks for surface dress (World Solid is locked but must
      // accept material drag / Face Texture). Lock only blocks transforms.
      const comp = getStructuralComponent(actor);
      if (!comp) continue;
      const surfaceId = surfaceIdFromHit(inter.object, inter.faceIndex);
      if (!surfaceId) continue;
      return {
        actorId,
        surfaceId,
        componentType: comp.type,
        faceIndex: inter.faceIndex,
        // Pin the highlight to this draw mesh — multi-solid brushes / stairs share
        // semantic surfaceIds across pieces, and outlining every piece looks like
        // "all materials" selected.
        meshUuid: inter.object.uuid,
        point: inter.point?.clone?.() || null,
      };
    }
    return null;
  }

  /**
   * Pick a ConvexBrush face for Geometry Face mode (Phase 2F.1).
   * @returns {{ actorId: string, faceId: string, pointLocal: {x,y,z}|null } | null}
   */
  pickGeometryFace(normalizedX, normalizedY, camera = this.camera) {
    const hit = this.pickSurface(normalizedX, normalizedY, camera);
    if (!hit || hit.componentType !== 'ConvexBrush') return null;
    const entry = this._actorMeshes.get(hit.actorId);
    const actor = entry?.actor;
    const convex = actor?.getComponent?.('ConvexBrush');
    if (!convex?.isValid) return null;
    let pointLocal = null;
    if (hit.point && entry?.group) {
      const local = entry.group.worldToLocal(hit.point.clone());
      pointLocal = {
        x: local.x * 100,
        y: local.y * 100,
        z: local.z * 100,
      };
    }
    return {
      actorId: hit.actorId,
      faceId: hit.surfaceId,
      pointLocal,
    };
  }

  /**
   * Screen-space edge pick (Phase 2F.2).
   * Nearest projected edge within thresholdPx; depth-checked against brush hit unless xray.
   * @returns {{ actorId: string, edgeKey: string, pointLocal: {x,y,z}|null } | null}
   */
  pickGeometryEdge(normalizedX, normalizedY, camera = this.camera, options = {}) {
    const thresholdPx = Number(options.thresholdPx) > 0
      ? Number(options.thresholdPx)
      : this.geometryEdgePickThresholdPx;
    const xray = Boolean(options.xray);
    const cam = camera || this.camera;
    if (!cam) return null;

    const size = new THREE.Vector2();
    this.renderer?.getSize?.(size);
    const width = size.x || this.renderer?.domElement?.clientWidth || 1;
    const height = size.y || this.renderer?.domElement?.clientHeight || 1;
    const pointerPx = {
      x: (normalizedX * 0.5 + 0.5) * width,
      y: (-normalizedY * 0.5 + 0.5) * height,
    };

    const surfaceHit = this.pickSurface(normalizedX, normalizedY, cam);
    const surfaceDist = surfaceHit?.point
      ? cam.position.distanceTo(surfaceHit.point)
      : null;

    let best = null;
    let bestDist = thresholdPx;

    for (const [actorId, entry] of this._actorMeshes) {
      const actor = entry?.actor;
      const convex = actor?.getComponent?.('ConvexBrush');
      if (!convex?.isValid || !convex.geometry || !entry?.group) continue;
      if (!xray && surfaceHit && surfaceHit.actorId !== actorId) continue;

      const worldMat = getWorldMatrix(actor, actor.world);
      const vmap = new Map((convex.geometry.vertices || []).map((v) => [v.id, v.p]));
      const edges = listGeometryEdges(convex.geometry);

      for (const key of edges) {
        const parts = parseEdgeKey(key);
        if (!parts) continue;
        const a = vmap.get(parts[0]);
        const b = vmap.get(parts[1]);
        if (!a || !b) continue;

        const wa = mat4TransformPoint(worldMat, { x: a[0], y: a[1], z: a[2] });
        const wb = mat4TransformPoint(worldMat, { x: b[0], y: b[1], z: b[2] });
        const pa = new THREE.Vector3(toMeters(wa.x), toMeters(wa.y), toMeters(wa.z));
        const pb = new THREE.Vector3(toMeters(wb.x), toMeters(wb.y), toMeters(wb.z));

        // Depth check: reject edges clearly behind the surface hit.
        if (!xray && surfaceDist != null) {
          const mid = pa.clone().add(pb).multiplyScalar(0.5);
          const midDist = cam.position.distanceTo(mid);
          if (midDist > surfaceDist + 0.05) continue;
        }

        const sa = this._projectToScreenPx(pa, cam, width, height);
        const sb = this._projectToScreenPx(pb, cam, width, height);
        if (!sa || !sb) continue;
        const dist = distPointToSegment2D(pointerPx, sa, sb);
        if (dist < bestDist) {
          bestDist = dist;
          const t = closestParamOnSegment2D(pointerPx, sa, sb);
          const localHint = [
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t,
          ];
          best = {
            actorId,
            edgeKey: key,
            pointLocal: { x: localHint[0], y: localHint[1], z: localHint[2] },
            screenDist: dist,
          };
        }
      }
    }
    return best;
  }

  _projectToScreenPx(worldMeters, camera, width, height) {
    const v = worldMeters.clone().project(camera);
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) return null;
    if (v.z < -1 || v.z > 1) return null;
    return {
      x: (v.x * 0.5 + 0.5) * width,
      y: (-v.y * 0.5 + 0.5) * height,
    };
  }

  /**
   * Screen-space vertex pick (Phase 2F.3).
   * Nearest projected vertex within thresholdPx; depth-checked unless xray.
   * @returns {{ actorId: string, vertexId: string, pointLocal: {x,y,z}|null } | null}
   */
  pickGeometryVertex(normalizedX, normalizedY, camera = this.camera, options = {}) {
    const thresholdPx = Number(options.thresholdPx) > 0
      ? Number(options.thresholdPx)
      : this.geometryVertexPickThresholdPx;
    const xray = Boolean(options.xray);
    const cam = camera || this.camera;
    if (!cam) return null;

    const size = new THREE.Vector2();
    this.renderer?.getSize?.(size);
    const width = size.x || this.renderer?.domElement?.clientWidth || 1;
    const height = size.y || this.renderer?.domElement?.clientHeight || 1;
    const pointerPx = {
      x: (normalizedX * 0.5 + 0.5) * width,
      y: (-normalizedY * 0.5 + 0.5) * height,
    };

    const surfaceHit = this.pickSurface(normalizedX, normalizedY, cam);
    const surfaceDist = surfaceHit?.point
      ? cam.position.distanceTo(surfaceHit.point)
      : null;

    let best = null;
    let bestDist = thresholdPx;

    for (const [actorId, entry] of this._actorMeshes) {
      const actor = entry?.actor;
      const convex = actor?.getComponent?.('ConvexBrush');
      if (!convex?.isValid || !convex.geometry || !entry?.group) continue;
      if (!xray && surfaceHit && surfaceHit.actorId !== actorId) continue;

      const worldMat = getWorldMatrix(actor, actor.world);
      for (const vert of convex.geometry.vertices || []) {
        const p = vert.p;
        if (!p) continue;
        const wp = mat4TransformPoint(worldMat, { x: p[0], y: p[1], z: p[2] });
        const wm = new THREE.Vector3(toMeters(wp.x), toMeters(wp.y), toMeters(wp.z));

        if (!xray && surfaceDist != null) {
          const d = cam.position.distanceTo(wm);
          if (d > surfaceDist + 0.05) continue;
        }

        const sp = this._projectToScreenPx(wm, cam, width, height);
        if (!sp) continue;
        const dist = Math.hypot(pointerPx.x - sp.x, pointerPx.y - sp.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = {
            actorId,
            vertexId: vert.id,
            pointLocal: { x: p[0], y: p[1], z: p[2] },
            screenDist: dist,
          };
        }
      }
    }
    return best;
  }

  /**
   * @param {object|object[]|null} selection one face, a list of faces, or null/[]
   */
  setSurfaceSelection(selection) {
    const list = Array.isArray(selection)
      ? selection
      : (selection?.actorId && selection?.surfaceId ? [selection] : []);
    this.selectedSurfaces = list.map((s) => {
      const out = { actorId: s.actorId, surfaceId: s.surfaceId };
      if (s.meshUuid) out.meshUuid = s.meshUuid;
      if (Number.isFinite(s.faceIndex)) out.faceIndex = s.faceIndex;
      return this._relinkSurfacePick(out);
    }).filter((s) => s.actorId && s.surfaceId);
    this.selectedSurface = this.selectedSurfaces[this.selectedSurfaces.length - 1] || null;
    // Rebuild the actor box so it hides/shows with the face selection.
    this.setSelection(this.selectedActorIds);
    this._refreshSurfaceHighlight();
    if (this.selectedSurface) this.setUvWidgetSurface?.(this.selectedSurface);
    else this.refreshUvFaceWidget?.();
  }

  /**
   * @param {{ actorId: string, surfaceId: string, meshUuid?: string|null, faceIndex?: number|null } | null} selection
   */
  setAlignReferenceSurface(selection) {
    if (selection?.actorId && selection?.surfaceId) {
      this.alignReferenceSurface = { actorId: selection.actorId, surfaceId: selection.surfaceId };
      if (selection.meshUuid) this.alignReferenceSurface.meshUuid = selection.meshUuid;
      if (Number.isFinite(selection.faceIndex)) this.alignReferenceSurface.faceIndex = selection.faceIndex;
      this.alignReferenceSurface = this._relinkSurfacePick(this.alignReferenceSurface);
    } else {
      this.alignReferenceSurface = null;
    }
    this._refreshSurfaceHighlight();
  }

  _clearSurfaceHighlight() {
    this._restoreSurfaceEmissives();
  }

  /**
   * Remove face highlight fill overlays. Overlays share the brush geometry, so
   * only their materials are disposed (never the geometry).
   */
  _restoreSurfaceEmissives() {
    for (const overlay of this._surfaceHighlightOverlays || []) {
      overlay.parent?.remove(overlay);
      if (Array.isArray(overlay.material)) {
        for (const m of overlay.material) m.dispose?.();
      } else {
        overlay.material?.dispose?.();
      }
    }
    this._surfaceHighlightOverlays = [];
  }

  /**
   * UV / material rebuilds dispose the draw mesh and give it a new uuid. Keep the
   * face pick pinned to the live mesh when the old uuid is gone and only one
   * remaining mesh on that actor still shows the surface.
   */
  _relinkSurfacePick(sel) {
    if (!sel?.actorId || !sel?.surfaceId || !sel.meshUuid) return sel;
    const meshes = [];
    const entry = this._actorMeshes.get(sel.actorId);
    entry?.group?.traverse?.((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      if (!obj.userData.pickable || obj.userData.editorOnly) return;
      if (obj.userData.actorId && obj.userData.actorId !== sel.actorId) return;
      meshes.push(obj);
    });
    if (meshes.some((mesh) => mesh.uuid === sel.meshUuid)) return sel;
    const candidates = meshes.filter((mesh) => {
      const ids = mesh.userData?.surfaceIds;
      return Array.isArray(ids) && ids.includes(sel.surfaceId);
    });
    if (candidates.length !== 1) return sel;
    return { ...sel, meshUuid: candidates[0].uuid };
  }

  _relinkSelectedSurfaceMeshes() {
    if (this.selectedSurfaces?.length) {
      this.selectedSurfaces = this.selectedSurfaces.map((sel) => this._relinkSurfacePick(sel));
      this.selectedSurface = this.selectedSurfaces[this.selectedSurfaces.length - 1] || null;
    } else if (this.selectedSurface) {
      this.selectedSurface = this._relinkSurfacePick(this.selectedSurface);
    }
    if (this.alignReferenceSurface) {
      this.alignReferenceSurface = this._relinkSurfacePick(this.alignReferenceSurface);
    }
  }

  /**
   * Tint one semantic face with a selection-colored fill (no edge outline).
   * Matches by surfaceId on the hit mesh — not every slot that shares a material index.
   */
  _paintSurfaceHighlight(sel, color, opacity = this.selectionHighlightOpacity ?? 0.5) {
    if (!sel) return;
    const entry = this._actorMeshes.get(sel.actorId);
    if (!entry) return;
    const tint = color instanceof THREE.Color ? color : new THREE.Color(color);
    if (!this._surfaceHighlightOverlays) this._surfaceHighlightOverlays = [];
    entry.group.traverse((obj) => {
      if (!obj.isMesh || !obj.userData.pickable || obj.userData.editorOnly) return;
      if (!obj.geometry) return;
      if (obj.userData.actorId && obj.userData.actorId !== sel.actorId) return;
      if (sel.meshUuid && obj.uuid !== sel.meshUuid) return;
      const ids = obj.userData.surfaceIds;
      if (!ids?.length || !Array.isArray(obj.material)) return;
      if (!ids.includes(sel.surfaceId)) return;
      const hidden = new THREE.MeshBasicMaterial({ visible: false });
      const tintMat = new THREE.MeshBasicMaterial({
        color: tint,
        transparent: true,
        opacity,
        depthWrite: false,
        // Depth-tested so face tint stays shaded with the mesh and tracks Selection opacity.
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        side: THREE.DoubleSide,
      });
      // Visible only for groups whose surfaceIds[i] matches — not indexOf(material).
      const mats = ids.map((id) => (id === sel.surfaceId ? tintMat : hidden));
      const overlay = new THREE.Mesh(obj.geometry, mats);
      overlay.name = 'SurfaceHighlight';
      overlay.renderOrder = 10;
      overlay.userData.editorOnly = true;
      overlay.userData.pickable = false;
      overlay.userData.bbSurfaceHighlightFill = true;
      // Selected-face tint survives Game View (G); align-reference amber does not.
      const keepInGameView = (this.selectedSurfaces || [])
        .some((s) => s.actorId === sel.actorId && s.surfaceId === sel.surfaceId)
        || Boolean(this.selectedSurface
          && this.selectedSurface.actorId === sel.actorId
          && this.selectedSurface.surfaceId === sel.surfaceId);
      if (keepInGameView) overlay.userData.bbSelectionChrome = true;
      overlay.userData.bbSurfaceId = sel.surfaceId;
      overlay.userData.bbSurfaceMeshUuid = obj.uuid;
      overlay.visible = keepInGameView
        ? (this._showSelectionChrome?.() ?? true)
        : (this._gameViewShows?.('surfaceHighlight') ?? this._showEditorOverlays?.() ?? true);
      obj.add(overlay);
      this._surfaceHighlightOverlays.push(overlay);
    });
  }

  _refreshSurfaceHighlight() {
    this._restoreSurfaceEmissives();
    if (!this.editMode) return;
    this._relinkSelectedSurfaceMeshes();
    // Reference (amber) then selection (viewport selection color) so target wins if same.
    if (this.alignReferenceSurface) {
      this._paintSurfaceHighlight(this.alignReferenceSurface, 0xe8a838);
    }
    const surfaces = (this.selectedSurfaces?.length
      ? this.selectedSurfaces
      : (this.selectedSurface ? [this.selectedSurface] : []));
    for (const sel of surfaces) {
      this._paintSurfaceHighlight(sel, this.viewportColors.selection);
    }
  }

  /**
   * Raycast all pickable meshes (including non-collidable props).
   * Returns nearest-first hits in editor units with normals and actor metadata.
   * options.includeLightTargets: also hit the screen-sized light click targets. Used for select and the
   * right-click menu only; placement, measure and drops need real surfaces, not a light's halo.
   */
  pickWorldHits(normalizedX, normalizedY, camera = this.camera, options = {}) {
    const raycaster = this.getRaycaster(normalizedX, normalizedY, camera);
    const meshes = [];
    this.root.traverse((obj) => {
      if (obj.userData.lightPickProxy) {
        if (options.includeLightTargets && this._sizeLightPickProxy(obj, camera)) meshes.push(obj);
        return;
      }
      // Lensflare host mesh is screen-space only — never a world pick target.
      if (obj.isLensflare || obj.userData?.bbLensflare) return;
      // pickThrough: light range / cone / halo volumes. Clicks pass through them to what is behind.
      // Skip hierarchy-hidden meshes — except subtract cutter fills, which stay pickable when
      // Edges/Subtract helpers are hidden so clicks still select the room brush (not World Solid).
      if (
        obj.isMesh
        && obj.userData.pickable
        && !obj.userData.placementIgnore
        && !obj.userData.pickThrough
      ) {
        const hiddenOk = obj.userData.brushOperation === 'subtract'
          && this.editMode
          && !this.gameView;
        if (isPickMeshHierarchyVisible(obj) || hiddenOk) {
          meshes.push(obj);
        }
      }
    });
    const intersects = raycaster.intersectObjects(meshes, false);
    const seen = new Set();
    const hits = [];
    for (const inter of intersects) {
      const actorId = inter.object.userData.actorId || null;
      const key = `${actorId}|${inter.faceIndex}|${inter.distance.toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const entry = actorId ? this._actorMeshes.get(actorId) : null;
      const actor = entry?.actor || null;
      // Skip layer-hidden / actor-hidden in edit mode (Play uses authored visibility only via group.visible).
      if (actor && !this._isActorEditorVisible(actor, actor.world)) continue;
      const tags = actor?.tags ? [...actor.tags] : [];
      let brushKind = null;
      if (tags.includes('ceiling')) brushKind = 'ceiling';
      else if (tags.includes('floor')) brushKind = 'floor';
      else if (tags.includes('wall')) brushKind = 'wall';
      else if (tags.includes('box')) brushKind = 'box';

      const n = inter.face?.normal
        ? inter.face.normal.clone()
        : new THREE.Vector3(0, 1, 0);
      // Transform normal into world space.
      const normalMatrix = new THREE.Matrix3().getNormalMatrix(inter.object.matrixWorld);
      n.applyMatrix3(normalMatrix).normalize();

      hits.push({
        actorId,
        // Semantic face under the cursor (null for meshes without surface groups).
        surfaceId: surfaceIdFromHit(inter.object, inter.faceIndex) || null,
        distance: inter.distance,
        point: {
          x: inter.point.x * 100,
          y: inter.point.y * 100,
          z: inter.point.z * 100,
        },
        normal: { x: n.x, y: n.y, z: n.z },
        tags,
        brushKind,
        locked: actor ? this._isActorEditorLocked(actor, actor.world) : false,
        visible: actor ? this._isActorEditorVisible(actor, actor.world) : true,
        editorOnly: Boolean(inter.object.userData.editorOnly),
        brushOperation: inter.object.userData.brushOperation || null,
        worldSolid: tags.includes('world-solid'),
        lightPickProxy: Boolean(inter.object.userData.lightPickProxy),
        placeable: inter.object.userData.placeable !== false,
        collidable: actor?.getComponent?.('Brush')?.collidable
          ?? actor?.getComponent?.('StaticMesh')?.collidable
          ?? true,
        componentType: actor?.components?.find((c) => c.enabled)?.type || null,
      });
    }
    return hits;
  }

  /**
   * Intersect construction plane y = planeY (editor units).
   */
  pickConstructionPoint(normalizedX, normalizedY, planeYEditor = 0, camera = this.camera) {
    const raycaster = this.getRaycaster(normalizedX, normalizedY, camera);
    const yMeters = toMeters(planeYEditor);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -yMeters);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, hit)) return null;
    return {
      x: hit.x * 100,
      y: planeYEditor,
      z: hit.z * 100,
    };
  }
}
