// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_PREVIEW_SKY } from '../editor/materials/previewDisplayOptions.js';
import {
  appliedPreviewSky,
  getPreviewSkyPrefs,
  rehydratePreviewSkyPrefsForTests,
  resetPreviewSkyPrefsForTests,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../editor/materials/previewSkyPrefs.js';

const read = (rel) => readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

describe('previewSkyPrefs (shared Sky Box across preview editors)', () => {
  beforeEach(() => {
    resetPreviewSkyPrefsForTests();
  });

  afterEach(() => {
    resetPreviewSkyPrefsForTests();
  });

  it('starts with Sky off and no sky', () => {
    expect(getPreviewSkyPrefs()).toEqual({
      sky: DEFAULT_PREVIEW_SKY,
      skyOn: false,
      skyRotation: 0,
    });
    expect(appliedPreviewSky(getPreviewSkyPrefs())).toBe('none');
  });

  it('keeps the last sky when Sky is turned off, and shows it again when turned on', () => {
    setPreviewSkyPrefs({ sky: 'sky_ph_dusk', skyRotation: 45 });
    expect(getPreviewSkyPrefs()).toEqual({
      sky: 'sky_ph_dusk',
      skyOn: true,
      skyRotation: 45,
    });
    expect(appliedPreviewSky(getPreviewSkyPrefs())).toBe('sky_ph_dusk');

    setPreviewSkyPrefs({ skyOn: false });
    expect(getPreviewSkyPrefs().sky).toBe('sky_ph_dusk');
    expect(getPreviewSkyPrefs().skyOn).toBe(false);
    expect(appliedPreviewSky(getPreviewSkyPrefs())).toBe('none');

    setPreviewSkyPrefs({ sky: 'none' });
    expect(getPreviewSkyPrefs().sky).toBe('sky_ph_dusk');
    expect(appliedPreviewSky(getPreviewSkyPrefs())).toBe('none');

    setPreviewSkyPrefs({ skyOn: true });
    expect(appliedPreviewSky(getPreviewSkyPrefs())).toBe('sky_ph_dusk');

    const raw = localStorage.getItem('bloodbound.editor.previewSky.v3');
    expect(JSON.parse(raw).sky).toBe('sky_ph_dusk');
    expect(JSON.parse(raw).skyOn).toBe(true);
  });

  it('treats legacy studio sentinel as None and ignores Stormy Dusk left in v2 storage', () => {
    localStorage.setItem(
      'bloodbound.editor.previewSky.v2',
      JSON.stringify({ sky: 'sky_stormy_dusk', skyRotation: 15 }),
    );
    localStorage.removeItem('bloodbound.editor.previewSky.v3');
    rehydratePreviewSkyPrefsForTests();
    expect(getPreviewSkyPrefs()).toEqual({ sky: 'none', skyOn: false, skyRotation: 0 });
    expect(localStorage.getItem('bloodbound.editor.previewSky.v2')).toBeNull();

    setPreviewSkyPrefs({ sky: 'studio', skyRotation: 10 });
    expect(getPreviewSkyPrefs()).toEqual({ sky: 'none', skyOn: false, skyRotation: 10 });
  });

  it('notifies subscribers when the choice changes', () => {
    const seen = [];
    const stop = subscribePreviewSkyPrefs((s) => seen.push(s.sky));
    setPreviewSkyPrefs({ sky: 'sky_studio_hdr' });
    setPreviewSkyPrefs({ sky: 'sky_studio_hdr' }); // no-op
    stop();
    expect(seen).toEqual(['sky_studio_hdr']);
  });

  it('Characters, Animation, Material, and Particle editors share the remembered Sky Box', () => {
    for (const rel of [
      'editor/characters/CharactersWorkspace.jsx',
      'editor/animation/AnimationWorkspace.jsx',
      'editor/materials/MaterialEditorDockPanel.jsx',
      'editor/particles/ParticleEditorDockPanel.jsx',
    ]) {
      const src = read(rel);
      expect(src).toContain('subscribePreviewSkyPrefs');
      expect(src).toContain('setPreviewSkyPrefs');
      expect(src).toContain('appliedPreviewSky');
      expect(src).not.toContain('STUDIO_HDR_PREVIEW_SKY');
    }
  });
});
