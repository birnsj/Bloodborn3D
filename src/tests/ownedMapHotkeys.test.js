// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, useRef } from 'react';
import * as THREE from 'three';
import { createFlyCameraController } from '../editor/viewport/flyCameraController.js';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';

const env = vi.hoisted(() => ({ editor: {} }));
vi.mock('../editor/EditorContext.jsx', () => ({ useEditor: () => env.editor }));

const { useOwnedMapHotkeys } = await import('../editor/ownedMap/useOwnedMapHotkeys.js');
const { registerOwnedMapFocus } = await import('../editor/ownedMap/ownedMapKeyboardScope.js');
const { createOwnedMapSession } = await import('../editor/ownedMap/ownedMapSession.js');
const { handleViewportKeyDown } = await import('../editor/viewport/viewportKeyboard.js');

const LEVEL_ACTIONS = [
  'stop', 'setPivotEditMode', 'setStatus', 'setSelectedSurface', 'setAlignReferenceSurface', 'setTool',
  'setGeometrySelection', 'setGeometryMode', 'setTransformMode', 'cycleScaleTransform', 'cycleGridSize',
  'toggleGridSnap', 'toggleActivePaneGameView', 'focusSelected', 'storeCameraBookmark', 'goToCameraBookmark',
  'deselectAllActors', 'selectAllActors', 'duplicateSelected', 'deleteSelected', 'saveLevel', 'saveAll',
  'undo', 'redo',
];

let level;
let onLevelKey;
let maximize;

beforeEach(() => {
  env.editor = {
    mode: 'edit',
    gridSize: 50,
    transformMode: 'move',
    setStatus: vi.fn(),
    setPivotEditMode: vi.fn(),
    setTransformMode: vi.fn(),
    cycleScaleTransform: vi.fn(() => 'gizmo'),
    cycleGridSize: vi.fn(),
    toggleGridSnap: vi.fn(),
  };
  level = {
    mode: 'edit',
    tool: 'select',
    world: {},
    selectedActorIds: ['level-actor'],
    runtimeRef: { current: null },
    placeSessionRef: { current: null },
    dragRef: { current: null },
    transformMode: 'move',
    ...Object.fromEntries(LEVEL_ACTIONS.map((name) => [name, vi.fn()])),
  };
  onLevelKey = (e) => handleViewportKeyDown(e, level);
  maximize = vi.fn();
  window.addEventListener('keydown', onLevelKey);
  window.addEventListener('bb:toggle-pane-maximize', maximize);
});

afterEach(async () => {
  window.removeEventListener('keydown', onLevelKey);
  window.removeEventListener('bb:toggle-pane-maximize', maximize);
  await cleanupMounted();
});

async function press(el, key = 'Delete', init = {}) {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  await act(async () => { el.dispatchEvent(ev); });
  return ev;
}

function expectLevelUntouched() {
  for (const name of LEVEL_ACTIONS) expect(level[name], name).not.toHaveBeenCalled();
  expect(maximize).not.toHaveBeenCalled();
}

function newSession() {
  const session = createOwnedMapSession();
  session.loadEmpty('map');
  const a = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 0, z: 0 });
  const b = session.placeMeshAsset({ id: 'mesh_b', name: 'Barrel' }, { x: 200, y: 0, z: 0 });
  session.selectActor(a.id);
  return { session, a: session.world.getActor(a.id), b: session.world.getActor(b.id) };
}

