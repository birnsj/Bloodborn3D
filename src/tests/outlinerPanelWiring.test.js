// @vitest-environment jsdom
/**
 * The real Scene Outliner inside the real editor state: it lists the level's actors, selection /
 * search / collapse / eye / lock work, and the right-click menu actions reach the editor (with Undo).
 * Complements outlinerLayout / outlinerFolderSelection (pure logic) and outlinerVisibilityEye
 * (source text). jsdom has no layout or real drag, so drag-and-drop reordering is NOT covered here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { buttonByText, cleanupMounted, click, mount, setValue } from './helpers/reactTestUtils.js';

const io = vi.hoisted(() => ({ levels: {} }));

vi.mock('../io/levelFileApi.js', () => ({
  loadLevelFile: vi.fn(async (name) => {
    if (!(name in io.levels)) throw new Error(`Level not found: ${name}`);
    return structuredClone(io.levels[name]);
  }),
  saveLevelFile: vi.fn(async () => ({ ok: true })),
  listLevels: vi.fn(async () => Object.keys(io.levels)),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    registry: { schemaVersion: 1, assets: [] },
    selectedAsset: null,
    selectedAssetIds: [],
    selectAsset: () => {},
    getMaterialDefinition: async () => null,
    saveMaterialDefinition: async () => null,
    savePrefabDefinition: async () => null,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  }),
}));

vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  class FakeSceneView {
    constructor() {
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
      this.selectedActorIds = [];
      this.gizmo = { setVisible() {} };
    }
    syncFromWorld() {}
    syncIncremental() {}
    setEditMode() {}
    setSelection() {}
    setGridSize() {}
    setAssetResolver() {}
    setSize() {}
    setTransformMode() {}
    setPivotEditMode() {}
    setSurfaceSelection() {}
    setGeometrySelection() {}
    applyWorldScene() {}
    applyPostProcessing() {}
    getStaticMeshSlots() { return []; }
    render() {}
    dispose() {}
  }
  return { SceneView: FakeSceneView };
});

vi.mock('../runtime/PlayerController.js', async () => {
  const THREE = await import('three');
  class FakePlayerController {
    constructor() { this.camera = new THREE.PerspectiveCamera(); }
    start() {}
    stop() {}
    update() {}
    syncCamera() {}
    setLookOptions() {}
  }
  return { PlayerController: FakePlayerController };
});

const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');
const { SceneOutliner } = await import('../editor/layout/SceneOutliner.jsx');
const { Actor } = await import('../core/Actor.js');
const { Transform } = await import('../core/Transform.js');
const { World } = await import('../core/World.js');
const { BrushComponent } = await import('../components/BrushComponent.js');
const { CellComponent } = await import('../components/CellComponent.js');
const { serializeLevel } = await import('../serialization/LevelSerializer.js');

function makeActor(id, name, components, extra = {}) {
  return new Actor({ id, name, transform: new Transform({}), components, ...extra });
}

function makeLevel() {
  const world = new World({ name: 'Outliner Level', schemaVersion: 2 });
  world.addActor(makeActor('floor', 'Main Floor', [new BrushComponent({ size: { x: 400, y: 20, z: 400 } })]));
  world.addActor(makeActor('wall', 'North Wall', [new BrushComponent({ size: { x: 400, y: 300, z: 20 } })]));
  world.addActor(makeActor('hole', 'Door Cutter', [new BrushComponent({ size: { x: 100, y: 200, z: 40 }, operation: 'subtract' })]));
  world.addActor(makeActor('folder', 'Props Folder', [new CellComponent({})]));
  world.addActor(makeActor('crate', 'Wooden Crate', [new BrushComponent({ size: { x: 50, y: 50, z: 50 } })], { parentId: 'folder' }));
  world.addActor(makeActor('hall', 'Hall', [new CellComponent({})]));
  return serializeLevel(world);
}

const latest = { editor: null };
function Probe({ capture }) {
  capture(useEditor());
  return null;
}
const capture = (value) => { latest.editor = value; };
const editor = () => latest.editor;
const actor = (id) => editor().world.getActor(id);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  io.levels = { 'test-room.json': makeLevel() };
});

afterEach(async () => {
  await cleanupMounted();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function mountOutliner() {
  const view = await mount(
    h(EditorDialogProvider, null,
      h(EditorContextMenuProvider, null,
        h(EditorProvider, null, h(Probe, { capture }), h(SceneOutliner)))),
  );
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  return view;
}

const rowNames = (container) => [...container.querySelectorAll('.bb-outliner-item__name')].map((n) => n.textContent);
const rowFor = (container, name) => [...container.querySelectorAll('.bb-outliner-row')]
  .find((r) => r.querySelector('.bb-outliner-item__name')?.textContent === name) || null;
const itemFor = (container, name) => rowFor(container, name)?.querySelector('.bb-outliner-item');
const selectedNames = (container) => [...container.querySelectorAll('.bb-outliner-row.is-selected .bb-outliner-item__name')].map((n) => n.textContent);

async function rightClick(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
  });
}
const menuItem = (label) => [...document.querySelectorAll('.bb-ctx-menu [role="menuitem"]')]
  .find((i) => i.textContent.trim().startsWith(label)) || null;

describe('Scene Outliner inside the editor', () => {
  it('lists the level name, root actors and each actor type', async () => {
    const { container } = await mountOutliner();
    expect(container.querySelector('.bb-outliner__root').textContent).toBe('Outliner Level');
    expect(rowNames(container)).toEqual(expect.arrayContaining(['Main Floor', 'North Wall', 'Door Cutter', 'Props Folder', 'Hall']));
    const typeOf = (name) => rowFor(container, name).querySelector('.bb-outliner-item__type').textContent;
    expect(typeOf('Main Floor')).toBe('Brush');
    expect(typeOf('Door Cutter')).toBe('Subtract');
    expect(typeOf('Props Folder')).toBe('Folder');
  });

  it('nests a child under its folder and the twist collapses and reopens it', async () => {
    const { container } = await mountOutliner();
    expect(rowNames(container)).toContain('Wooden Crate');
    const twist = rowFor(container, 'Props Folder').querySelector('.bb-outliner-twist');
    expect(twist.disabled).toBe(false);
    await click(twist);
    expect(rowNames(container)).not.toContain('Wooden Crate');
    await click(rowFor(container, 'Props Folder').querySelector('.bb-outliner-twist'));
    expect(rowNames(container)).toContain('Wooden Crate');
  });

  it('Collapse All hides nested actors and the button then offers Expand All', async () => {
    const { container } = await mountOutliner();
    await click(buttonByText(container, 'Collapse All'));
    expect(rowNames(container)).not.toContain('Wooden Crate');
    expect(buttonByText(container, 'Expand All')).not.toBeNull();
    await click(buttonByText(container, 'Expand All'));
    expect(buttonByText(container, 'Collapse All')).not.toBeNull();
  });

  it('a click selects one actor and replaces the previous selection', async () => {
    const { container } = await mountOutliner();
    await click(itemFor(container, 'North Wall'));
    expect(editor().selectedActorIds).toEqual(['wall']);
    expect(selectedNames(container)).toEqual(['North Wall']);
    await click(itemFor(container, 'Main Floor'));
    expect(editor().selectedActorIds).toEqual(['floor']);
  });

  it('Ctrl-click and Shift-click add to the selection', async () => {
    const { container } = await mountOutliner();
    await click(itemFor(container, 'Main Floor'));
    await click(itemFor(container, 'North Wall'), { ctrlKey: true });
    expect(editor().selectedActorIds.sort()).toEqual(['floor', 'wall']);
    await click(itemFor(container, 'Door Cutter'), { shiftKey: true });
    expect(editor().selectedActorIds.sort()).toEqual(['floor', 'hole', 'wall']);
  });

  it('search filters rows by name, id or component type and keeps a match\'s parent folder', async () => {
    const { container } = await mountOutliner();
    const input = container.querySelector('.bb-input--search');
    await setValue(input, 'crate');
    expect(rowNames(container)).toEqual(['Props Folder', 'Wooden Crate']);
    await setValue(input, 'north');
    expect(rowNames(container)).toEqual(['North Wall']);
    await setValue(input, 'cell');
    expect(rowNames(container)).toContain('Props Folder');
    await setValue(input, 'no such thing');
    // No rows at all. (The "No matching actors" line in the source only shows when there are no
    // display roots, and the default categories are always roots, so it never appears today.)
    expect(rowNames(container)).toEqual([]);
    await setValue(input, '');
    expect(rowNames(container).length).toBe(6);
  });

  it('the type filter hides unchecked actor types and keeps a matching folder', async () => {
    const { container } = await mountOutliner();
    await click(buttonByText(container, 'Filter'));
    const brushRow = [...document.body.querySelectorAll('.bb-type-filter__row')]
      .find((row) => row.textContent.trim() === 'Brush');
    await click(brushRow.querySelector('input'));
    expect(rowNames(container)).toEqual(['Props Folder', 'Hall']);
    await click(brushRow.querySelector('input'));
    expect(rowNames(container).length).toBe(6);
  });

  it('the eye hides and shows the actor, and Undo restores it', async () => {
    const { container } = await mountOutliner();
    const eye = () => rowFor(container, 'North Wall').querySelector('.bb-outliner-eye');
    expect(eye().getAttribute('aria-label')).toBe('Hide');
    await click(eye());
    expect(actor('wall').visible).toBe(false);
    expect(eye().getAttribute('aria-label')).toBe('Show');
    expect(rowFor(container, 'North Wall').classList.contains('is-hidden')).toBe(true);
    await act(async () => { editor().undo(); });
    expect(actor('wall').visible).toBe(true);
  });

  it('the lock toggle locks the actor and Undo unlocks it', async () => {
    const { container } = await mountOutliner();
    const lock = () => [...rowFor(container, 'North Wall').querySelectorAll('.bb-outliner-flag')]
      .find((b) => !b.classList.contains('bb-outliner-eye'));
    expect(lock().title).toBe('Lock');
    await click(lock());
    expect(actor('wall').locked).toBe(true);
    expect(lock().title).toBe('Unlock');
    await act(async () => { editor().undo(); });
    expect(actor('wall').locked).toBe(false);
  });

  it('right-click selects the actor and opens the actor menu', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Main Floor'));
    expect(editor().selectedActorIds).toEqual(['floor']);
    const labels = [...document.querySelectorAll('.bb-ctx-menu [role="menuitem"]')].map((i) => i.textContent.trim());
    for (const wanted of ['Focus Selection', 'Rename', 'Duplicate', 'Hide', 'Lock', 'Delete', 'Deselect All']) {
      expect(labels.some((l) => l.startsWith(wanted)), wanted).toBe(true);
    }
    expect(labels.some((l) => l.startsWith('Select Hierarchy'))).toBe(false);
  });

  it('the menu on a folder offers Select Hierarchy and selects the folder and its children', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Props Folder'));
    expect(menuItem('Select Hierarchy')).not.toBeNull();
    expect(editor().selectedActorIds.sort()).toEqual(['crate', 'folder']);
  });

  it('menu Hide, Duplicate and Delete reach the editor (Delete asks first) and Undo reverses them', async () => {
    const { container } = await mountOutliner();
    const count = () => editor().world.actors.length;
    const before = count();

    await rightClick(rowFor(container, 'Main Floor'));
    await click(menuItem('Hide'));
    expect(actor('floor').visible).toBe(false);

    await rightClick(rowFor(container, 'North Wall'));
    await click(menuItem('Duplicate'));
    expect(count()).toBe(before + 1);

    await rightClick(rowFor(container, 'Door Cutter'));
    await click(menuItem('Delete'));
    // A confirm dialog is shown; nothing is deleted until it is accepted.
    expect(count()).toBe(before + 1);
    const confirmButton = [...document.querySelectorAll('.bb-dialog button')].find((b) => b.textContent.trim() === 'Delete');
    expect(confirmButton).toBeTruthy();
    await click(confirmButton);
    expect(editor().world.getActor('hole')).toBeFalsy();
    expect(count()).toBe(before);

    await act(async () => { editor().undo(); });
    expect(editor().world.getActor('hole')).toBeTruthy();
  });

  it('cancelling the Delete confirmation keeps the actor', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Door Cutter'));
    await click(menuItem('Delete'));
    const cancel = [...document.querySelectorAll('.bb-dialog button')].find((b) => b.textContent.trim() === 'Cancel');
    expect(cancel).toBeTruthy();
    await click(cancel);
    expect(editor().world.getActor('hole')).toBeTruthy();
  });

  it('Unparent is offered only for a child actor', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Wooden Crate'));
    const unparent = [...document.querySelectorAll('.bb-ctx-menu [role="menuitem"]')].find((i) => /unparent|remove from folder/i.test(i.textContent));
    expect(unparent).toBeTruthy();
    expect(unparent.getAttribute('aria-disabled') === 'true' || unparent.disabled).toBeFalsy();
    await click(unparent);
    expect(actor('crate').parentId).toBeNull();
  });

  it('Move to Folder parents the actor under the chosen folder and Undo restores it', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Wooden Crate'));
    await click(menuItem('Move to Folder'));
    await click(menuItem('Hall'));
    expect(actor('crate').parentId).toBe('hall');
    await act(async () => { editor().undo(); });
    expect(actor('crate').parentId).toBe('folder');
  });

  it('Add to New Folder asks for a name and parents the selection under that folder', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Main Floor'));
    await click(menuItem('Add to New Folder'));
    const input = document.querySelector('.bb-dialog__input');
    expect(input).toBeTruthy();
    input.value = 'Stage';
    await click([...document.querySelectorAll('.bb-dialog button')].find((b) => b.textContent.trim() === 'OK'));
    const stage = editor().world.actors.find((row) => row.name === 'Stage');
    expect(stage).toBeTruthy();
    expect(actor('floor').parentId).toBe(stage.id);
    expect(editor().selectedActorIds).toEqual([stage.id]);
  });

  it('Add to New Folder on a folder keeps that folder’s children inside it', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Props Folder'));
    await click(menuItem('Add to New Folder'));
    document.querySelector('.bb-dialog__input').value = 'Set';
    await click([...document.querySelectorAll('.bb-dialog button')].find((b) => b.textContent.trim() === 'OK'));
    const setFolder = editor().world.actors.find((row) => row.name === 'Set');
    expect(actor('folder').parentId).toBe(setFolder.id);
    expect(actor('crate').parentId).toBe('folder');
  });

  it('Navigate to Folder selects the folder that contains the actor', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Wooden Crate'));
    await click(menuItem('Navigate to Folder'));
    expect(editor().selectedActorIds).toEqual(['folder']);
  });

  it('Navigate to Folder expands a collapsed folder', async () => {
    const { container } = await mountOutliner();
    await click(rowFor(container, 'Props Folder').querySelector('.bb-outliner-twist'));
    expect(rowNames(container)).not.toContain('Wooden Crate');
    await rightClick(rowFor(container, 'Props Folder'));
    await click(menuItem('Navigate to Folder'));
    expect(editor().selectedActorIds).toEqual(['folder']);
    expect(rowNames(container)).toContain('Wooden Crate');
  });

  it('Select Parent selects the folder of a child actor', async () => {
    const { container } = await mountOutliner();
    await rightClick(rowFor(container, 'Wooden Crate'));
    await click(menuItem('Select Parent'));
    expect(editor().selectedActorIds).toEqual(['folder']);
  });
});
