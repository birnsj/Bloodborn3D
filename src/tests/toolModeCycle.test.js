import { describe, expect, it, vi } from 'vitest';
import { handleViewportKeyDown } from '../editor/viewport/viewportKeyboard.js';
import {
  GEOMETRY_MODE_CYCLE,
  TRANSFORM_MODE_CYCLE,
  handleTabModeCycle,
  nextToolMode,
  stepInCycle,
} from '../editor/viewport/viewportModeCycle.js';
import { KEYBOARD_SHORTCUT_SECTIONS } from '../ui/hoverHelp/keyboardShortcuts.js';

function makeCtx(overrides = {}) {
  return {
    mode: 'edit',
    tool: 'select',
    world: {},
    selectedActorIds: [],
    runtimeRef: { current: null },
    placeSessionRef: { current: null },
    dragRef: { current: null },
    clipSession: null,
    pivotEditMode: false,
    setPivotEditMode: vi.fn(),
    setStatus: vi.fn(),
    setSelectedSurface: vi.fn(),
    setAlignReferenceSurface: vi.fn(),
    setTool: vi.fn(),
    setGeometrySelection: vi.fn(),
    setGeometryMode: vi.fn(),
    setTransformMode: vi.fn(),
    cycleScaleTransform: vi.fn(),
    deselectAllActors: vi.fn(),
    uvEdit: { nudge: vi.fn(), cancelDrag: vi.fn() },
    transformMode: 'move',
    geometryMode: 'face',
    gridSize: 25,
    gridSnap: true,
    editorSettingsRef: { current: {} },
    orbitRef: { current: { enabled: false } },
    ...overrides,
  };
}

const tab = (extra = {}) => ({
  key: 'Tab',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  target: { tagName: 'DIV' },
  preventDefault: vi.fn(),
  ...extra,
});

