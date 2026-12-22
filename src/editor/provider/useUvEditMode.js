// Part of EditorProvider, grouped by concern. Called once from EditorContext.jsx.
// UV edit mode: drag a face's texture with the mouse, or nudge it with the arrow keys.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SetStructuralUvCommand } from '../history/uvEditCommands.js';
import {
  collectUvEntries,
  dragUvSession,
  nudgeUvSession,
  prepareUvEdit,
  restoreUvSession,
  uvEditLabel,
} from '../uvEdit/uvEditSession.js';

/** Plain [x, y, z] from a Three.js-like vector. */
const vec = (v) => (v ? [v.x, v.y, v.z] : null);

export function useUvEditMode({
  world,
  mode,
  tool,
  runtimeRef,
  selectedRef,
  selectedSurface,
  recordCommand,
  autoCapturePrefabOverrides,
  selectActor,
  setSelectedSurface,
  setStatus,
}) {
  /** Which layer a gesture edits: the clicked face, or the whole object (all selected). */
  const [target, setTargetState] = useState('face');
  const targetRef = useRef(target);
  const surfaceRef = useRef(selectedSurface);
  const worldRef = useRef(world);
  // Handlers read these between renders; mirror the latest props after each commit, not during render.
  useEffect(() => {
    targetRef.current = target;
    surfaceRef.current = selectedSurface;
    worldRef.current = world;
  }, [target, selectedSurface, world]);
  /** Last face the mouse picked in UV mode: where arrow keys pivot in Object target. */
  const lastPickRef = useRef(null);

  // UV mode swaps the transform gizmo for texture dragging.
  useEffect(() => {
    const sceneView = runtimeRef.current?.sceneView;
    sceneView?.setUvEditMode?.(tool === 'uv' && mode === 'edit');
    return () => sceneView?.setUvEditMode?.(false);
  }, [tool, mode, world, runtimeRef]);

  const setTarget = useCallback((next) => {
    const value = next === 'object' ? 'object' : 'face';
    setTargetState(value);
    targetRef.current = value;
    // Face needs a picked face; Object edits whole actors, so the face tint goes away.
    if (value === 'object') setSelectedSurface(null);
    runtimeRef.current?.sceneView?.refreshUvFaceWidget?.();
  }, [setSelectedSurface, runtimeRef]);

  const commit = useCallback((session, editMode) => {
    const w = worldRef.current;
    const entries = collectUvEntries(session, w);
    if (!entries.length) return false;
    const label = uvEditLabel(session.target, editMode);
    recordCommand(new SetStructuralUvCommand({ world: w, entries, label }), { resync: false });
    autoCapturePrefabOverrides?.(entries.map((e) => e.actorId));
    setStatus(label);
    return true;
  }, [recordCommand, autoCapturePrefabOverrides, setStatus]);

  /**
   * Mouse pressed on a face in UV mode. Selects what was clicked and starts a live drag.
   * @param {{ hit: { actorId: string, surfaceId: string, point?: object }, camera: object,
   *           transformMode: string, additive?: boolean }} args
   * @returns {object|null} drag record for the viewport's dragRef, or null when nothing can be edited
   */
  const beginDrag = useCallback(({ hit, camera, transformMode, additive = false, widgetHandle = null }) => {
    const w = worldRef.current;
    const sceneView = runtimeRef.current?.sceneView;
    if (!w || mode !== 'edit' || !sceneView || !hit) return null;
    sceneView.setUvEditMode?.(true);
    const point = vec(hit.point);
    lastPickRef.current = { actorId: hit.actorId, surfaceId: hit.surfaceId };
    sceneView.setUvWidgetSurface?.({
      actorId: hit.actorId,
      surfaceId: hit.surfaceId,
      meshUuid: hit.meshUuid || null,
      faceIndex: hit.faceIndex,
    });
    const axis = widgetHandle === 'e1' || widgetHandle === 'e2' ? widgetHandle : null;
    const editMode = widgetHandle === 'rotate' || widgetHandle === 'scale'
      ? widgetHandle
      : (axis ? 'move' : transformMode);

    let actorIds;
    if (targetRef.current === 'face') {
      setSelectedSurface({
        actorId: hit.actorId,
        surfaceId: hit.surfaceId,
        meshUuid: hit.meshUuid || null,
        faceIndex: hit.faceIndex,
      });
      selectActor(hit.actorId, { additive: false });
      actorIds = [hit.actorId];
    } else {
      const current = selectedRef.current || [];
      if (current.includes(hit.actorId)) {
        actorIds = current;
      } else {
        selectActor(hit.actorId, { additive });
        actorIds = additive ? [...current, hit.actorId] : [hit.actorId];
      }
    }

    const prepared = prepareUvEdit({
      world: w,
      sceneView,
      target: targetRef.current,
      actorIds,
      primaryId: hit.actorId,
      surfaceId: hit.surfaceId,
      nearPoint: point,
      camera,
    });
    if (!prepared.ok) {
      setStatus(prepared.reason);
      return null;
    }
    return {
      type: 'uvEdit', mode: editMode, axis, session: prepared.session, camera, changed: false,
    };
  }, [mode, runtimeRef, selectedRef, selectActor, setSelectedSurface, setStatus]);

  /** Pointer moved during a UV drag. `ray` is `{ origin, dir }` in world metres. */
  const updateDrag = useCallback((drag, { ray, settings, free }) => {
    const w = worldRef.current;
    const sceneView = runtimeRef.current?.sceneView;
    if (!w || !sceneView) return;
    if (dragUvSession(drag.session, w, sceneView, {
      ray, mode: drag.mode, settings, free, axis: drag.axis || null,
    })) {
      drag.changed = true;
    }
  }, [runtimeRef]);

  /** Pointer released: one undo step for the whole drag. */
  const endDrag = useCallback((drag) => {
    if (!drag?.changed) return false;
    return commit(drag.session, drag.mode);
  }, [commit]);

  /** Escape during a drag: put the texture back. */
  const cancelDrag = useCallback((drag) => {
    const w = worldRef.current;
    if (!w || !drag?.session) return;
    restoreUvSession(drag.session, w, runtimeRef.current?.sceneView);
    setStatus('UV edit cancelled');
  }, [runtimeRef, setStatus]);

  /**
   * Arrow key in UV mode. Returns true when the press was handled (so the viewport swallows it).
   * @param {{ key: string, fine: boolean, transformMode: string, settings: object }} args
   */
  const nudge = useCallback(({ key, fine, transformMode, settings }) => {
    const w = worldRef.current;
    const sceneView = runtimeRef.current?.sceneView;
    if (!w || mode !== 'edit' || !sceneView) return false;
    sceneView.setUvEditMode?.(true);

    const pickedSurface = surfaceRef.current;
    const last = lastPickRef.current;
    let actorIds;
    let primaryId;
    let surfaceId = null;
    if (targetRef.current === 'face') {
      if (!pickedSurface) {
        setStatus('UV Face: click a face first.');
        return true;
      }
      actorIds = [pickedSurface.actorId];
      primaryId = pickedSurface.actorId;
      surfaceId = pickedSurface.surfaceId;
    } else {
      actorIds = selectedRef.current || [];
      const lastIsSelected = last && actorIds.includes(last.actorId);
      primaryId = lastIsSelected ? last.actorId : actorIds[actorIds.length - 1];
      surfaceId = lastIsSelected ? last.surfaceId : null;
      if (!actorIds.length) {
        setStatus('UV Object: select an object first.');
        return true;
      }
    }

    const prepared = prepareUvEdit({
      world: w,
      sceneView,
      target: targetRef.current,
      actorIds,
      primaryId,
      surfaceId,
      camera: sceneView.camera,
    });
    if (!prepared.ok) {
      setStatus(prepared.reason);
      return true;
    }
    nudgeUvSession(prepared.session, w, sceneView, { key, mode: transformMode, settings, fine });
    commit(prepared.session, transformMode);
    return true;
  }, [mode, runtimeRef, selectedRef, commit, setStatus]);

  return useMemo(() => ({
    target,
    setTarget,
    beginDrag,
    updateDrag,
    endDrag,
    cancelDrag,
    nudge,
  }), [target, setTarget, beginDrag, updateDrag, endDrag, cancelDrag, nudge]);
}
