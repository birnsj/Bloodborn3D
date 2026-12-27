import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  allowCloseAllAssetEditors,
  allowCloseAssetEditor,
  assetEditorNeedsClosePrompt,
  installAssetClosePrompt,
  registerAssetCloseGuard,
  resetAssetCloseGuardsForTests,
  routeAssetChange,
  whenAssetEditorsMayClose,
} from '../editor/persistence/assetCloseGuard.js';
import {
  getMaterialEditorAssetId,
  setMaterialEditorAssetId,
} from '../editor/materials/materialEditorSession.js';
import {
  getParticleEditorAssetId,
  setParticleEditorAssetId,
} from '../editor/particles/particleEditorSession.js';
import { getSkyboxEditorAssetId, setSkyboxEditorAssetId } from '../editor/skybox/skyboxEditorSession.js';
import {
  getLensflareEditorAssetId,
  setLensflareEditorAssetId,
} from '../editor/lensflare/lensflareEditorSession.js';
import { getTextureEditorAssetId, setTextureEditorAssetId } from '../editor/assets/textureEditorSession.js';
import { closeImageEdit, getImageEditState, openImageEdit } from '../editor/imageEdit/imageEditStore.js';
import { getCharactersUiState, setCharactersSelection } from '../editor/characters/charactersUiStore.js';
import { CanvasDocument } from '../editor/canvas/CanvasDocument.js';
import { SequenceDocument } from '../editor/videoEditor/SequenceDocument.js';

afterEach(() => {
  resetAssetCloseGuardsForTests();
});

/** A dirty editor whose draft the test can inspect. */
function dirtyEditor(id, extra = {}) {
  const editor = { dirty: true, save: null, discard: null };
  editor.save = vi.fn(async () => { editor.dirty = false; });
  editor.discard = vi.fn(() => { editor.dirty = false; });
  registerAssetCloseGuard(id, {
    label: id,
    isDirty: () => editor.dirty,
    save: editor.save,
    discard: editor.discard,
    ...extra,
  });
  return editor;
}