describe('tool mode cycling (Tab)', () => {
  it('steps through a list and wraps in both directions', () => {
    expect(stepInCycle(TRANSFORM_MODE_CYCLE, 'move')).toBe('rotate');
    expect(stepInCycle(TRANSFORM_MODE_CYCLE, 'scale')).toBe('move');
    expect(stepInCycle(TRANSFORM_MODE_CYCLE, 'move', true)).toBe('scale');
    expect(stepInCycle(GEOMETRY_MODE_CYCLE, 'vertex')).toBe('face');
    expect(stepInCycle(GEOMETRY_MODE_CYCLE, 'face', true)).toBe('vertex');
    // An unknown current value counts as the first item.
    expect(stepInCycle(TRANSFORM_MODE_CYCLE, 'nope')).toBe('rotate');
  });

  it('only tools with more than one mode have a next mode', () => {
    expect(nextToolMode({ tool: 'select', transformMode: 'move' })).toEqual({ kind: 'transform', value: 'rotate' });
    expect(nextToolMode({ tool: 'uv', transformMode: 'rotate' })).toEqual({ kind: 'transform', value: 'scale' });
    expect(nextToolMode({ tool: 'geometry', geometryMode: 'edge' })).toEqual({ kind: 'geometry', value: 'vertex' });
    expect(nextToolMode({ tool: 'surface', transformMode: 'move' })).toBeNull();
    expect(nextToolMode({ tool: 'align', transformMode: 'move' })).toBeNull();
  });

  it('Select tool: Tab goes Move → Rotate → Scale and Shift+Tab goes back', () => {
    const toRotate = makeCtx({ transformMode: 'move' });
    const e = tab();
    handleViewportKeyDown(e, toRotate);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(toRotate.setTransformMode).toHaveBeenCalledWith('rotate');
    expect(toRotate.setPivotEditMode).toHaveBeenCalledWith(false);

    const toMove = makeCtx({ transformMode: 'scale' });
    handleViewportKeyDown(tab(), toMove);
    expect(toMove.setTransformMode).toHaveBeenCalledWith('move');

    const back = makeCtx({ transformMode: 'move' });
    handleViewportKeyDown(tab({ shiftKey: true }), back);
    // Scale goes through cycleScaleTransform so the current scale handle style is applied, as R does.
    expect(back.cycleScaleTransform).toHaveBeenCalledTimes(1);
    expect(back.setTransformMode).not.toHaveBeenCalled();
  });

  it('UV tool: Tab goes Scroll → Rotate → Scale and stays in UV mode', () => {
    const ctx = makeCtx({ tool: 'uv', transformMode: 'move' });
    handleViewportKeyDown(tab(), ctx);
    expect(ctx.setTransformMode).toHaveBeenLastCalledWith('rotate');
    expect(ctx.setStatus).toHaveBeenLastCalledWith('UV rotate (E)');
    expect(ctx.setTool).not.toHaveBeenCalled();
    expect(ctx.cycleScaleTransform).not.toHaveBeenCalled();

    const toScale = makeCtx({ tool: 'uv', transformMode: 'rotate' });
    handleViewportKeyDown(tab(), toScale);
    expect(toScale.setTransformMode).toHaveBeenLastCalledWith('scale');
    expect(toScale.cycleScaleTransform).not.toHaveBeenCalled();

    const wrap = makeCtx({ tool: 'uv', transformMode: 'scale' });
    handleViewportKeyDown(tab(), wrap);
    expect(wrap.setTransformMode).toHaveBeenLastCalledWith('move');
    expect(wrap.setStatus).toHaveBeenLastCalledWith('UV scroll (T)');
  });

  it('Geometry tool: Tab goes Face → Edge → Vertex and stays in Geometry', () => {
    const ctx = makeCtx({ tool: 'geometry', geometryMode: 'face' });
    const e = tab();
    handleViewportKeyDown(e, ctx);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(ctx.setGeometryMode).toHaveBeenLastCalledWith('edge');
    expect(ctx.setTool).toHaveBeenLastCalledWith('geometry');
    expect(ctx.setSelectedSurface).toHaveBeenCalledWith(null);
    expect(ctx.setAlignReferenceSurface).toHaveBeenCalledWith(null);

    const wrap = makeCtx({ tool: 'geometry', geometryMode: 'vertex' });
    handleViewportKeyDown(tab(), wrap);
    expect(wrap.setGeometryMode).toHaveBeenLastCalledWith('face');

    const back = makeCtx({ tool: 'geometry', geometryMode: 'face' });
    handleViewportKeyDown(tab({ shiftKey: true }), back);
    expect(back.setGeometryMode).toHaveBeenLastCalledWith('vertex');
  });

  it('single-mode tools leave Tab alone so focus keeps working', () => {
    for (const tool of ['surface', 'align']) {
      const ctx = makeCtx({ tool });
      const e = tab();
      expect(handleTabModeCycle(e, ctx)).toBe(false);
      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(ctx.setTransformMode).not.toHaveBeenCalled();
      expect(ctx.setGeometryMode).not.toHaveBeenCalled();
    }
  });

  it('does not act on Ctrl/Alt/Meta+Tab, mid-drag, during a clip, in a dialog or a text field', () => {
    const cases = [
      [makeCtx(), tab({ ctrlKey: true })],
      [makeCtx(), tab({ altKey: true })],
      [makeCtx(), tab({ metaKey: true })],
      [makeCtx({ dragRef: { current: { type: 'move' } } }), tab()],
      [makeCtx({ clipSession: { id: 1 } }), tab()],
      [makeCtx(), tab({ target: { tagName: 'BUTTON', closest: () => ({}) } })],
      [makeCtx(), tab({ target: { tagName: 'DIV', isContentEditable: true } })],
      [makeCtx(), tab({ target: { tagName: 'INPUT' } })],
    ];
    for (const [ctx, e] of cases) {
      handleViewportKeyDown(e, ctx);
      expect(ctx.setTransformMode).not.toHaveBeenCalled();
      expect(ctx.cycleScaleTransform).not.toHaveBeenCalled();
      expect(ctx.setGeometryMode).not.toHaveBeenCalled();
    }
  });

  it('does not act outside edit mode', () => {
    const ctx = makeCtx({ mode: 'play' });
    handleViewportKeyDown(tab(), ctx);
    expect(ctx.setTransformMode).not.toHaveBeenCalled();
  });

  it('a placement preview keeps Tab for cycling the target surface', () => {
    const session = { candidateIndex: 0, lastNx: 0.5, lastNy: 0.5, payload: {} };
    const ctx = makeCtx({
      placeSessionRef: { current: session },
      resolveSurfacePose: vi.fn(() => ({ at: 1 })),
      updatePlacementPreview: vi.fn(),
    });
    handleViewportKeyDown(tab(), ctx);
    expect(session.candidateIndex).toBe(1);
    expect(ctx.setTransformMode).not.toHaveBeenCalled();
  });

  it('is listed in the keyboard shortcuts', () => {
    const rows = KEYBOARD_SHORTCUT_SECTIONS.flatMap((s) => s.rows);
    expect(rows.some((r) => r.keys.includes('Tab') && /mode/i.test(r.action))).toBe(true);
    expect(rows.some((r) => r.keys.includes('Tab') && /surface/i.test(r.action))).toBe(true);
  });
});
