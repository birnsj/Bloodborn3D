import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHARACTER_HEIGHT_PRESETS,
  DEFAULT_CHARACTER_HEIGHT_METERS,
  characterHeightOverridesFromSettings,
  clampCharacterHeightMeters,
  getCharacterHeightMeters,
  loadLastCharacterHeightAge,
  normalizeCharacterHeightAgeId,
  saveLastCharacterHeightAge,
} from '../core/characterHeightPresets.js';
import { buildPreviewScaleMarks, PREVIEW_SCALE_MARKS } from '../editor/meshy/previewScaleMarks.js';
import {
  clampEditorSettings,
  DEFAULT_EDITOR_SETTINGS,
} from '../editor/editorSettingsPrefs.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('characterHeightPresets', () => {
  const prev = globalThis.localStorage;
  let store;

  beforeEach(() => {
    store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
  });

  afterEach(() => {
    globalThis.localStorage = prev;
  });

  it('exposes Adult / Teenager / Child with default meters', () => {
    expect(CHARACTER_HEIGHT_PRESETS.map((p) => p.id)).toEqual(['adult', 'teenager', 'child']);
    expect(DEFAULT_CHARACTER_HEIGHT_METERS).toEqual({
      adult: 1.75,
      teenager: 1.65,
      child: 1.3,
    });
  });

  it('resolves meters with overrides and clamps', () => {
    expect(getCharacterHeightMeters('child')).toBe(1.3);
    expect(getCharacterHeightMeters('teenager', { teenager: 1.55 })).toBe(1.55);
    expect(clampCharacterHeightMeters(0.1)).toBe(0.5);
    expect(clampCharacterHeightMeters(9)).toBe(2.5);
    expect(normalizeCharacterHeightAgeId('TEENAGER')).toBe('teenager');
    expect(normalizeCharacterHeightAgeId('nope')).toBe('adult');
  });

  it('remembers last age in localStorage', () => {
    expect(loadLastCharacterHeightAge()).toBe('adult');
    expect(saveLastCharacterHeightAge('child')).toBe('child');
    expect(loadLastCharacterHeightAge()).toBe('child');
  });

  it('builds measuring marks with Eye, three ages, and Wall', () => {
    const marks = buildPreviewScaleMarks();
    expect(marks.map((m) => m.id)).toEqual(['eye', 'adult', 'teenager', 'child', 'wall']);
    expect(marks.find((m) => m.id === 'adult').meters).toBe(1.75);
    expect(marks.find((m) => m.id === 'teenager').meters).toBe(1.65);
    expect(marks.find((m) => m.id === 'child').meters).toBe(1.3);
    expect(PREVIEW_SCALE_MARKS).toHaveLength(5);
  });

  it('clamps character height settings and builds overrides', () => {
    const next = clampEditorSettings({
      characterHeightAdultMeters: 1.8,
      characterHeightTeenagerMeters: 0.2,
      characterHeightChildMeters: 3,
    });
    expect(next.characterHeightAdultMeters).toBe(1.8);
    expect(next.characterHeightTeenagerMeters).toBe(0.5);
    expect(next.characterHeightChildMeters).toBe(2.5);
    expect(characterHeightOverridesFromSettings(DEFAULT_EDITOR_SETTINGS)).toEqual({
      adult: 1.75,
      teenager: 1.65,
      child: 1.3,
    });
  });

  it('shows Age on Meshy and Tripo controls when Category is Character', () => {
    for (const rel of [
      'editor/meshy/MeshyControls.jsx',
      'editor/tripo/TripoControls.jsx',
    ]) {
      const src = fs.readFileSync(path.join(SRC, rel), 'utf8');
      expect(src, rel).toContain('isCharacter &&');
      expect(src, rel).toContain('CHARACTER_HEIGHT_PRESETS');
      expect(src, rel).toContain('bb-field-caption">Age');
      expect(src, rel).toMatch(/SetCharacterAge/);
    }
    expect(getHelpEntry('meshy.characterAge')?.body).toMatch(/Adult/);
    expect(getHelpEntry('tripo.characterAge')?.body).toMatch(/Adult/);
  });
});
