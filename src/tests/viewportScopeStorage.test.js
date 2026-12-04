import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  loadViewportPrefs,
  saveViewportPrefs,
} from '../runtime/viewport/viewportPrefs.js';
import {
  LEVEL_VIEWPORT_SCOPE,
  SKY_SCENE_VIEWPORT_SCOPE,
} from '../editor/viewport/viewportScope.js';

/**
 * A nested viewport (sky scene) saves its prefs under its own key, so the Level editor's saved
 * viewport prefs are never overwritten by it.
 */
describe('viewport prefs storage scope', () => {
  let store;
  const original = globalThis.localStorage;

  beforeEach(() => {
    store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
  });

  afterEach(() => {
    globalThis.localStorage = original;
  });

  it('a nested scope saves to its own key and leaves the Level key alone', () => {
    const levelKey = 'bloodbound.editor.viewport.v2';
    saveViewportPrefs({ layoutMode: 'quad' }, levelKey);
    const before = store.get(levelKey);

    saveViewportPrefs({ layoutMode: 'single' }, SKY_SCENE_VIEWPORT_SCOPE.storageKey);

    expect(store.get(levelKey)).toBe(before);
    expect(JSON.parse(store.get(SKY_SCENE_VIEWPORT_SCOPE.storageKey)).layoutMode).toBe('single');
  });

  it('a nested scope loads only its own key, not the Level prefs', () => {
    saveViewportPrefs({ layoutMode: 'quad' });
    expect(loadViewportPrefs().layoutMode).toBe('quad');
    // Nothing saved under the sky key yet, so it starts from the defaults.
    const defaults = loadViewportPrefs('bloodbound.unused.viewport.v1').layoutMode;
    expect(loadViewportPrefs(SKY_SCENE_VIEWPORT_SCOPE.storageKey).layoutMode).toBe(defaults);
  });

  it('the Level scope has no key override and is not isolated; the sky scene scope is', () => {
    expect(LEVEL_VIEWPORT_SCOPE.isolated).toBe(false);
    expect(LEVEL_VIEWPORT_SCOPE.storageKey).toBeNull();
    expect(SKY_SCENE_VIEWPORT_SCOPE.isolated).toBe(true);
    expect(SKY_SCENE_VIEWPORT_SCOPE.storageKey).not.toBe('bloodbound.editor.viewport.v2');
  });
});
