import { describe, expect, it, vi } from 'vitest';
import { handleViewportKeyDown } from '../editor/viewport/viewportKeyboard.js';
import { handleUvModeKey, uvEditSettings } from '../editor/viewport/viewportUvEdit.js';
import { toolKeepsSurfaceSelection } from '../editor/surfaceSelection.js';
import { KEYBOARD_SHORTCUT_SECTIONS } from '../ui/hoverHelp/keyboardShortcuts.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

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
    setTransformMode: vi.fn(),
    cycleScaleTransform: vi.fn(),
    deselectAllActors: vi.fn(),
    uvEdit: { nudge: vi.fn(), cancelDrag: vi.fn() },
    transformMode: 'move',
    gridSize: 25,
    gridSnap: true,
    editorSettingsRef: { current: { rotationSnapDegrees: 15, scaleSnapIncrement: 0.25 } },
    orbitRef: { current: { enabled: false } },
    ...overrides,
  };
}

const key = (k, extra = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  target: { tagName: 'DIV' },
  preventDefault: vi.fn(),
  ...extra,
});

describe('UV edit mode keys', () => {
  it('U toggles UV mode on and off', () => {
    const ctx = makeCtx();
    handleViewportKeyDown(key('u'), ctx);
    expect(ctx.setTool).toHaveBeenLastCalledWith('uv');
    const on = makeCtx({ tool: 'uv' });
    handleViewportKeyDown(key('U'), on);
    expect(on.setTool).toHaveBeenLastCalledWith('select');
  });

  it('T / E / R set the UV operation and keep the UV tool', () => {
    for (const [k, mode] of [['t', 'move'], ['e', 'rotate'], ['r', 'scale']]) {
      const ctx = makeCtx({ tool: 'uv' });
      handleViewportKeyDown(key(k), ctx);
      expect(ctx.setTransformMode).toHaveBeenLastCalledWith(mode);
      expect(ctx.setTool).not.toHaveBeenCalled();
      expect(ctx.cycleScaleTransform).not.toHaveBeenCalled();
    }
  });

  it('W is not a UV key: it flies the camera, so it neither changes the operation nor leaves UV mode', () => {
    const ctx = makeCtx({ tool: 'uv' });
    const e = key('w');
    handleViewportKeyDown(e, ctx);
    expect(ctx.setTransformMode).not.toHaveBeenCalled();
    expect(ctx.setTool).not.toHaveBeenCalled();
    expect(ctx.uvEdit.nudge).not.toHaveBeenCalled();
    expect(e.preventDefault).not.toHaveBeenCalled();
  });

  it('outside UV mode W still selects the move gizmo', () => {
    const ctx = makeCtx();
    handleViewportKeyDown(key('w'), ctx);
    expect(ctx.setTransformMode).toHaveBeenLastCalledWith('move');
    expect(ctx.setTool).toHaveBeenLastCalledWith('select');
  });

  it('arrow keys nudge with the toolbar snap settings; Shift asks for the fine step', () => {
    const ctx = makeCtx({ tool: 'uv', transformMode: 'rotate' });
    const e = key('ArrowRight', { shiftKey: true });
    handleViewportKeyDown(e, ctx);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(ctx.uvEdit.nudge).toHaveBeenCalledWith({
      key: 'ArrowRight',
      fine: true,
      transformMode: 'rotate',
      settings: {
        gridSize: 25, gridSnap: true, rotationSnapDegrees: 15, scaleSnapIncrement: 0.25,
      },
    });
  });

  it('arrow keys do nothing outside UV mode', () => {
    const ctx = makeCtx();
    handleViewportKeyDown(key('ArrowLeft'), ctx);
    expect(ctx.uvEdit.nudge).not.toHaveBeenCalled();
  });

  it('Ctrl/Alt combinations are not claimed by UV mode', () => {
    const ctx = makeCtx({ tool: 'uv' });
    expect(handleUvModeKey(key('ArrowLeft', { ctrlKey: true }), ctx)).toBe(false);
    expect(handleUvModeKey(key('ArrowLeft', { altKey: true }), ctx)).toBe(false);
  });

  it('Escape cancels an active UV drag first, then leaves UV mode', () => {
    const drag = { type: 'uvEdit' };
    const ctx = makeCtx({ tool: 'uv', dragRef: { current: drag } });
    handleViewportKeyDown(key('Escape'), ctx);
    expect(ctx.uvEdit.cancelDrag).toHaveBeenCalledWith(drag);
    expect(ctx.dragRef.current).toBeNull();
    expect(ctx.orbitRef.current.enabled).toBe(true);
    expect(ctx.setTool).not.toHaveBeenCalled();

    handleViewportKeyDown(key('Escape'), ctx);
    expect(ctx.setTool).toHaveBeenLastCalledWith('select');
  });

  it('typing in a field never triggers UV keys', () => {
    const ctx = makeCtx({ tool: 'uv' });
    handleViewportKeyDown(key('ArrowRight', { target: { tagName: 'INPUT' } }), ctx);
    expect(ctx.uvEdit.nudge).not.toHaveBeenCalled();
  });

  it('snap settings default to the toolbar defaults', () => {
    expect(uvEditSettings({ gridSize: 50, gridSnap: false, editorSettings: null })).toEqual({
      gridSize: 50, gridSnap: false, rotationSnapDegrees: 5, scaleSnapIncrement: 0.1,
    });
  });
});

describe('UV edit mode wiring', () => {
  it('keeps the picked face while the UV tool is active', () => {
    expect(toolKeepsSurfaceSelection('uv')).toBe(true);
    expect(toolKeepsSurfaceSelection('select')).toBe(false);
  });

  it('has help for every UV control and lists the shortcuts', () => {
    for (const id of ['toolbar.uvEdit', 'toolbar.uvFace', 'toolbar.uvObject', 'toolbar.uvScroll', 'toolbar.uvRotate', 'toolbar.uvScale']) {
      expect(getHelpEntry(id)?.title, id).toBeTruthy();
    }
    const section = KEYBOARD_SHORTCUT_SECTIONS.find((s) => s.id === 'uv');
    expect(section?.rows.some((r) => r.keys.includes('U'))).toBe(true);
    expect(section?.rows.some((r) => r.keys.includes('Shift'))).toBe(true);
  });
});
