/**
 * Tab / Shift+Tab: step through the modes of the active tool when it has more than one.
 *
 *   Select (gizmo)   Move → Rotate → Scale
 *   UV edit          Scroll → Rotate → Scale
 *   Geometry         Face → Edge → Vertex
 *
 * Tools with a single mode (Surface, Align) leave Tab alone, so it keeps its normal focus behaviour there.
 * Placement preview keeps its own Tab (cycle target surface); that branch runs first in viewportKeyboard.js.
 */

export const TRANSFORM_MODE_CYCLE = ['move', 'rotate', 'scale'];
export const GEOMETRY_MODE_CYCLE = ['face', 'edge', 'vertex'];

const SELECT_LABELS = { move: 'Move (W)', rotate: 'Rotate (E)', scale: 'Scale (R)' };
const UV_LABELS = { move: 'UV scroll (T)', rotate: 'UV rotate (E)', scale: 'UV scale (R)' };
const GEOMETRY_STATUS = {
  face: 'Face mode — click a ConvexBrush face.',
  edge: 'Edge mode — click near a ConvexBrush edge (Alt = x-ray).',
  vertex: 'Vertex mode — click near a ConvexBrush vertex (Alt = x-ray). Move only.',
};

/** The item after (or before) `current` in `list`, wrapping. An unknown `current` counts as the first item. */
export function stepInCycle(list, current, backwards = false) {
  const at = Math.max(0, list.indexOf(current));
  return list[(at + (backwards ? -1 : 1) + list.length) % list.length];
}

/**
 * Which mode Tab moves to, or null when the active tool has only one.
 * @returns {{ kind: 'transform' | 'geometry', value: string } | null}
 */
export function nextToolMode({ tool, transformMode, geometryMode, backwards = false }) {
  if (tool === 'select' || tool === 'uv') {
    return { kind: 'transform', value: stepInCycle(TRANSFORM_MODE_CYCLE, transformMode, backwards) };
  }
  if (tool === 'geometry') {
    return { kind: 'geometry', value: stepInCycle(GEOMETRY_MODE_CYCLE, geometryMode, backwards) };
  }
  return null;
}

/** Dialogs and menus keep Tab for moving between their own controls. */
function inModalSurface(target) {
  if (target?.isContentEditable) return true;
  return Boolean(target?.closest?.('[role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"]'));
}

/**
 * Handle a Tab key press for the active tool. Returns true when it changed the mode (and so consumed the key).
 * @param {KeyboardEvent} e
 * @param {object} ctx editor state and callbacks from Viewport (see viewportKeyboard.js)
 */
export function handleTabModeCycle(e, ctx) {
  if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return false;
  const {
    tool, transformMode, geometryMode, dragRef, clipSession,
    setTransformMode, cycleScaleTransform, setPivotEditMode, setSelectedSurface,
    setAlignReferenceSurface, setGeometryMode, setTool, setStatus,
  } = ctx;
  // Never switch mode in the middle of a gesture or while a clip plane is being placed.
  if (dragRef?.current || clipSession) return false;
  if (inModalSurface(e.target)) return false;

  const next = nextToolMode({ tool, transformMode, geometryMode, backwards: e.shiftKey });
  if (!next) return false;
  e.preventDefault();

  if (next.kind === 'geometry') {
    setSelectedSurface(null);
    setAlignReferenceSurface(null);
    setGeometryMode(next.value);
    setTool('geometry');
    setStatus(GEOMETRY_STATUS[next.value]);
    return true;
  }

  setPivotEditMode(false);
  if (tool === 'uv') {
    setTransformMode(next.value);
    setStatus(UV_LABELS[next.value]);
    return true;
  }
  // Entering Scale through cycleScaleTransform applies the current scale handle style, like pressing R.
  if (next.value === 'scale') cycleScaleTransform();
  else setTransformMode(next.value);
  setStatus(SELECT_LABELS[next.value]);
  return true;
}
