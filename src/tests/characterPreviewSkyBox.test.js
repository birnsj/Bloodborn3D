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

vi.mock('../editor/assets/hdrThumbnail.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    peekHdrThumbnail: () => null,
    loadHdrThumbnail: vi.fn(async (url) => (
      actual.isHdrThumbnailUrl(url) ? 'data:image/png;base64,skypreview' : null
    )),
  };
});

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
    document.body.querySelectorAll('.bb-asset-select__menu').forEach((el) => el.remove());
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
    expect(container.querySelector('.bb-skybox-controls .bb-toolbar-field > span')?.textContent).toBe('Sky');
    expect(container.querySelector('.bb-skybox-controls')?.textContent).not.toContain('Rotate');
    expect(container.querySelector('.bb-skybox-controls input[type="range"]')?.getAttribute('aria-label'))
      .toBe('Sky Box rotation');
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

  it('shows the actual sky in the open list: HDR image, painted image, and flat colour', async () => {
    setPreviewSkyLibrary([
      { id: 'sky_studio_hdr', name: 'Studio HDR', imageAssetId: 'tex_hdr', backgroundColor: '#3a3f48' },
      { id: 'sky_stormy_dusk', name: 'Stormy Dusk', imageAssetId: 'tex_dusk', backgroundColor: '#c47a4a' },
      { id: 'sky_day', name: 'Day', imageAssetId: null, backgroundColor: '#9fc4e6' },
    ], (id) => {
      if (id === 'tex_hdr') return '/assets/studio.hdr';
      if (id === 'tex_dusk') return '/assets/stormy-dusk.jpg';
      return null;
    });
    render({
      sky: DEFAULT_PREVIEW_SKY,
      skyRotation: 0,
      onSkyChange: vi.fn(),
    });

    const trigger = container.querySelector('.bb-skybox-controls .bb-asset-select__trigger');
    await act(async () => {
      trigger.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const menu = document.body.querySelector('.bb-asset-select__menu');
    expect(menu).toBeTruthy();
    const options = [...menu.querySelectorAll('[role="option"]')];
    const studio = options.find((opt) => opt.textContent.includes('Studio HDR'));
    const dusk = options.find((opt) => opt.textContent.includes('Stormy Dusk'));
    const day = options.find((opt) => opt.textContent.includes('Day'));
    expect(studio?.querySelector('.bb-asset-thumb--image')).toBeTruthy();
    expect(studio?.querySelector('.bb-asset-thumb--skybox')).toBeNull();
    expect(dusk?.querySelector('img')?.getAttribute('src')).toBe('/assets/stormy-dusk.jpg');
    expect(day?.querySelector('.bb-asset-thumb--swatch')).toBeTruthy();
    expect(day?.querySelector('.bb-asset-thumb--skybox')).toBeNull();
  });
});
