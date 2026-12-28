import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adoptExternalAssetRename,
  allowExternalAssetMutation,
  assetIdsAffectedByFolderOp,
} from '../editor/assets/assetExternalMutation.js';
import {
  installAssetClosePrompt,
  registerAssetCloseGuard,
  resetAssetCloseGuardsForTests,
} from '../editor/persistence/assetCloseGuard.js';
import { setMaterialEditorAssetId } from '../editor/materials/materialEditorSession.js';
import { canvasDoc, resetCanvasEditorUi, setCanvasEditorUi } from '../editor/canvas/canvasStore.js';
import { createCanvas } from '../core/canvasDoc.js';
import { sequenceDoc, resetVideoEditorUi, setVideoEditorUi } from '../editor/videoEditor/videoEditorStore.js';
import { createSequence } from '../core/videoSequence.js';

afterEach(() => {
  resetAssetCloseGuardsForTests();
  setMaterialEditorAssetId(null, { force: true });
  resetCanvasEditorUi();
  resetVideoEditorUi();
  canvasDoc.reset();
  sequenceDoc.reset();
});

describe('dirty editor protection for rename and move', () => {
  it('does not prompt an unrelated dirty editor', async () => {
    const prompt = vi.fn(async () => 'cancel');
    installAssetClosePrompt(prompt);
    setMaterialEditorAssetId('mat_open', { force: true });
    registerAssetCloseGuard('materialEditor', {
      label: 'Material',
      isDirty: () => true,
      save: async () => {},
      discard: () => {},
    });
    await expect(allowExternalAssetMutation(['mat_other'])).resolves.toBe(true);
    expect(prompt).not.toHaveBeenCalled();
  });

  it('cancels a rename when the open dirty editor keeps editing', async () => {
    installAssetClosePrompt(async () => 'cancel');
    setMaterialEditorAssetId('mat_open', { force: true });
    registerAssetCloseGuard('materialEditor', {
      label: 'Material',
      isDirty: () => true,
      save: async () => {},
      discard: () => {},
    });
    await expect(allowExternalAssetMutation(['mat_open'])).resolves.toBe(false);
  });

  it('saves a dirty matching editor before the mutation continues', async () => {
    const save = vi.fn(async () => {});
    installAssetClosePrompt(async () => 'save');
    setMaterialEditorAssetId('mat_open', { force: true });
    registerAssetCloseGuard('materialEditor', {
      label: 'Material',
      isDirty: () => true,
      save,
      discard: () => {},
    });
    await expect(allowExternalAssetMutation(['mat_open'])).resolves.toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('keeps the first draft when a later editor cancels the change', async () => {
    const discard = vi.fn();
    const choices = ['discard', 'cancel'];
    installAssetClosePrompt(async () => choices.shift());
    setMaterialEditorAssetId('mat_open', { force: true });
    setCanvasEditorUi({ canvasAssetId: 'cv_open' });
    registerAssetCloseGuard('materialEditor', { label: 'Material', isDirty: () => true, discard });
    registerAssetCloseGuard('canvas', { label: 'Canvas', isDirty: () => true, discard: () => {} });
    await expect(allowExternalAssetMutation(['mat_open', 'cv_open'])).resolves.toBe(false);
    expect(discard).not.toHaveBeenCalled();
  });

  it('collects assets inside a renamed folder', () => {
    const ids = assetIdsAffectedByFolderOp({
      assets: [
        { id: 'a', folder: 'Project Content/Textures/Walls' },
        { id: 'b', folder: 'Project Content/Textures' },
      ],
    }, { type: 'rename', path: 'Project Content/Textures/Walls' });
    expect(ids).toEqual(['a']);
  });

  it('adopts a canvas display rename on a clean open board', () => {
    canvasDoc.load(createCanvas({ name: 'Mood Board' }));
    setCanvasEditorUi({ canvasAssetId: 'cv_1' });
    adoptExternalAssetRename('cv_1', 'Hero Board');
    expect(canvasDoc.canvas.name).toBe('Hero Board');
    expect(canvasDoc.dirty).toBe(false);
    expect(canvasDoc.savedCanvas.name).toBe('Hero Board');
  });

  it('leaves a dirty canvas name unchanged until save', () => {
    canvasDoc.load(createCanvas({ name: 'Mood Board' }));
    canvasDoc.replaceWithoutHistory(createCanvas({ name: 'Mood Board', background: 'navy' }), { dirty: true });
    setCanvasEditorUi({ canvasAssetId: 'cv_1' });
    adoptExternalAssetRename('cv_1', 'Hero Board');
    expect(canvasDoc.canvas.name).toBe('Mood Board');
    expect(canvasDoc.dirty).toBe(true);
  });

  it('adopts a timeline display rename on a clean open sequence', () => {
    sequenceDoc.load(createSequence({ name: 'Cut 1' }));
    setVideoEditorUi({ timelineAssetId: 'tl_1' });
    adoptExternalAssetRename('tl_1', 'Opening');
    expect(sequenceDoc.sequence.name).toBe('Opening');
    expect(sequenceDoc.dirty).toBe(false);
    expect(sequenceDoc.savedSequence.name).toBe('Opening');
  });
});
