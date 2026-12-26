import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  allowCloseAllAssetEditors,
  allowCloseAssetEditor,
  assetEditorNeedsClosePrompt,
  installAssetClosePrompt,
  registerAssetCloseGuard,
  resetAssetCloseGuardsForTests,
} from '../editor/persistence/assetCloseGuard.js';

afterEach(() => {
  resetAssetCloseGuardsForTests();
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
