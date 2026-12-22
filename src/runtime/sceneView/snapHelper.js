// Methods of SceneView, grouped by concern. Attached to SceneView.prototype in SceneView.js.
import * as THREE from 'three';
import { toEditorUnits, toMeters } from '../../core/units.js';
import { getContentWorldMatrix } from '../../core/contentOffset.js';
import { mat4Invert, mat4TransformPoint } from '../../core/math3d.js';
import {
  actorHasSnapVertices,
  authoredSnapVerticesWorld,
  SNAP_MAX_CAMERA_DISTANCE_M,
  SNAP_NEARBY_RADIUS_PX,
  weldUniquePoints,
} from '../../geometry/snapVertices.js';
import { disposeObject } from './shared.js';

const _worldPos = new THREE.Vector3();
const _local = new THREE.Vector3();

function shouldSkipMesh(obj) {
  if (!obj?.isMesh) return true;
  if (obj.userData?.editorOnly) return true;
  if (obj.userData?.placementIgnore) return true;
  if (obj.userData?.geometryVertexOverlay) return true;
  if (obj.userData?.snapHelperOverlay) return true;
  return false;
}

function collectMeshWorldPoints(group) {
  const points = [];
  if (!group) return points;
  group.updateMatrixWorld?.(true);
  group.traverse((obj) => {
    if (shouldSkipMesh(obj)) return;
    const pos = obj.geometry?.attributes?.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i += 1) {
      _local.fromBufferAttribute(pos, i);
      _worldPos.copy(_local).applyMatrix4(obj.matrixWorld);
      points.push({
        x: toEditorUnits(_worldPos.x),
        y: toEditorUnits(_worldPos.y),
        z: toEditorUnits(_worldPos.z),
      });
    }
  });
  return weldUniquePoints(points);
}

export class SnapHelperMethods {
  _ensureSnapHelperState() {
    if (!this._snapVertexCache) this._snapVertexCache = new Map();
    if (!this._snapHelperOverlays) this._snapHelperOverlays = [];
    if (this.snapVertexPickThresholdPx == null) this.snapVertexPickThresholdPx = 12;
  }

  /**
   * Live unique world vertices for an actor. Brush / ConvexBrush prefer authored
   * data; mitered brushes and other types use the live mesh.
   */
  listSnapVerticesForActor(actorId) {
    this._ensureSnapHelperState();
    const entry = this._actorMeshes?.get(actorId);
    const actor = entry?.actor || this.world?.getActor?.(actorId);
    if (!actor || !actorHasSnapVertices(actor)) return [];
    if (!this._isActorEditorVisible?.(actor, actor.world || this.world)) return [];

    const epoch = entry?.visualEpoch || 0;
    const world = actor.world || this.world;
    const cached = this._snapVertexCache.get(actorId);
    let locals = cached && cached.epoch === epoch && cached.group === entry?.group
      ? cached.locals
      : null;

    if (!locals) {
      const convex = actor.getComponent?.('ConvexBrush');
      if (convex?.geometry?.vertices) {
        locals = authoredSnapVerticesWorld(actor, world).map((v) => ({
          actorId,
          local: v.local,
        }));
      } else if (entry?.group) {
        const worldPts = collectMeshWorldPoints(entry.group);
        const inv = mat4Invert(getContentWorldMatrix(actor, world));
        locals = worldPts.map((pt) => ({
          actorId,
          local: mat4TransformPoint(inv, pt),
        }));
        if (!locals.length) {
          locals = authoredSnapVerticesWorld(actor, world).map((v) => ({
            actorId,
            local: v.local,
          }));
        }
      } else {
        locals = authoredSnapVerticesWorld(actor, world).map((v) => ({
          actorId,
          local: v.local,
        }));
      }
      this._snapVertexCache.set(actorId, { epoch, group: entry?.group || null, locals });
    }

    const mat = getContentWorldMatrix(actor, world);
    return locals.map((v) => ({
      actorId,
      local: { ...v.local },
      world: mat4TransformPoint(mat, v.local),
    }));
  }

  listVisibleSnapVertices() {
    const out = [];
    for (const [actorId] of this._actorMeshes || []) {
      out.push(...this.listSnapVerticesForActor(actorId));
    }
    return out;
  }

  _snapPointerPx(normalizedX, normalizedY) {
    const size = new THREE.Vector2();
    this.renderer?.getSize?.(size);
    const width = size.x || this.renderer?.domElement?.clientWidth || 1;
    const height = size.y || this.renderer?.domElement?.clientHeight || 1;
    return {
      width,
      height,
      pointerPx: {
        x: (normalizedX * 0.5 + 0.5) * width,
        y: (-normalizedY * 0.5 + 0.5) * height,
      },
    };
  }

  _projectSnapWorld(worldEditor, camera, width, height) {
    const wm = new THREE.Vector3(
      toMeters(worldEditor.x),
      toMeters(worldEditor.y),
      toMeters(worldEditor.z),
    );
    return this._projectToScreenPx(wm, camera, width, height);
  }

