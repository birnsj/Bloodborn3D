import { restorePivotState } from '../../core/contentOffset.js';
import { cameraBookmarkSlotFromEvent } from './cameraBookmarks.js';
import { handleUvModeKey } from './viewportUvEdit.js';
import { handleTabModeCycle } from './viewportModeCycle.js';
import {
  editorWindowHoldsKeys,
  isOwnedMapKeyEvent,
  ownedMapKeyScopeFor,
} from '../ownedMap/ownedMapKeyboardScope.js';

/**
 * Level Editor viewport keyboard shortcuts (Escape, Enter, Tab, W/E/P/R/F/G, [ ], Space, Ctrl+S/Z/Y/D/A,
 * Delete, camera bookmarks).
 *
 * Moved out of Viewport.jsx unchanged. Viewport keeps the `keydown` listener and its dependency list
 * and passes the live values in `ctx`, so the handler sees the same state it saw as a closure.
 *
 * @param {KeyboardEvent} e
 * @param {object} ctx editor state, refs and callbacks from Viewport (see destructuring below)
 */
export function handleViewportKeyDown(e, ctx) {
  const {
    mode,
    tool,
    world,
    selectedActorIds,
    runtimeRef,
    placeSessionRef,
    dragRef,
    clipSession,
    pivotEditMode,
    stop,
    cancelClipSession,
    commitClipSession,
    cancelFaceMove,
    clearPlacementSession,
    resolveSurfacePose,
    updatePlacementPreview,
    setPivotEditMode,
    setStatus,
    setAlignReferenceSurface,
    setSelectedSurface,
    setTool,
    setGeometrySelection,
    setSnapSource,
    setTransformMode,
    cycleScaleTransform,
    cycleGridSize,
    toggleGridSnap,
    toggleActivePaneGameView,
    focusSelected,
    storeCameraBookmark,
    goToCameraBookmark,
    deselectAllActors,
    selectAllActors,
    duplicateSelected,
    deleteSelected,
    saveLevel,
    saveAll,
    undo,
    redo,
    uvEdit,
    orbitRef,
  } = ctx;

  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'Escape' && mode === 'play') {
    // Play console (~) owns Esc while open; its input already stops propagation.
    if (runtimeRef?.current?.isPlayConsoleOpen?.()) return;
    e.preventDefault();
    stop();
    return;
  }

  if (mode !== 'edit') return;

  // Editor windows run their own shortcuts; only saving is shared.
  const editorScope = isOwnedMapKeyEvent(e) ? ownedMapKeyScopeFor(e.target) : null;
  if (editorScope || editorWindowHoldsKeys()) {
    const ctrl = e.ctrlKey || e.metaKey;
    // Left alone, the browser would offer to bookmark the page.
    if (ctrl && e.key.toLowerCase() === 'd') e.preventDefault();
    const saveKey = ctrl && e.key.toLowerCase() === 's';
    if (saveKey && e.shiftKey) {
      e.preventDefault();
      saveAll();
      return;
    }
    // Some editors have always let plain Ctrl+S through to the Level.
    if (!saveKey || editorScope?.savers > 0) return;
  }

  // Ctrl+1–9 store / 1–9 recall (level-persisted). Blocks browser tab switches.
  const bookmarkSlot = cameraBookmarkSlotFromEvent(e);
  if (bookmarkSlot && !e.altKey && !e.shiftKey && !e.target?.isContentEditable) {
    e.preventDefault();
    if (!e.repeat) (e.ctrlKey || e.metaKey ? storeCameraBookmark : goToCameraBookmark)(bookmarkSlot);
    return;
  }

  if (e.key === 'Escape') {
    e.preventDefault();
    if (clipSession) {
      cancelClipSession?.();
    } else if (placeSessionRef.current) {
      clearPlacementSession();
    } else if (dragRef.current?.type === 'pivot') {
      runtimeRef.current?.sceneView?.gizmo?.endDrag?.();
      for (const s of dragRef.current.beforeStates || []) {
        restorePivotState(world, s.before);
        const actor = world.getActor(s.actorId);
        if (actor) runtimeRef.current?.sceneView?.updateActorTransform?.(actor);
        for (const row of s.before.children || []) {
          const child = world.getActor(row.actorId);
          if (child) runtimeRef.current?.sceneView?.updateActorTransform?.(child);
        }
      }
      dragRef.current = null;
      runtimeRef.current?.sceneView?.setSelection?.(selectedActorIds, world);
      setStatus('Pivot edit cancelled');
    } else if (dragRef.current?.type === 'faceMove') {
      runtimeRef.current?.sceneView?.gizmo?.endDrag?.();
      cancelFaceMove?.();
      dragRef.current = null;
    } else if (dragRef.current?.type === 'uvEdit') {
      uvEdit.cancelDrag(dragRef.current);
      dragRef.current = null;
      if (orbitRef?.current) orbitRef.current.enabled = true;
    } else if (pivotEditMode) {
      setPivotEditMode(false);
      setStatus('Pivot edit off');
    } else if (tool === 'uv') {
      setSelectedSurface(null);
      setTool('select');
      setStatus('UV edit off');
    } else if (tool === 'align') {
      setAlignReferenceSurface(null);
      setSelectedSurface(null);
      setTool('select');
    } else if (tool === 'surface') {
      setSelectedSurface(null);
      setTool('select');
    } else if (tool === 'geometry') {
      setGeometrySelection(null);
      setTool('select');
    } else if (tool === 'snap') {
      setSnapSource?.(null);
      setTool('select');
      setStatus('Snap off');
    } else {
      setSelectedSurface(null);
      deselectAllActors();
    }
    return;
  }
  if (e.key === 'Enter' && clipSession) {
    e.preventDefault();
    commitClipSession?.();
    return;
  }
  if (e.key === 'Tab' && placeSessionRef.current) {
    e.preventDefault();
    const session = placeSessionRef.current;
    session.candidateIndex = (session.candidateIndex || 0) + 1;
    if (session.lastNx != null) {
      const pose = resolveSurfacePose(
        session.lastNx,
        session.lastNy,
        session.payload,
        session.candidateIndex,
      );
      session.pose = pose;
      updatePlacementPreview(pose, session.payload);
    }
    return;
  }

  // Tab / Shift+Tab step through the active tool's modes (Select, UV and Geometry have several).
  if (handleTabModeCycle(e, ctx)) return;

  // UV edit mode owns T/E/R (scroll / rotate / scale) and the arrow keys. W stays free-fly.
  if (tool === 'uv' && handleUvModeKey(e, ctx)) return;

  // Geometry Face/Edge/Vertex is Move-only. Do not let W/E/R kick back to Select
  // (that made Face mode feel broken: enter Face, tap W for Move, tool exits).
  // Snap keeps W/E/R as Move / Rotate / Scale around the temporary pivot.
  if (tool === 'snap' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const sk = e.key.toLowerCase();
    if (sk === 'w') {
      setPivotEditMode(false);
      setTransformMode('move');
      return;
    }
    if (sk === 'e') {
      setPivotEditMode(false);
      setTransformMode('rotate');
      return;
    }
    if (sk === 'r') {
      e.preventDefault();
      setPivotEditMode(false);
      if (ctx.transformMode === 'scale') cycleScaleTransform?.();
      else setTransformMode('scale');
      return;
    }
  }

  if (tool === 'geometry' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const gk = e.key.toLowerCase();
    if (gk === 'w') {
      setPivotEditMode(false);
      setTransformMode('move');
      return;
    }
    if (gk === 'e' || gk === 'r') {
      e.preventDefault();
      setStatus('Geometry Face/Edge/Vertex is Move only — Tab changes Face / Edge / Vertex');
      return;
    }
  }

  // W/E/R — transform · P — pivot · F — focus · G — game view · [ ] — grid · Shift+G — snap
  // R enters scale; pressing R again toggles face-resize ↔ Unreal axis gizmo.
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'w') {
      setPivotEditMode(false);
      setTransformMode('move');
      setTool('select');
    } else if (k === 'e') {
      setPivotEditMode(false);
      setTransformMode('rotate');
      setTool('select');
    } else if (k === 'u') {
      // U — UV edit mode on / off. T/E/R then scroll / rotate / scale the texture instead of the object.
      e.preventDefault();
      setPivotEditMode(false);
      setSelectedSurface(null);
      setTool(tool === 'uv' ? 'select' : 'uv');
      setStatus(tool === 'uv' ? 'UV edit off' : 'UV edit on — click a face for the widget, drag the face, or use the arrow keys');
    } else if (k === 'p') {
      e.preventDefault();
      setTool('select');
      const next = !pivotEditMode;
      setPivotEditMode(next);
      setStatus(next ? 'Pivot edit on — drag the gizmo. Changes only the selected actors in this level.' : 'Pivot edit off');
    } else if (k === 'r') {
      e.preventDefault();
      setPivotEditMode(false);
      setTool('select');
      const style = cycleScaleTransform();
      setStatus(
        style === 'gizmo'
          ? 'Scale: Unreal gizmo (R)'
          : 'Scale: face resize (R)',
      );
    } else if (k === 'f') {
      e.preventDefault();
      focusSelected();
    } else if (k === 'g' && e.shiftKey) {
      e.preventDefault();
      toggleGridSnap();
    } else if (k === 'g') {
      // Unreal-style Game View on the active pane (chip + G); keep selection chrome.
      e.preventDefault();
      if (mode === 'edit') {
        const on = typeof toggleActivePaneGameView === 'function'
          ? toggleActivePaneGameView()
          : runtimeRef.current?.sceneView?.toggleGameView?.();
        setStatus(on ? 'Game View on (G)' : 'Game View off (G)');
      }
    } else if (e.key === '[') {
      e.preventDefault();
      cycleGridSize(-1);
    } else if (e.key === ']') {
      e.preventDefault();
      cycleGridSize(1);
    } else if (e.code === 'Space' && !e.repeat) {
      // Toggle maximize active viewport pane (multi-view). Space = jump in Play.
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('bb:toggle-pane-maximize'));
    }
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (e.shiftKey) saveAll();
    else saveLevel();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (
    (e.ctrlKey || e.metaKey) &&
    (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
  ) {
    e.preventDefault();
    redo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    duplicateSelected();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    selectAllActors();
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    deleteSelected();
  }
}