describe('opening another asset over a dirty draft', () => {
  const sessions = [
    ['materialEditor', setMaterialEditorAssetId, getMaterialEditorAssetId],
    ['particleEditor', setParticleEditorAssetId, getParticleEditorAssetId],
    ['skyboxEditor', setSkyboxEditorAssetId, getSkyboxEditorAssetId],
    ['lensflareEditor', setLensflareEditorAssetId, getLensflareEditorAssetId],
    ['textureEditor', setTextureEditorAssetId, getTextureEditorAssetId],
    ['charactersEditor', setCharactersSelection, () => getCharactersUiState().selectedId],
  ];

  it.each(sessions)('%s keeps the current asset on Cancel and switches otherwise', async (id, set, get) => {
    set('asset_a');
    const editor = dirtyEditor(id);

    installAssetClosePrompt(async () => 'cancel');
    await expect(set('asset_b')).resolves.toBe(false);
    expect(get()).toBe('asset_a');
    expect(editor.discard).not.toHaveBeenCalled();
    expect(editor.save).not.toHaveBeenCalled();

    installAssetClosePrompt(async () => 'discard');
    await expect(set('asset_b')).resolves.toBe(true);
    expect(get()).toBe('asset_b');
    expect(editor.discard).toHaveBeenCalledTimes(1);
    expect(editor.save).not.toHaveBeenCalled();

    editor.dirty = true;
    installAssetClosePrompt(async () => 'save');
    await set('asset_c');
    expect(get()).toBe('asset_c');
    expect(editor.save).toHaveBeenCalledTimes(1);
    set(null);
  });

  it('switches at once when the editor is clean, and never asks for the same asset', () => {
    const prompt = vi.fn(async () => 'cancel');
    installAssetClosePrompt(prompt);
    setMaterialEditorAssetId('mat_a');
    expect(getMaterialEditorAssetId()).toBe('mat_a');
    dirtyEditor('materialEditor');
    setMaterialEditorAssetId('mat_a');
    expect(prompt).not.toHaveBeenCalled();
    setMaterialEditorAssetId('mat_b', { force: true });
    expect(getMaterialEditorAssetId()).toBe('mat_b');
    expect(prompt).not.toHaveBeenCalled();
    setMaterialEditorAssetId(null, { force: true });
  });

  it('shows one prompt and opens the latest request', async () => {
    let answer;
    const prompt = vi.fn(() => new Promise((resolve) => { answer = resolve; }));
    installAssetClosePrompt(prompt);
    dirtyEditor('materialEditor');
    const first = vi.fn();
    const second = vi.fn();
    const a = routeAssetChange('materialEditor', first);
    const b = routeAssetChange('materialEditor', second);
    answer('discard');
    await Promise.all([a, b]);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('keeps the current asset when Save fails', async () => {
    setMaterialEditorAssetId('mat_a');
    dirtyEditor('materialEditor', { save: async () => { throw new Error('disk'); } });
    installAssetClosePrompt(async () => 'save');
    await expect(setMaterialEditorAssetId('mat_b')).resolves.toBe(false);
    expect(getMaterialEditorAssetId()).toBe('mat_a');
    setMaterialEditorAssetId(null, { force: true });
  });

  it('asks before Image Works loads another picture', async () => {
    openImageEdit({ url: '/a.png', name: 'a' });
    dirtyEditor('imageEditor');
    installAssetClosePrompt(async () => 'cancel');
    await openImageEdit({ url: '/b.png', name: 'b' });
    expect(getImageEditState().source.url).toBe('/a.png');
    installAssetClosePrompt(async () => 'discard');
    await openImageEdit({ url: '/b.png', name: 'b' });
    expect(getImageEditState().source.url).toBe('/b.png');
    closeImageEdit();
  });
});

describe('layout changes that close every editor', () => {
  it('applies at once when nothing is dirty', () => {
    const apply = vi.fn();
    whenAssetEditorsMayClose(apply);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('leaves the layout alone on Cancel and applies it on Don\'t Save', async () => {
    const editor = dirtyEditor('materialEditor');
    const apply = vi.fn(() => 'applied');
    installAssetClosePrompt(async () => 'cancel');
    await expect(whenAssetEditorsMayClose(apply)).resolves.toBe(null);
    expect(apply).not.toHaveBeenCalled();
    installAssetClosePrompt(async () => 'discard');
    await expect(whenAssetEditorsMayClose(apply)).resolves.toBe('applied');
    expect(editor.save).not.toHaveBeenCalled();
  });
});

describe('Don\'t Save on Whiteboard and Movie Works (drafts kept outside the editor)', () => {
  const stores = [
    ['canvas', () => new CanvasDocument(), (doc) => doc.canvas.name,
      (doc, name) => doc.apply('Rename', (canvas) => ({ ...canvas, name }))],
    ['videoEditor', () => new SequenceDocument(), (doc) => doc.sequence.name,
      (doc, name) => doc.apply('Rename', (sequence) => ({ ...sequence, name }))],
  ];

  function register(id, doc) {
    registerAssetCloseGuard(id, {
      label: id,
      isDirty: () => doc.dirty,
      discard: () => doc.revert(),
      discardOnClose: true,
    });
  }

  it.each(stores)('%s goes back to the last saved version', async (id, create, read, rename) => {
    const doc = create();
    rename(doc, 'saved');
    doc.markSaved();
    rename(doc, 'edited');
    register(id, doc);

    installAssetClosePrompt(async () => 'cancel');
    await expect(allowCloseAssetEditor(id)).resolves.toBe(false);
    expect(read(doc)).toBe('edited');

    installAssetClosePrompt(async () => 'discard');
    await expect(allowCloseAssetEditor(id)).resolves.toBe(true);
    expect(read(doc)).toBe('saved');
    expect(doc.dirty).toBe(false);
    expect(doc.canUndo).toBe(false);
  });

  it('keeps the draft when a later editor is cancelled while closing all', async () => {
    const doc = new CanvasDocument();
    const before = doc.canvas.name;
    doc.apply('Rename', (canvas) => ({ ...canvas, name: 'edited' }));
    register('canvas', doc);
    dirtyEditor('materialEditor');

    installAssetClosePrompt(async (guard) => (guard.label === 'canvas' ? 'discard' : 'cancel'));
    await expect(allowCloseAllAssetEditors()).resolves.toBe(false);
    expect(doc.canvas.name).toBe('edited');

    installAssetClosePrompt(async () => 'discard');
    await expect(allowCloseAllAssetEditors()).resolves.toBe(true);
    expect(doc.canvas.name).toBe(before);
  });
});

describe('asset close guard', () => {
  it('closes a clean editor without asking', async () => {
    const save = vi.fn();
    registerAssetCloseGuard('materialEditor', {
      label: 'Material',
      canSave: true,
      isDirty: () => false,
      save,
    });
    expect(assetEditorNeedsClosePrompt('materialEditor')).toBe(false);
    await expect(allowCloseAssetEditor('materialEditor')).resolves.toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it('does not save when the user cancels or discards', async () => {
    const save = vi.fn();
    registerAssetCloseGuard('materialEditor', {
      label: 'Material',
      canSave: true,
      isDirty: () => true,
      save,
    });
    installAssetClosePrompt(async () => 'cancel');
    await expect(allowCloseAssetEditor('materialEditor')).resolves.toBe(false);
    installAssetClosePrompt(async () => 'discard');
    await expect(allowCloseAssetEditor('materialEditor')).resolves.toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it('saves only when the user chooses Save', async () => {
    let dirty = true;
    const save = vi.fn(async () => { dirty = false; });
    registerAssetCloseGuard('skyboxEditor', {
      label: 'Skybox',
      canSave: true,
      isDirty: () => dirty,
      save,
    });
    installAssetClosePrompt(async () => 'save');
    await expect(allowCloseAssetEditor('skyboxEditor')).resolves.toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('keeps the editor open when Save fails', async () => {
    registerAssetCloseGuard('canvas', {
      label: 'Canvas',
      canSave: true,
      isDirty: () => true,
      save: async () => { throw new Error('disk'); },
    });
    installAssetClosePrompt(async () => 'save');
    await expect(allowCloseAssetEditor('canvas')).resolves.toBe(false);
  });

  it('stops closing the rest when one dirty editor is cancelled', async () => {
    const save = vi.fn();
    registerAssetCloseGuard('materialEditor', {
      label: 'Material',
      isDirty: () => true,
      save,
    });
    registerAssetCloseGuard('particleEditor', {
      label: 'Particle system',
      isDirty: () => false,
      save,
    });
    installAssetClosePrompt(async () => 'cancel');
    await expect(allowCloseAllAssetEditors()).resolves.toBe(false);
    expect(save).not.toHaveBeenCalled();
  });
});
