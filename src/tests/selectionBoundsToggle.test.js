/**
 * Selection bounds toggle: hides the yellow box drawn around selected objects. The object tint is
 * separate and stays on. Saved as editor setting `showSelectionBounds`, default on.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_EDITOR_SETTINGS, clampEditorSettings } from '../editor/editorSettingsPrefs.js';
import { applyEditorViewportLook } from '../editor/viewport/viewportRuntimeBridge.js';
import { SceneView } from '../runtime/SceneView.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('selection bounds toggle', () => {
  it('defaults to on and is clamped to a boolean in saved settings', () => {
    expect(DEFAULT_EDITOR_SETTINGS.showSelectionBounds).toBe(true);
    expect(clampEditorSettings({ showSelectionBounds: false }).showSelectionBounds).toBe(false);
    expect(clampEditorSettings({}).showSelectionBounds).toBe(true);
  });

  it('hides the selection boxes in the edit view and shows them again', () => {
    const helpers = [{ visible: true }, { visible: true }];
    const fake = {
      _selectionHelpers: helpers,
      _showSelectionChrome: () => true,
    };
    SceneView.prototype.setSelectionBoundsVisible.call(fake, false);
    expect(helpers.map((h) => h.visible)).toEqual([false, false]);

    SceneView.prototype.setSelectionBoundsVisible.call(fake, true);
    expect(helpers.map((h) => h.visible)).toEqual([true, true]);
  });

  it('stays hidden in Play (selection chrome is off there anyway)', () => {
    const helpers = [{ visible: false }];
    const fake = { _selectionHelpers: helpers, _showSelectionChrome: () => false };
    SceneView.prototype.setSelectionBoundsVisible.call(fake, true);
    expect(helpers[0].visible).toBe(false);
  });

  it('is passed from the editor settings to the runtime', () => {
    const setSelectionBoundsVisible = vi.fn();
    applyEditorViewportLook({ setSelectionBoundsVisible }, { showSelectionBounds: false });
    expect(setSelectionBoundsVisible).toHaveBeenCalledWith(false);
  });

  it('is applied when boxes are created and on each overlay refresh', () => {
    const select = readFileSync(join(root, 'runtime/sceneView/selectionGizmos.js'), 'utf8');
    expect(select).toContain('this.selectionBoundsVisible !== false');
    const rendering = readFileSync(join(root, 'runtime/sceneView/viewportRendering.js'), 'utf8');
    expect(rendering).toContain('showSelection && this.selectionBoundsVisible !== false');
  });
});
