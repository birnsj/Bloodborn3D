import { useCallback, useState } from 'react';

// Gizmo mode, pivot edit, gizmo space and scale-handle style, pushed into the scene view. Moved verbatim
// out of EditorContext.jsx.
export function useGizmoOptions({
  runtimeRef,
}) {
  /** Gizmo mode: move (W) | rotate (E) | scale (R). */
  const [transformMode, setTransformModeState] = useState('move');
  /** Batch 7.1 — pivot edit mode (uses translation gizmo on the actor origin). */
  const [pivotEditMode, setPivotEditModeState] = useState(false);
  /** Gizmo axis space: world (default) | local. */
  const [gizmoSpace, setGizmoSpaceState] = useState('world');
  /**
   * Scale sub-mode (R toggles while already in scale):
   * face = brush face resize · gizmo = Unreal-style axis scale.
   */
  const [scaleHandleStyle, setScaleHandleStyleState] = useState('face');
  const setTransformMode = useCallback((mode) => {
    const next = mode === 'rotate' || mode === 'scale' ? mode : 'move';
    setTransformModeState(next);
    if (next !== 'move') setPivotEditModeState(false);
    runtimeRef.current?.sceneView?.setTransformMode?.(next);
  }, []);
  const setPivotEditMode = useCallback((enabled) => {
    const on = Boolean(enabled);
    setPivotEditModeState(on);
    if (on) {
      setTransformModeState('move');
      runtimeRef.current?.sceneView?.setTransformMode?.('move');
    }
    runtimeRef.current?.sceneView?.setPivotEditMode?.(on);
  }, []);
  const setGizmoSpace = useCallback((space) => {
    const next = space === 'local' ? 'local' : 'world';
    setGizmoSpaceState(next);
    runtimeRef.current?.sceneView?.setGizmoSpace?.(next);
  }, []);
  const setScaleHandleStyle = useCallback((style) => {
    const next = style === 'gizmo' ? 'gizmo' : 'face';
    setScaleHandleStyleState(next);
    runtimeRef.current?.sceneView?.setScaleHandleStyle?.(next);
  }, []);
  /** Enter scale, or if already scaling toggle face ↔ Unreal gizmo. */
  const cycleScaleTransform = useCallback(() => {
    if (transformMode !== 'scale') {
      setTransformMode('scale');
      runtimeRef.current?.sceneView?.setScaleHandleStyle?.(scaleHandleStyle);
      return scaleHandleStyle;
    }
    const next = scaleHandleStyle === 'face' ? 'gizmo' : 'face';
    setScaleHandleStyle(next);
    return next;
  }, [transformMode, scaleHandleStyle, setTransformMode, setScaleHandleStyle]);

  return { transformMode, pivotEditMode, gizmoSpace, scaleHandleStyle, setTransformMode, setPivotEditMode, setGizmoSpace, setScaleHandleStyle, cycleScaleTransform };
}
