import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  consolidateCameraDamping,
  DEFAULT_EDITOR_SETTINGS,
  EDITOR_SETTINGS_SCHEMA,
  loadEditorSettings,
  loadUserDefaultSettings,
  saveEditorSettings,
} from '../editor/editorSettingsPrefs.js';

const STORAGE_KEY = 'bloodbound.editor.settings.v1';
const USER_DEFAULTS_KEY = 'bloodbound.editor.settings.defaults.v1';

function installMemoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

describe('editor Camera Damping settings', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  afterEach(() => {
    saveEditorSettings({ ...DEFAULT_EDITOR_SETTINGS });
  });

  it('keeps a nonzero cameraOrbitFloatiness and otherwise migrates previewOrbitLag', () => {
    expect(consolidateCameraDamping({
      cameraOrbitFloatiness: 35,
      previewOrbitLag: 80,
    }, 9)).toBe(35);
    expect(consolidateCameraDamping({
      cameraOrbitFloatiness: 0,
      previewOrbitLag: 42,
    }, 9)).toBe(42);
    expect(consolidateCameraDamping({
      cameraOrbitFloatiness: 18,
      previewOrbitLag: 0,
    }, 9)).toBe(18);
  });

  it('migrates schema 9 Preview view lag into Camera Damping and persists schema 10', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      settingsSchema: 9,
      cameraOrbitFloatiness: 0,
      previewOrbitLag: 55,
      cameraOrbitSpeed: 1.25,
    }));
    const loaded = loadEditorSettings();
    expect(loaded.settingsSchema).toBe(EDITOR_SETTINGS_SCHEMA);
    expect(loaded.cameraOrbitFloatiness).toBe(55);
    expect(loaded.previewOrbitLag).toBeUndefined();
    expect(loaded.cameraOrbitSpeed).toBe(1.25);

    const again = loadEditorSettings();
    expect(again.cameraOrbitFloatiness).toBe(55);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).cameraOrbitFloatiness).toBe(55);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).previewOrbitLag).toBeUndefined();
  });

  it('preserves a nonzero saved cameraOrbitFloatiness over previewOrbitLag', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      settingsSchema: 9,
      cameraOrbitFloatiness: 28,
      previewOrbitLag: 90,
    }));
    expect(loadEditorSettings().cameraOrbitFloatiness).toBe(28);
  });

  it('migrates user defaults the same way', () => {
    localStorage.setItem(USER_DEFAULTS_KEY, JSON.stringify({
      settingsSchema: 9,
      cameraOrbitFloatiness: 0,
      previewOrbitLag: 33,
    }));
    const defaults = loadUserDefaultSettings();
    expect(defaults.cameraOrbitFloatiness).toBe(33);
    expect(defaults.settingsSchema).toBe(EDITOR_SETTINGS_SCHEMA);
    expect(JSON.parse(localStorage.getItem(USER_DEFAULTS_KEY)).previewOrbitLag).toBeUndefined();
  });

  it('saves a live Camera Damping change so the next load keeps it', () => {
    saveEditorSettings({ ...DEFAULT_EDITOR_SETTINGS, cameraOrbitFloatiness: 64 });
    expect(loadEditorSettings().cameraOrbitFloatiness).toBe(64);
  });
});
