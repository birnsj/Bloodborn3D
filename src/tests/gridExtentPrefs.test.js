import { describe, expect, it } from 'vitest';
import {
  GRID_EXTENT_EDITOR_UNITS,
  GRID_EXTENT_PRESETS,
  normalizeGridExtentEditorUnits,
} from '../core/units.js';
import {
  clampEditorSettings,
  DEFAULT_EDITOR_SETTINGS,
} from '../editor/editorSettingsPrefs.js';

describe('grid extent presets', () => {
  it('defaults to 24 m (2400 eu)', () => {
    expect(GRID_EXTENT_EDITOR_UNITS).toBe(2400);
    expect(DEFAULT_EDITOR_SETTINGS.gridExtentEditorUnits).toBe(2400);
    expect(GRID_EXTENT_PRESETS.map((p) => p.eu)).toEqual([2400, 4800, 9600, 19200]);
  });

  it('normalizes unknown values to the default preset', () => {
    expect(normalizeGridExtentEditorUnits(4800)).toBe(4800);
    expect(normalizeGridExtentEditorUnits(19200)).toBe(19200);
    expect(normalizeGridExtentEditorUnits(1234)).toBe(2400);
    expect(normalizeGridExtentEditorUnits(null)).toBe(2400);
  });

  it('clamps editor settings to a preset', () => {
    expect(clampEditorSettings({ gridExtentEditorUnits: 9600 }).gridExtentEditorUnits).toBe(9600);
    expect(clampEditorSettings({ gridExtentEditorUnits: 99 }).gridExtentEditorUnits).toBe(2400);
    expect(clampEditorSettings({}).gridExtentEditorUnits).toBe(2400);
  });
});