  /**
   * Nearest snap vertex within thresholdPx.
   * @returns {{ actorId: string, world: {x,y,z}, local: {x,y,z}, screenDist: number } | null}
   */
  pickSnapVertex(normalizedX, normalizedY, camera = this.camera, options = {}) {
    this._ensureSnapHelperState();
    const cam = camera || this.camera;
    if (!cam) return null;
    const thresholdPx = Number(options.thresholdPx) > 0
      ? Number(options.thresholdPx)
      : this.snapVertexPickThresholdPx;
    const maxDistM = Number(options.maxCameraDistanceM) > 0
      ? Number(options.maxCameraDistanceM)
      : SNAP_MAX_CAMERA_DISTANCE_M;
    const { width, height, pointerPx } = this._snapPointerPx(normalizedX, normalizedY);

    const surfaceHit = this.pickSurface?.(normalizedX, normalizedY, cam);
    const surfaceDist = surfaceHit?.point
      ? cam.position.distanceTo(surfaceHit.point)
      : null;

    let best = null;
    let bestDist = thresholdPx;
    const camPos = cam.position;

    for (const vert of this.listVisibleSnapVertices()) {
      const wm = new THREE.Vector3(
        toMeters(vert.world.x),
        toMeters(vert.world.y),
        toMeters(vert.world.z),
      );
      const camDist = camPos.distanceTo(wm);
      if (camDist > maxDistM) continue;
      if (surfaceDist != null && camDist > surfaceDist + 0.05) continue;
      const sp = this._projectToScreenPx(wm, cam, width, height);
      if (!sp) continue;
      const dist = Math.hypot(pointerPx.x - sp.x, pointerPx.y - sp.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = {
          actorId: vert.actorId,
          world: { ...vert.world },
          local: vert.local ? { ...vert.local } : { ...vert.world },
          screenDist: dist,
        };
      }
    }
    return best;
  }

  listNearbySnapVertices(normalizedX, normalizedY, camera = this.camera, options = {}) {
    const cam = camera || this.camera;
    if (!cam) return [];
    const radiusPx = Number(options.radiusPx) > 0 ? Number(options.radiusPx) : SNAP_NEARBY_RADIUS_PX;
    const maxDistM = Number(options.maxCameraDistanceM) > 0
      ? Number(options.maxCameraDistanceM)
      : SNAP_MAX_CAMERA_DISTANCE_M;
    const { width, height, pointerPx } = this._snapPointerPx(normalizedX, normalizedY);
    const nearby = [];
    for (const vert of this.listVisibleSnapVertices()) {
      const wm = new THREE.Vector3(
        toMeters(vert.world.x),
        toMeters(vert.world.y),
        toMeters(vert.world.z),
      );
      if (cam.position.distanceTo(wm) > maxDistM) continue;
      const sp = this._projectToScreenPx(wm, cam, width, height);
      if (!sp) continue;
      const dist = Math.hypot(pointerPx.x - sp.x, pointerPx.y - sp.y);
      if (dist <= radiusPx) nearby.push(vert);
    }
    return nearby;
  }

  clearSnapHelperOverlays() {
    this._ensureSnapHelperState();
    for (const overlay of this._snapHelperOverlays) {
      overlay.parent?.remove(overlay);
      disposeObject(overlay);
    }
    this._snapHelperOverlays = [];
  }

  _addSnapDot(world, color, radius = 0.045) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 10, 8),
      new THREE.MeshBasicMaterial({
        color,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        opacity: 0.95,
        toneMapped: false,
      }),
    );
    mesh.position.set(toMeters(world.x), toMeters(world.y), toMeters(world.z));
    mesh.renderOrder = 20;
    mesh.userData.editorOnly = true;
    mesh.userData.snapHelperOverlay = true;
    mesh.userData.pickable = false;
    this.scene.add(mesh);
    this._snapHelperOverlays.push(mesh);
  }

  /**
   * Nearby cyan dots, gold hover, amber source.
   * @param {{ nearby?: object[], hover?: object|null, source?: object|null } | null} state
   */
  setSnapHelperOverlay(state) {
    this._ensureSnapHelperState();
    this.clearSnapHelperOverlays();
    if (!state || !this.editMode) return;
    for (const vert of state.nearby || []) {
      if (!vert?.world) continue;
      this._addSnapDot(vert.world, 0x5ec8ff, 0.035);
    }
    if (state.hover?.world) this._addSnapDot(state.hover.world, 0xf0c040, 0.055);
    if (state.source?.world) this._addSnapDot(state.source.world, 0xff9a3c, 0.07);
  }

  setSnapHelperPivot(worldPoint) {
    this._snapHelperPivot = worldPoint
      ? { x: worldPoint.x, y: worldPoint.y, z: worldPoint.z }
      : null;
    if (!worldPoint) this._snapHelperSource = null;
    this._updateGizmo?.(this.world);
  }

  /** Keep the temporary pivot on the source vertex after undo / live transform. */
  setSnapHelperSource(source) {
    this._snapHelperSource = source?.actorId
      ? {
          actorId: source.actorId,
          local: source.local ? { ...source.local } : null,
          world: source.world ? { ...source.world } : null,
        }
      : null;
    const refreshed = this._snapHelperSource
      ? this.refreshSnapSourceWorld(this._snapHelperSource)
      : null;
    this._snapHelperPivot = refreshed?.world
      ? { x: refreshed.world.x, y: refreshed.world.y, z: refreshed.world.z }
      : null;
    this._updateGizmo?.(this.world);
  }

  refreshSnapSourceWorld(snapSource) {
    if (!snapSource?.actorId) return snapSource;
    const actor = this.world?.getActor?.(snapSource.actorId)
      || this._actorMeshes?.get(snapSource.actorId)?.actor;
    if (actor && snapSource.local) {
      const mat = getContentWorldMatrix(actor, actor.world || this.world);
      return { ...snapSource, world: mat4TransformPoint(mat, snapSource.local) };
    }
    return snapSource;
  }
}