describe('owned map hotkeys', () => {
  function Editor({ session, enabled = true }) {
    const rootRef = useRef(null);
    useOwnedMapHotkeys({ rootRef, session, enabled });
    return h('div', { ref: rootRef, className: 'root' },
      h('button', { type: 'button' }, 'Actor'),
      h('input', { type: 'text' }),
      h('select', { name: 'pick' }));
  }

  it('deletes on Delete and Backspace inside the editor and stops the key reaching window', async () => {
    const session = { deleteSelected: vi.fn() };
    const heard = vi.fn();
    window.addEventListener('keydown', heard);
    try {
      const { container } = await mount(h(Editor, { session }));
      const button = container.querySelector('button');
      expect((await press(button)).defaultPrevented).toBe(true);
      await press(button, 'Backspace');
      expect(session.deleteSelected).toHaveBeenCalledTimes(2);
      expect(heard).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', heard);
    }
  });

  it('ignores form fields and leaves keys pressed outside the editor to the Level editor', async () => {
    const session = { deleteSelected: vi.fn() };
    const { container } = await mount(h(Editor, { session }));
    await press(container.querySelector('input'));
    await press(container.querySelector('select'));
    expectLevelUntouched();
    await press(document.body);
    expect(session.deleteSelected).not.toHaveBeenCalled();
    expect(level.deleteSelected).toHaveBeenCalledTimes(1);
  });

  it('duplicates, selects all and focuses inside this editor', async () => {
    const { session, a, b } = newSession();
    const focus = vi.fn();
    const release = registerOwnedMapFocus(session, focus);
    const { container } = await mount(h(Editor, { session }));
    const button = container.querySelector('button');

    await press(button, 'f');
    expect(focus).toHaveBeenCalledTimes(1);

    expect((await press(button, 'd', { ctrlKey: true })).defaultPrevented).toBe(true);
    expect(session.world.actors).toHaveLength(3);
    const copy = session.world.getActor(session.selectedActorIds[0]);
    expect(copy.name).toBe('Crate Copy');
    expect(copy.transform.position.x).toBe(a.transform.position.x + 50);
    session.undo();
    expect(session.world.actors).toHaveLength(2);

    expect((await press(button, 'a', { ctrlKey: true })).defaultPrevented).toBe(true);
    expect(session.selectedActorIds).toEqual([a.id, b.id]);
    release();
    await press(button, 'f');
    expect(focus).toHaveBeenCalledTimes(1);
    expectLevelUntouched();
  });

  it('keeps a copied child with its copied parent', () => {
    const { session, a, b } = newSession();
    session.reparentActorTo(b.id, a.id);
    const childX = session.world.getActor(b.id).transform.position.x;
    session.selectAllActors();
    const [parentCopy, childCopy] = session.duplicateSelected().map((id) => session.world.getActor(id));
    expect(childCopy.parentId).toBe(parentCopy.id);
    expect(childCopy.transform.position.x).toBe(childX);
    expect(parentCopy.transform.position.x).toBe(a.transform.position.x + 25);
    expect(parentCopy.toJSON().components[0].id).not.toBe(a.toJSON().components[0].id);
  });

  it('blocks Level-only shortcuts', async () => {
    const { session } = newSession();
    const { container } = await mount(h(Editor, { session }));
    const button = container.querySelector('button');
    await press(button, 'g');
    await press(button, 'u');
    await press(button, 'p');
    await press(button, 'Escape');
    await press(button, ' ', { code: 'Space' });
    await press(button, '1', { code: 'Digit1' });
    expect((await press(button, '1', { code: 'Digit1', ctrlKey: true })).defaultPrevented).toBe(true);
    expect((await press(button, 's', { ctrlKey: true })).defaultPrevented).toBe(true);
    await press(button, 'z', { ctrlKey: true });
    expectLevelUntouched();
  });

  it('keeps the shared gizmo, grid and Save All shortcuts', async () => {
    const { session } = newSession();
    const { container } = await mount(h(Editor, { session }));
    const button = container.querySelector('button');
    await press(button, 'e');
    expect(env.editor.setTransformMode).toHaveBeenLastCalledWith('rotate');
    await press(button, 'w');
    expect(env.editor.setTransformMode).toHaveBeenLastCalledWith('move');
    await press(button, 'r');
    expect(env.editor.setTransformMode).toHaveBeenLastCalledWith('scale');
    expect(env.editor.cycleScaleTransform).not.toHaveBeenCalled();
    await press(button, 'Tab');
    expect(env.editor.setTransformMode).toHaveBeenLastCalledWith('rotate');
    await press(button, ']');
    expect(env.editor.cycleGridSize).toHaveBeenLastCalledWith(1);
    await press(button, 'G', { shiftKey: true });
    expect(env.editor.toggleGridSnap).toHaveBeenCalledTimes(1);
    expectLevelUntouched();
    await press(button, 'S', { ctrlKey: true, shiftKey: true });
    expect(level.saveAll).toHaveBeenCalledTimes(1);
  });

  it('still shields the Level editor while no map is open', async () => {
    const { session } = newSession();
    const { container } = await mount(h(Editor, { session, enabled: false }));
    const button = container.querySelector('button');
    expect((await press(button)).defaultPrevented).toBe(false);
    await press(button, 'd', { ctrlKey: true });
    expect(session.world.actors).toHaveLength(2);
    expectLevelUntouched();
  });

  it('remembers the editor after focus drops to the page until another place is clicked', async () => {
    const { session } = newSession();
    const { container } = await mount(h(Editor, { session }));
    container.querySelector('button').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await press(document.body, 'd', { ctrlKey: true });
    expect(session.world.actors).toHaveLength(3);
    expectLevelUntouched();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await press(document.body, 'd', { ctrlKey: true });
    expect(level.duplicateSelected).toHaveBeenCalledTimes(1);
  });

  it('keeps the Level fly camera still while flying in this editor', async () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(6, 5, 8);
    const controls = { target: new THREE.Vector3(), enabled: true, mouseButtons: { RIGHT: -1 }, update() {} };
    const flyModeRef = { current: false };
    const ctrlOrbitHeldRef = { current: false };
    const fly = createFlyCameraController({
      runtime: { mode: 'edit', sceneView: { camera } },
      controls,
      canvas: { clientHeight: 400 },
      shell: { clientHeight: 400 },
      flyKeysRef: { current: new Set() },
      flyModeRef,
      lookRef: { current: { yaw: 0, pitch: 0, distance: 6, active: false, pointerId: null } },
      ctrlOrbitHeldRef,
      rmbLookHeldRef: { current: false },
      rmbGestureRef: { current: null },
      dualElevateRef: { current: { active: false } },
      dragRef: { current: null },
      viewportPrefsRef: { current: { activePaneId: 'pane-0', panes: [{ id: 'pane-0', cameraMode: 'perspective' }] } },
      shellSizeRef: { current: { width: 800, height: 400 } },
      editorSettingsRef: { current: { cameraFlySpeed: 450, cameraFlyBoost: 2.75 } },
      setViewportPrefsRef: { current: null },
      openViewportContextMenuRef: { current: null },
      setMarqueeScreen() {},
    });
    const { session } = newSession();
    const { container } = await mount(h(Editor, { session }));
    const heard = vi.fn();
    window.addEventListener('keydown', heard);
    try {
      const button = container.querySelector('button');
      await press(button, 'd', { code: 'KeyD', ctrlKey: true });
      await press(button, 'a', { code: 'KeyA', ctrlKey: true });
      expect(heard).not.toHaveBeenCalled();
      fly.onFlyKeyDown(await press(button, 'Control', { code: 'ControlLeft' }));
      expect(ctrlOrbitHeldRef.current).toBe(false);
      fly.onFlyKeyDown(await press(button, 'd', { code: 'KeyD' }));
      expect(heard).toHaveBeenCalled();
      expect(flyModeRef.current).toBe(false);
      fly.onFlyKeyDown(await press(document.body, 'd', { code: 'KeyD' }));
      expect(flyModeRef.current).toBe(true);
    } finally {
      window.removeEventListener('keydown', heard);
    }
  });

  it('leaves Play mode Escape to the Level editor', async () => {
    env.editor.mode = 'play';
    level.mode = 'play';
    const { session } = newSession();
    const { container } = await mount(h(Editor, { session }));
    const button = container.querySelector('button');
    await press(button, 'Delete');
    expect(session.world.actors).toHaveLength(2);
    await press(button, 'Escape');
    expect(level.stop).toHaveBeenCalledTimes(1);
  });
});
