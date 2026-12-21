// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { PreviewSkyOverlay } from '../editor/materials/PreviewSkyOverlay.jsx';
import {
  DEFAULT_PREVIEW_SKY,
  resolveSkyBoxSelectValue,
} from '../editor/materials/previewDisplayOptions.js';
import {
  getPreviewSkyPrefs,
  resetPreviewSkyPrefsForTests,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../editor/materials/previewSkyPrefs.js';
import { setPreviewSkyLibrary } from '../runtime/previewSky.js';

describe('Characters / Animation preview Sky Box overlay', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    setPreviewSkyLibrary([]);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    setPreviewSkyLibrary([]);
  });

  function render(props) {
    act(() => {
      root.render(createElement(PreviewSkyOverlay, props));
    });
  }

  it('reports the chosen sky and rotation to the host (preview state lives in the host)', () => {
    const onSkyChange = vi.fn();
    const onSkyRotationChange = vi.fn();
    render({
      sky: DEFAULT_PREVIEW_SKY,
      skyRotation: 0,
      onSkyChange,
      onSkyRotationChange,
    });

    expect(container.querySelector('.bb-material-preview-toolbar--start')).toBeTruthy();
    expect(container.querySelector('.bb-skybox-controls .bb-toolbar-field')).toBeTruthy();
    expect(container.querySelector('.bb-skybox-controls .bb-select--sky')).toBeTruthy();
    expect(container.querySelector('.bb-skybox-controls .bb-toolbar-slider')).toBeTruthy();
    const select = container.querySelector('.bb-skybox-controls select');
    // No-sky sentinel is labeled None (not Studio — that name is Studio HDR).
    expect([...select.options].some((o) => o.value === DEFAULT_PREVIEW_SKY && o.textContent === 'None')).toBe(true);
    expect(select.value).toBe(DEFAULT_PREVIEW_SKY);
    expect(select.selectedOptions[0]?.textContent).toBe('None');

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'sunset');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onSkyChange).toHaveBeenCalledWith('sunset');

    const range = container.querySelector('.bb-skybox-controls input[type="range"]');
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(range, '90');
      range.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onSkyRotationChange).toHaveBeenCalledWith(90);
  });

  it('keeps None selected when the project library publishes (Stormy Dusk must not steal the label)', () => {
    const skies = [
      { id: 'sky_studio_hdr', name: 'Studio HDR' },
      { id: 'sky_stormy_dusk', name: 'Stormy Dusk' },
    ];
    setPreviewSkyLibrary(skies);
    render({
      sky: 'studio', // legacy sentinel
      skyRotation: 0,
      onSkyChange: vi.fn(),
    });
    const select = container.querySelector('.bb-skybox-controls select');
    expect(select.value).toBe(DEFAULT_PREVIEW_SKY);
    expect(select.selectedOptions[0]?.textContent).toBe('None');
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'None',
      'Studio HDR',
      'Stormy Dusk',
    ]);
  });

  it('resolveSkyBoxSelectValue never maps None/studio onto Stormy Dusk', () => {
    const skies = [
      { id: 'sky_studio_hdr', label: 'Studio HDR' },
      { id: 'sky_stormy_dusk', label: 'Stormy Dusk' },
      { id: 'sky_day', label: 'Day' },
    ];
    expect(resolveSkyBoxSelectValue('none', skies)).toBe('none');
    expect(resolveSkyBoxSelectValue('studio', skies)).toBe('none');
    expect(resolveSkyBoxSelectValue('', skies)).toBe('none');
    expect(resolveSkyBoxSelectValue('sky_stormy_dusk', skies)).toBe('sky_stormy_dusk');
    expect(resolveSkyBoxSelectValue('day', skies)).toBe('sky_day');
  });

  it('keeps a chosen project sky selected after change (prefs-backed, like Characters)', () => {
    resetPreviewSkyPrefsForTests();
    setPreviewSkyLibrary([
      { id: 'sky_studio_hdr', name: 'Studio HDR' },
      { id: 'sky_stormy_dusk', name: 'Stormy Dusk' },
    ]);

    function Host() {
      const prefs = useSyncExternalStore(subscribePreviewSkyPrefs, getPreviewSkyPrefs);
      return createElement(PreviewSkyOverlay, {
        sky: prefs.sky,
        skyRotation: prefs.skyRotation,
        onSkyChange: (sky) => setPreviewSkyPrefs({ sky }),
        onSkyRotationChange: (skyRotation) => setPreviewSkyPrefs({ skyRotation }),
      });
    }

    act(() => {
      root.render(createElement(Host));
    });
    const select = container.querySelector('.bb-skybox-controls select');
    expect(select.value).toBe(DEFAULT_PREVIEW_SKY);

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'sky_stormy_dusk');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(getPreviewSkyPrefs().sky).toBe('sky_stormy_dusk');
    expect(container.querySelector('.bb-skybox-controls select').value).toBe('sky_stormy_dusk');
    expect(container.querySelector('.bb-skybox-controls select').selectedOptions[0]?.textContent).toBe('Stormy Dusk');
    resetPreviewSkyPrefsForTests();
  });
});
