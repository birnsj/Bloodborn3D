// Part of EditorProvider, grouped by concern. Called once from EditorContext.jsx.
import { useCallback, useEffect, useRef } from 'react';
import { ConvertBrushToConvexCommand, SetConvexBrushPropertiesCommand } from '../history/commands.js';
import { emptyGeometrySelection, normalizeGeometrySelection, toolKeepsGeometrySelection } from '../geometryEditing/geometrySelection.js';
import { convertBrushToConvexGeometry } from '../../geometry/convert.js';
import { ConvexBrushComponent } from '../../components/ConvexBrushComponent.js';
import { canConvertActorToConvex } from '../../rules/convexBrushRules.js';
import { computeAlignFaceUv } from '../../rules/alignSurfaces.js';
import {
  normalizeSurfacePick,
  nextSurfaceSelection,
  toolKeepsSurfaceSelection,
} from '../surfaceSelection.js';

export function useSurfaceAndGeometryModes({
  alignReferenceSurface,
  autoCapturePrefabOverrides,
  clearGeometrySelectionState,
  clearSelectedSurfaceState,
  executeCommand,
  geometryMode,
  geometrySelection,
  geometrySelectionRef,
  isEditorActorLocked,
  mode,
  notify,
  runtimeRef,
  selectedRef,
  selectedSurfaces,
  setAlignReferenceSurfaceState,
  setGeometryModeState,
  setGeometrySelectionState,
  setSelectedActorIds,
  setSelectedSurfaceState,
  setSelectedSurfacesState,
  setStatus,
  syncGeometrySelectionVisual,
  syncSelectionVisual,
  tool,
  updateSelectedBrush,
  world,
}) {
  const selectedSurfacesRef = useRef(selectedSurfaces || []);

  /**
   * Replace or Shift-toggle a face pick.
   * @param {object|null} next
   * @param {{ additive?: boolean }} [opts]
   */
  const setSelectedSurface = useCallback((next, opts = {}) => {
    const prev = opts.additive ? (selectedSurfacesRef.current || []) : [];
    const resolved = nextSurfaceSelection(prev, next, { additive: Boolean(opts.additive) });
    setSelectedSurfacesState(resolved.surfaces);
    setSelectedSurfaceState(resolved.primary);
    selectedSurfacesRef.current = resolved.surfaces;
    runtimeRef.current?.sceneView?.setSurfaceSelection?.(
      resolved.surfaces.length ? resolved.surfaces : null,
    );
  }, []);

  const setAlignReferenceSurface = useCallback((next) => {
    const normalized = normalizeSurfacePick(next);
    setAlignReferenceSurfaceState(normalized);
    runtimeRef.current?.sceneView?.setAlignReferenceSurface?.(normalized);
  }, []);

  // Keep the viewport tint in step when actor selection drops a face pick without
  // going through setSelectedSurface (see selectActors). Immediate paints from
  // setSelectedSurface still happen above for snappy right-click / Surface picks.
  useEffect(() => {
    selectedSurfacesRef.current = selectedSurfaces || [];
    runtimeRef.current?.sceneView?.setSurfaceSelection?.(
      selectedSurfaces?.length ? selectedSurfaces : null,
    );
  }, [selectedSurfaces]);

  useEffect(() => {
    if (tool !== 'align') {
      setAlignReferenceSurface(null);
    }
  }, [tool, setAlignReferenceSurface]);

  // Only clear when *leaving* Surface / Align / UV. Clearing whenever the tool is
  // Select (the old effect) wiped right-click face picks on the next render —
  // setSelectedSurface painted, then this effect ran and cleared the tint.
  const prevSurfaceToolRef = useRef(tool);
  useEffect(() => {
    const prev = prevSurfaceToolRef.current;
    prevSurfaceToolRef.current = tool;
    if (toolKeepsSurfaceSelection(tool)) return;
    if (!toolKeepsSurfaceSelection(prev)) return;
    clearSelectedSurfaceState();
  }, [tool, clearSelectedSurfaceState]);

  // Keep the viewport overlays in step with React geometry selection. A convert
  // or actor-select in the same click used to paint the face, then a deferred
  // updater cleared the runtime pick while React still held it.
  useEffect(() => {
    geometrySelectionRef.current = geometrySelection;
    syncGeometrySelectionVisual(geometrySelection);
  }, [geometrySelection, geometrySelectionRef, syncGeometrySelectionVisual]);

  // Leaving Geometry tool clears element selection (same transition rule).
  const prevGeometryToolRef = useRef(tool);
  useEffect(() => {
    const prev = prevGeometryToolRef.current;
    prevGeometryToolRef.current = tool;
    if (toolKeepsGeometrySelection(tool)) return;
    if (!toolKeepsGeometrySelection(prev)) return;
    clearGeometrySelectionState();
  }, [tool, clearGeometrySelectionState]);

  const setGeometryMode = useCallback((mode) => {
    const next = mode === 'edge' || mode === 'vertex' ? mode : 'face';
    setGeometryModeState(next);
    // Mode change clears ids (different kind) per transition table.
    const empty = emptyGeometrySelection(next);
    setGeometrySelectionState(empty);
    geometrySelectionRef.current = empty;
    syncGeometrySelectionVisual(empty);
  }, [syncGeometrySelectionVisual]);

  const setGeometrySelection = useCallback((next, opts = {}) => {
    const normalized = normalizeGeometrySelection(
      next,
      geometrySelectionRef.current?.mode || geometryMode,
    );
    setGeometrySelectionState(normalized);
    geometrySelectionRef.current = normalized;
    // Keep actor selection in step with the element pick. Plain click replaces;
    // Shift/Ctrl keeps the previous actor set (same as additive element toggle).
    if (normalized.items.length) {
      const ids = [...new Set(normalized.items.map((it) => it.actorId))];
      if (opts.additive) {
        const set = new Set(selectedRef.current);
        let changed = false;
        for (const id of ids) {
          if (!set.has(id)) {
            set.add(id);
            changed = true;
          }
        }
        if (changed) {
          const nextIds = [...set];
          selectedRef.current = nextIds;
          setSelectedActorIds(nextIds);
          syncSelectionVisual(nextIds);
        }
      } else {
        const prev = selectedRef.current || [];
        const same = prev.length === ids.length && ids.every((id) => prev.includes(id));
        if (!same) {
          selectedRef.current = ids;
          setSelectedActorIds(ids);
          syncSelectionVisual(ids);
        }
      }
    }
    syncGeometrySelectionVisual(normalized);
  }, [geometryMode, syncGeometrySelectionVisual, syncSelectionVisual]);

  /**
   * Align target surface UV to the current Align reference.
   * Only mutates target faceUVs. Returns { ok, reason }.
   */
  const alignSurfaceToReference = useCallback((target) => {
    if (!world || mode === 'play' || !alignReferenceSurface || !target) {
      return { ok: false, reason: 'Select a reference surface first.' };
    }
    const result = computeAlignFaceUv(world, alignReferenceSurface, target);
    if (!result.ok) {
      setStatus(result.reason || 'Align failed.');
      return result;
    }
    const actor = world.getActor(target.actorId);
    const brush = actor?.getComponent('Brush');
    if (!brush) {
      return { ok: false, reason: 'Target is not a Brush surface.' };
    }
    // Select target so updateSelectedBrush addresses the right actor.
    selectedRef.current = [target.actorId];
    setSelectedActorIds([target.actorId]);
    updateSelectedBrush({ faceUVs: result.faceUVs });
    setSelectedSurface({ actorId: target.actorId, surfaceId: target.surfaceId });
    setStatus(`Aligned ${target.surfaceId} to ${alignReferenceSurface.surfaceId}.`);
    return { ok: true };
  }, [
    world,
    mode,
    alignReferenceSurface,
    updateSelectedBrush,
    setSelectedSurface,
  ]);

  const updateSelectedConvexBrush = useCallback((partial) => {
    if (!world || mode === 'play' || selectedRef.current.length === 0) return;
    const actorId = selectedRef.current[selectedRef.current.length - 1];
    const actor = world.getActor(actorId);
    if (isEditorActorLocked(actor)) {
      setStatus('Cannot edit convex brush: actor or authoring layer is locked.');
      return;
    }
    const convex = actor?.getComponent('ConvexBrush');
    if (!convex) return;
    const before = {
      materialId: convex.materialId,
      faceMaterials: convex.faceMaterials ? { ...convex.faceMaterials } : null,
      faceUVs: convex.faceUVs ? structuredClone(convex.faceUVs) : null,
      uv: structuredClone(convex.uv),
      color: convex.color,
      collidable: convex.collidable,
    };
    const after = { ...before, ...partial };
    if (partial.uv) {
      after.uv = {
        scale: { ...before.uv.scale, ...(partial.uv.scale || {}) },
        offset: { ...before.uv.offset, ...(partial.uv.offset || {}) },
        rotation: partial.uv.rotation ?? before.uv.rotation,
      };
    }
    executeCommand(
      new SetConvexBrushPropertiesCommand({
        world,
        actorId,
        before,
        after,
        label: 'Edit ConvexBrush',
      }),
    );
    autoCapturePrefabOverrides([actorId]);
  }, [world, mode, executeCommand, autoCapturePrefabOverrides]);

  /**
   * Convert a specific Brush actor to ConvexBrush (undoable).
   * Used by Details and by Geometry Face/Edge/Vertex auto-convert-on-edit.
   */
  const convertActorToConvexBrush = useCallback((actorId, {
    notifyOnFail = true,
  } = {}) => {
    if (!world || mode === 'play' || !actorId) return { ok: false, code: 'NO_ACTOR' };
    const actor = world.getActor(actorId);
    const eligibility = canConvertActorToConvex(actor, world);
    if (!eligibility.ok) {
      if (notifyOnFail) {
        notify(eligibility.message, { title: 'Convert to Convex Brush' });
      }
      return { ok: false, code: eligibility.code, message: eligibility.message };
    }
    const brush = actor.getComponent('Brush');
    const converted = convertBrushToConvexGeometry(actor, brush, world);
    if (!converted.ok) {
      if (notifyOnFail) {
        notify(converted.message, { title: 'Convert to Convex Brush' });
      }
      return { ok: false, code: converted.code, message: converted.message };
    }
    const convex = new ConvexBrushComponent({
      id: brush.id,
      color: brush.color,
      collidable: brush.collidable !== false,
      materialId: brush.materialId,
      faceMaterials: converted.faceMaterials,
      faceUVs: converted.faceUVs,
      uv: brush.uv,
      geometry: converted.geometry,
      provenance: converted.provenance,
    });
    if (!convex.isValid) {
      const message = convex.geometryError?.message || 'Converted geometry is invalid.';
      if (notifyOnFail) {
        notify(message, { title: 'Convert to Convex Brush' });
      }
      return { ok: false, code: 'INVALID', message };
    }
    executeCommand(
      new ConvertBrushToConvexCommand({
        world,
        actorId,
        brushJson: brush.toJSON(),
        convexJson: convex.toJSON(),
      }),
    );
    autoCapturePrefabOverrides([actorId]);
    return { ok: true, actorId };
  }, [world, mode, executeCommand, notify, autoCapturePrefabOverrides]);

  const convertSelectedToConvexBrush = useCallback(() => {
    if (!world || mode === 'play' || selectedRef.current.length === 0) return false;
    const actorId = selectedRef.current[selectedRef.current.length - 1];
    return Boolean(convertActorToConvexBrush(actorId).ok);
  }, [world, mode, convertActorToConvexBrush]);

  return {
    alignSurfaceToReference,
    convertActorToConvexBrush,
    convertSelectedToConvexBrush,
    setAlignReferenceSurface,
    setGeometryMode,
    setGeometrySelection,
    setSelectedSurface,
    updateSelectedConvexBrush,
  };
}
