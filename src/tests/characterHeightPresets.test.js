import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHARACTER_EYE_TO_STATURE_RATIO,
  CHARACTER_HEIGHT_PRESETS,
  DEFAULT_CHARACTER_HEIGHT_METERS,
  characterHeightOverridesFromSettings,
  clampCharacterHeightMeters,
  eyeHeightFromStatureMeters,
  getCharacterHeightMeters,
  getCharacterStatureMeters,
  getCharacterStatureMetersFromSettings,
  resolveCharacterStatureMeters,
  loadLastCharacterHeightAge,
  normalizeCharacterHeightAgeId,
  saveLastCharacterHeightAge,
  statureFromEyeHeightMeters,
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

  it('exposes Adult / Teenager / Child eye-height defaults', () => {
    expect(CHARACTER_HEIGHT_PRESETS.map((p) => p.id)).toEqual(['adult', 'teenager', 'child']);
    expect(DEFAULT_CHARACTER_HEIGHT_METERS).toEqual({
      adult: 1.6,
      teenager: 1.5,
      child: 1.2,
    });
  });

  it('resolves eye meters and stature from the eye-to-height ratio', () => {
    expect(getCharacterHeightMeters('child')).toBe(1.2);
    expect(getCharacterHeightMeters('teenager', { teenager: 1.55 })).toBe(1.55);
    expect(getCharacterStatureMeters('adult')).toBeCloseTo(1.75, 3);
    expect(statureFromEyeHeightMeters(1.6)).toBeCloseTo(1.75, 3);
    expect(eyeHeightFromStatureMeters(1.75)).toBeCloseTo(1.6, 3);
    expect(CHARACTER_EYE_TO_STATURE_RATIO).toBeCloseTo(1.6 / 1.75, 6);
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

  it('builds measuring marks as Adult/Teenager/Child eye lines + Wall', () => {
    const marks = buildPreviewScaleMarks();
    expect(marks.map((m) => m.id)).toEqual(['adult', 'teenager', 'child', 'wall']);
    expect(marks.find((m) => m.id === 'adult').meters).toBe(1.6);
    expect(marks.find((m) => m.id === 'teenager').meters).toBe(1.5);
    expect(marks.find((m) => m.id === 'child').meters).toBe(1.2);
    expect(marks.find((m) => m.id === 'adult').label).toMatch(/eyes/i);
    expect(PREVIEW_SCALE_MARKS).toHaveLength(4);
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
      adult: 1.6,
      teenager: 1.5,
      child: 1.2,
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
    expect(getHelpEntry('meshy.characterAge')?.body).toMatch(/eye/i);
    expect(getHelpEntry('tripo.characterAge')?.body).toMatch(/eye/i);
  });

  it('derives stature from Settings eye overrides (same bag as measuring marks)', () => {
    expect(getCharacterStatureMetersFromSettings('child')).toBeCloseTo(
      getCharacterStatureMeters('child'),
      3,
    );
    expect(getCharacterStatureMetersFromSettings('child', {
      characterHeightAdultMeters: 1.75,
      characterHeightTeenagerMeters: 1.65,
      characterHeightChildMeters: 1.3,
    })).toBeCloseTo(statureFromEyeHeightMeters(1.3), 3);
    expect(getCharacterStatureMetersFromSettings('child', { child: 1.3 }))
      .toBeCloseTo(statureFromEyeHeightMeters(1.3), 3);
  });

  it('resolves Height: a typed value wins, otherwise Age + Settings eyes', () => {
    const settings = { adult: 1.6, teenager: 1.5, child: 1.3 };
    expect(resolveCharacterStatureMeters({ ageId: 'child', settings }))
      .toBeCloseTo(statureFromEyeHeightMeters(1.3), 3);
    // A stale stored value is ignored until the user types one.
    expect(resolveCharacterStatureMeters({
      userSet: false, userMeters: 9, ageId: 'child', settings,
    })).toBeCloseTo(statureFromEyeHeightMeters(1.3), 3);
    expect(resolveCharacterStatureMeters({
      userSet: true, userMeters: 1.9, ageId: 'child', settings,
    })).toBe(1.9);
    expect(resolveCharacterStatureMeters({
      userSet: true, userMeters: 0, ageId: 'adult', settings,
    })).toBeCloseTo(statureFromEyeHeightMeters(1.6), 3);
  });

  it('Results previews pass fitStandingHeightMeters for Character Age', () => {
    for (const rel of [
      'editor/meshy/MeshyResults.jsx',
      'editor/tripo/TripoResults.jsx',
      'editor/tripoMcp/TripoMcpResults.jsx',
    ]) {
      const src = fs.readFileSync(path.join(SRC, rel), 'utf8');
      expect(src, rel).toContain('fitStandingHeightMeters');
    }
  });

  it('Meshy Results treats job.settings Character as Age-fit target', () => {
    const src = fs.readFileSync(path.join(SRC, 'editor/meshy/MeshyResults.jsx'), 'utf8');
    expect(src).toContain('job?.settings?.asset_category === \'character\'');
    expect(src).toContain('resolveCharacterStatureMeters');
  });

  it('Age/Height refit scales the character only and does not reframe the camera', () => {
    const src = fs.readFileSync(path.join(SRC, 'editor/meshy/MeshyModelPreview.jsx'), 'utf8');
    expect(src).toContain('fit(root, { frameCamera: false })');
    expect(src).not.toContain('fit(root, { frameCamera: true })');
    // Initial framing is a fixed human-sized view, not the character's own size.
    expect(src).toContain('CHARACTER_FRAME_HEIGHT_METERS');
  });
});
