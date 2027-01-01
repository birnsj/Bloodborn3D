// @vitest-environment jsdom
/**
 * Avatars Controller draft: play and pawn stay local until Save, one history
 * step per committed edit, and a dirty draft survives a registry refresh.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { cleanupMounted, mount, setValue } from './helpers/reactTestUtils.js';
import { playControllerDefinition } from '../assets/playControllerAssets.js';
import { CollisionShapeFields } from '../editor/characters/CollisionShapeFields.jsx';
import { useControllerDraft } from '../editor/characters/useControllerDraft.js';
import {
  bindAvatarsControllerSwitchGuard,
  bindAvatarsPrefabSwitchGuard,
  getCharactersUiState,
  setCharactersSelection,
  setControllersSelection,
} from '../editor/characters/charactersUiStore.js';
import {
  installAssetClosePrompt,
  registerAssetCloseGuard,
  resetAssetCloseGuardsForTests,
} from '../editor/persistence/assetCloseGuard.js';

afterEach(async () => {
  await cleanupMounted();
  resetAssetCloseGuardsForTests();
  bindAvatarsPrefabSwitchGuard(null);
  bindAvatarsControllerSwitchGuard(null);
  setCharactersSelection(null, { force: true });
  setControllersSelection('controller_firstPerson', { force: true });
});

function firstPerson(overrides = {}) {
  return {
    ...playControllerDefinition('firstPerson'),
    ...overrides,
    play: { ...playControllerDefinition('firstPerson').play, ...(overrides.play || {}) },
    pawn: overrides.pawn || playControllerDefinition('firstPerson').pawn,
  };
}

describe('useControllerDraft', () => {
  it('keeps play and pawn edits until Save and undoes one committed step', async () => {
    const saved = firstPerson();
    const getControllerDefinition = vi.fn(async () => saved);
    const saveControllerDefinition = vi.fn(async (_id, patch) => ({
      definition: firstPerson({ play: patch.play, pawn: patch.pawn }),
    }));
    let draft;
    function Probe({ registry }) {
      draft = useControllerDraft({
        controllerId: 'controller_firstPerson',
        getControllerDefinition,
        saveControllerDefinition,
        refreshRegistry: async () => {},
        registry,
        setStatus: () => {},
      });
      return null;
    }
    const view = await mount(h(Probe, { registry: { rev: 1 } }));
    await act(async () => {});
    expect(draft.draftDoc.pawn.nodes.find((n) => n.id === 'collision_body').radius).toBe(30);

    await act(async () => {
      draft.commitPatch({
        pawn: {
          ...draft.draftDoc.pawn,
          nodes: draft.draftDoc.pawn.nodes.map((n) => (
            n.id === 'collision_body' ? { ...n, radius: 35 } : n
          )),
        },
      });
    });
    expect(draft.dirty).toBe(true);
    expect(saveControllerDefinition).not.toHaveBeenCalled();

    await view.rerender(h(Probe, { registry: { rev: 2 } }));
    await act(async () => {});
    expect(draft.draftDoc.pawn.nodes.find((n) => n.id === 'collision_body').radius).toBe(35);

    await act(async () => { draft.undo(); });
    expect(draft.draftDoc.pawn.nodes.find((n) => n.id === 'collision_body').radius).toBe(30);
    expect(draft.dirty).toBe(false);

    await act(async () => { draft.redo(); });
    expect(draft.dirty).toBe(true);
    await act(async () => { await draft.save(); });
    expect(saveControllerDefinition).toHaveBeenCalledTimes(1);
    expect(draft.dirty).toBe(false);
  });

  it('records one history step for a collision scrub', async () => {
    const saved = firstPerson();
    let draft;
    const getControllerDefinition = async () => saved;
    const saveControllerDefinition = async () => ({ definition: saved });
    const registry = {};
    function Probe() {
      draft = useControllerDraft({
        controllerId: 'controller_firstPerson',
        getControllerDefinition,
        saveControllerDefinition,
        refreshRegistry: async () => {},
        registry,
      });
      return draft.draftDoc ? h(CollisionShapeFields, {
        shape: draft.draftDoc.pawn.nodes.find((n) => n.id === 'collision_body'),
        onGestureStart: () => draft.beginGesture(),
        onChange: (partial) => {
          const pawn = {
            ...draft.draftDoc.pawn,
            nodes: draft.draftDoc.pawn.nodes.map((n) => (
              n.id === 'collision_body' ? { ...n, ...partial } : n
            )),
          };
          draft.previewPatch({ pawn });
        },
        onCommit: () => draft.commitGesture(),
        onCancel: () => draft.cancelGesture(),
      }) : null;
    }
    const view = await mount(h(Probe));
    await act(async () => {});
    const radius = [...view.container.querySelectorAll('input')].find((el) => (
      el.closest('label')?.textContent.includes('Radius (eu)')
    ));
    await act(async () => { radius.focus(); });
    await setValue(radius, 32);
    await setValue(radius, 35);
    await act(async () => { radius.blur(); });
    expect(draft.draftDoc.pawn.nodes.find((n) => n.id === 'collision_body').radius).toBe(35);
    expect(draft.canUndo).toBe(true);
    await act(async () => { draft.undo(); });
    expect(draft.draftDoc.pawn.nodes.find((n) => n.id === 'collision_body').radius).toBe(30);
    expect(draft.canUndo).toBe(false);
  });
});

describe('Avatars document switching', () => {
  it('asks only about the Prefab when the Character changes', async () => {
    const prefab = { dirty: true, save: vi.fn(async () => { prefab.dirty = false; }), discard: vi.fn(() => { prefab.dirty = false; }) };
    const controller = { dirty: true, save: vi.fn(), discard: vi.fn() };
    bindAvatarsPrefabSwitchGuard({
      label: 'Hero Prefab',
      isDirty: () => prefab.dirty,
      save: prefab.save,
      discard: prefab.discard,
    });
    bindAvatarsControllerSwitchGuard({
      label: 'First Person',
      isDirty: () => controller.dirty,
      save: controller.save,
      discard: controller.discard,
    });
    setCharactersSelection('hero', { force: true });
    const prompt = vi.fn(async () => 'cancel');
    installAssetClosePrompt(prompt);
    await expect(setCharactersSelection('villain')).resolves.toBe(false);
    expect(getCharactersUiState().selectedId).toBe('hero');
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(controller.discard).not.toHaveBeenCalled();
    expect(controller.save).not.toHaveBeenCalled();
  });

  it('asks only about the Controller when the Controller changes', async () => {
    const prefab = { dirty: true, save: vi.fn(), discard: vi.fn() };
    const controller = { dirty: true, save: vi.fn(async () => { controller.dirty = false; }), discard: vi.fn(() => { controller.dirty = false; }) };
    bindAvatarsPrefabSwitchGuard({
      label: 'Hero Prefab',
      isDirty: () => prefab.dirty,
      save: prefab.save,
      discard: prefab.discard,
    });
    bindAvatarsControllerSwitchGuard({
      label: 'First Person',
      isDirty: () => controller.dirty,
      save: controller.save,
      discard: controller.discard,
    });
    const prompt = vi.fn(async () => 'discard');
    installAssetClosePrompt(prompt);
    await expect(setControllersSelection('controller_thirdPerson')).resolves.toBe(true);
    expect(getCharactersUiState().selectedControllerId).toBe('controller_thirdPerson');
    expect(controller.discard).toHaveBeenCalledTimes(1);
    expect(prefab.discard).not.toHaveBeenCalled();
    expect(prefab.save).not.toHaveBeenCalled();
  });

  it('closing Avatars can save both dirty documents', async () => {
    const saved = [];
    registerAssetCloseGuard('charactersEditor', {
      label: 'Hero Prefab and First Person',
      isDirty: () => true,
      save: async () => { saved.push('prefab', 'controller'); },
      discard: () => {},
    });
    installAssetClosePrompt(async () => 'save');
    const { allowCloseAssetEditor } = await import('../editor/persistence/assetCloseGuard.js');
    await expect(allowCloseAssetEditor('charactersEditor')).resolves.toBe(true);
    expect(saved).toEqual(['prefab', 'controller']);
  });
});
