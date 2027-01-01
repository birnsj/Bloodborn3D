// @vitest-environment jsdom
/**
 * Avatars action bar follows the active document. Focusing Controller
 * properties or selecting a Prefab node switches the bar without an extra edit.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';
import { useAvatarsActiveDocument } from '../editor/characters/useAvatarsActiveDocument.js';
import { EditorContextMenuProvider } from '../ui/contextMenu/EditorContextMenu.jsx';
import { playControllerDefinition } from '../assets/playControllerAssets.js';

vi.mock('../editor/characters/CharactersMeshAssetPanel.jsx', () => ({
  CharactersMeshAssetPanel: () => null,
}));
vi.mock('../editor/characters/CharacterSliderFields.jsx', () => ({
  CharacterHeightSlider: () => null,
  CharacterPlayFields: () => null,
  ReleaseRange: () => null,
  ReleaseSliderField: () => null,
}));
vi.mock('../editor/meshy/PreviewIkControls.jsx', () => ({
  PreviewIkControls: () => null,
}));
vi.mock('../editor/aiAuthoring/AiAuthoringPanel.jsx', () => ({
  AiAuthoringPanel: () => null,
}));
vi.mock('../editor/characters/RagdollFineTuneFields.jsx', () => ({
  RagdollFineTuneFields: () => null,
}));

const { CharactersInspectorPanel } = await import('../editor/characters/CharactersInspectorPanel.jsx');

afterEach(async () => {
  await cleanupMounted();
});

function action(container, label) {
  return container.querySelector(`[aria-label="${label}"]`);
}

function radiusInput(container) {
  return [...container.querySelectorAll('input')].find((el) => (
    el.closest('label')?.textContent.includes('Radius (eu)')
  ));
}

describe('useAvatarsActiveDocument', () => {
  it('starts on Prefab for a Character and on Controller for None', async () => {
    let api;
    function Probe({ selectedId }) {
      api = useAvatarsActiveDocument(selectedId);
      return h('span', null, api.activeDocument);
    }
    const view = await mount(h(Probe, { selectedId: 'hero' }));
    expect(api.activeDocument).toBe('prefab');
    await act(async () => { api.activateController(); });
    expect(api.activeDocument).toBe('controller');
    await act(async () => { api.activatePrefab(); });
    expect(api.activeDocument).toBe('prefab');
    await view.rerender(h(Probe, { selectedId: null }));
    expect(api.activeDocument).toBe('controller');
    await act(async () => { api.activatePrefab(); });
    expect(api.activeDocument).toBe('controller');
  });
});

describe('Avatars action bar ownership', () => {
  const character = {
    id: 'hero',
    name: 'Hero',
    meshAssetId: 'mesh_hero',
    heightMeters: 1.8,
    play: {},
  };
  const controller = playControllerDefinition('firstPerson');
  const collisionShape = controller.pawn.nodes.find((n) => n.id === 'collision_body');

  function panel(props) {
    return h(EditorContextMenuProvider, null, h(CharactersInspectorPanel, {
      character,
      controller,
      collisionShape,
      prefabDirty: true,
      controllerDirty: true,
      canUndoPrefab: true,
      canUndoController: true,
      canRedoPrefab: true,
      canRedoController: true,
      ...props,
    }));
  }

  it('targets Prefab or Controller from the active document, even when both are dirty', async () => {
    const onSavePrefab = vi.fn();
    const onSaveController = vi.fn();
    const onUndoPrefab = vi.fn();
    const onUndoController = vi.fn();
    const view = await mount(panel({
      activeDocument: 'prefab',
      onSavePrefab,
      onSaveController,
      onUndoPrefab,
      onUndoController,
    }));
    expect(action(view.container, 'Save Prefab')).toBeTruthy();
    expect(action(view.container, 'Save Prefab').disabled).toBe(false);
    expect(action(view.container, 'Save Controller')).toBeFalsy();
    await act(async () => { action(view.container, 'Undo').click(); });
    expect(onUndoPrefab).toHaveBeenCalledTimes(1);
    expect(onUndoController).not.toHaveBeenCalled();

    await view.rerender(panel({
      activeDocument: 'controller',
      onSavePrefab,
      onSaveController,
      onUndoPrefab,
      onUndoController,
    }));
    expect(action(view.container, 'Save Controller')).toBeTruthy();
    expect(action(view.container, 'Save Controller').disabled).toBe(false);
    expect(action(view.container, 'Save Prefab')).toBeFalsy();
    await act(async () => { action(view.container, 'Save Controller').click(); });
    expect(onSaveController).toHaveBeenCalledTimes(1);
    expect(onSavePrefab).not.toHaveBeenCalled();
    await act(async () => { action(view.container, 'Undo').click(); });
    expect(onUndoController).toHaveBeenCalledTimes(1);
    expect(onUndoPrefab).toHaveBeenCalledTimes(1);
  });

  it('activates Controller when Collision is focused, without an extra edit', async () => {
    const onSavePrefab = vi.fn();
    const onSaveController = vi.fn();
    function Harness() {
      const { activeDocument, activatePrefab, activateController } = useAvatarsActiveDocument('hero');
      return h(EditorContextMenuProvider, null, h(CharactersInspectorPanel, {
        character,
        controller,
        collisionShape,
        activeDocument,
        onActivatePrefab: activatePrefab,
        onActivateController: activateController,
        prefabDirty: true,
        controllerDirty: true,
        onSavePrefab,
        onSaveController,
      }));
    }
    const view = await mount(h(Harness));
    expect(action(view.container, 'Save Prefab')).toBeTruthy();
    const radius = radiusInput(view.container);
    await act(async () => { radius.focus(); });
    expect(action(view.container, 'Save Controller')).toBeTruthy();
    expect(action(view.container, 'Save Prefab')).toBeFalsy();
    expect(radius.value).toBe(String(collisionShape.radius ?? 30));
    await act(async () => { action(view.container, 'Save Controller').click(); });
    expect(onSaveController).toHaveBeenCalledTimes(1);
    expect(onSavePrefab).not.toHaveBeenCalled();
  });
});
