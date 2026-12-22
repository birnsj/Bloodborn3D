import { isAdditiveSelectEvent } from './selectionModifiers.js';
import { lockedAxisForView, refreshSnapSourceFromActor, snapStatusPrompt } from '../snappingHelper/vertexSnap.js';
import { commitDuplicateAndSnap, commitVertexSnap } from '../snappingHelper/commitSnap.js';

/**
 * Left-button press in Snap mode: gizmo is handled before this. Click a vertex
 * on the selection to set a temporary pivot, then click a target vertex to snap.
 *
 * @returns {boolean} true when the press was consumed
 */
export function handleSnapPointerDown(e, ctx, pick) {
  const {
    tool,
    world,
    selectedActorIds,
    snapSource,
    setSnapSource,
    snapTwoD,
    isEditorActorLocked,
    commitTransforms,
    duplicateSelected,
    executeCommand,
    selectActor,
    setStatus,
    activePaneCameraMode,
  } = ctx;
  if (tool !== 'snap') return false;

  const { nx, ny, cam, sceneView } = pick;
  const hit = sceneView.pickSnapVertex?.(nx, ny, cam) || null;

  if (!hit) {
    const actorId = sceneView.pickActorId?.(nx, ny, cam, { preferWorldSolid: e.altKey });
    if (actorId) {
      selectActor?.(actorId, { additive: isAdditiveSelectEvent(e) });
      return true;
    }
    return false;
  }

  const actor = world.getActor(hit.actorId);
  if (!snapSource) {
    if (!selectedActorIds.includes(hit.actorId)) {
      setStatus?.('Snap: source vertex must be on a selected actor');
      return true;
    }
    if (actor && isEditorActorLocked?.(actor)) {
      setStatus?.('Cannot snap: source actor is locked');
      return true;
    }
    const nextSource = {
      actorId: hit.actorId,
      world: { ...hit.world },
      local: hit.local ? { ...hit.local } : { ...hit.world },
    };
    setSnapSource?.(nextSource);
    if (sceneView.setSnapHelperSource) sceneView.setSnapHelperSource(nextSource);
    else sceneView.setSnapHelperPivot?.(hit.world);
    setStatus?.(snapStatusPrompt({ actorId: hit.actorId }));
    return true;
  }

  const liveSource = refreshSnapSourceFromActor(world, snapSource);
  const lockedAxis = lockedAxisForView(activePaneCameraMode?.() || 'perspective');
  if (e.shiftKey) {
    commitDuplicateAndSnap({
      world,
      selectedIds: selectedActorIds,
      source: liveSource,
      target: hit,
      twoD: Boolean(snapTwoD),
      lockedAxis,
      isLocked: (a) => Boolean(isEditorActorLocked?.(a)),
      duplicateSelected,
      executeCommand,
      setStatus,
    });
    return true;
  }

  const result = commitVertexSnap({
    world,
    selectedIds: selectedActorIds,
    source: liveSource,
    target: hit,
    twoD: Boolean(snapTwoD),
    lockedAxis,
    isLocked: (a) => Boolean(isEditorActorLocked?.(a)),
    commitTransforms,
    setStatus,
  });
  if (result?.ok) {
    const refreshed = sceneView.refreshSnapSourceWorld?.(liveSource) || {
      ...liveSource,
      world: result.nextSourceWorld,
    };
    setSnapSource?.(refreshed);
    if (sceneView.setSnapHelperSource) sceneView.setSnapHelperSource(refreshed);
    else sceneView.setSnapHelperPivot?.(refreshed.world);
  }
  return true;
}

export function updateSnapHover(ctx, pick) {
  const { tool, runtimeRef, snapSource } = ctx;
  const sceneView = runtimeRef?.current?.sceneView || pick?.sceneView;
  if (!sceneView) return;
  if (tool !== 'snap') {
    sceneView.setSnapHelperOverlay?.(null);
    sceneView.setSnapHelperSource?.(null);
    sceneView.setSnapHelperPivot?.(null);
    return;
  }
  const { nx, ny, cam } = pick;
  const nearby = sceneView.listNearbySnapVertices?.(nx, ny, cam) || [];
  const hover = sceneView.pickSnapVertex?.(nx, ny, cam) || null;
  const source = snapSource
    ? (sceneView.refreshSnapSourceWorld?.(snapSource) || snapSource)
    : null;
  sceneView.setSnapHelperOverlay?.({ nearby, hover, source });
  if (source?.world) {
    if (sceneView.setSnapHelperSource) sceneView.setSnapHelperSource(source);
    else sceneView.setSnapHelperPivot?.(source.world);
  }
}
