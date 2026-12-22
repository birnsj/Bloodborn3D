/**
 * Selection bounds toggle: hides the yellow box drawn around selected objects. The object tint is
 * separate and stays on. Per-pane Show flag `showSelectionBounds`, default on. Old editor setting
 * `showSelectionBounds` remains clamped for old saves but no longer drives the viewport.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_EDITOR_SETTINGS, clampEditorSettings } from '../editor/editorSettingsPrefs.js';
import { applyEditorViewportLook } from '../editor/viewport/viewportRuntimeBridge.js';
import { clampViewportPrefs } from '../runtime/viewport/viewportPrefs.js';
import { SceneView } from '../runtime/SceneView.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('selection bounds toggle', () => {
  it('defaults to on in viewport prefs; old saves without the key stay on', () => {
    expect(clampViewportPrefs().panes[0].showSelectionBounds).toBe(true);
    expect(clampViewportPrefs({
      panes: [{ id: 'pane-0', cameraMode: 'perspective', showSelectionBounds: false }],
    }).panes[0].showSelectionBounds).toBe(false);
  });

  it('keeps the unused editor setting clamped for old saves', () => {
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

  it('is no longer passed from the editor settings to the runtime', () => {
    const setSelectionBoundsVisible = vi.fn();
    applyEditorViewportLook({ setSelectionBoundsVisible, setSubtractDisplay: vi.fn(), setLightIconSize: vi.fn() }, {
      showSelectionBounds: false,
    });
    expect(setSelectionBoundsVisible).not.toHaveBeenCalled();
  });

  it('is applied when boxes are created and on each overlay refresh', () => {
    const select = readFileSync(join(root, 'runtime/sceneView/selectionGizmos.js'), 'utf8');
    expect(select).toContain('this.selectionBoundsVisible !== false');
    const rendering = readFileSync(join(root, 'runtime/sceneView/viewportRendering.js'), 'utf8');
    expect(rendering).toContain('showSelection && this.selectionBoundsVisible !== false');
    expect(rendering).toContain('_applyPaneShowFlags');
  });
});
