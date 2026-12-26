/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEASURE_TEXTURES } from '../materials/modularGridSpec.js';
import {
  getMeasurePreviewCanvas,
  getMeasureThumbUrl,
  loadMeasurePreviewMaps,
  measureMenuOptions,
  measureTextureUrl,
  resetMeasurePreviewMaps,
} from '../editor/modularPieces/measurePreviewMaps.js';

afterEach(() => {
  resetMeasurePreviewMaps();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubCanvas() {
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag) => {
    if (tag !== 'canvas') return create(tag);
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage() {} }),
      toDataURL: () => 'data:image/png;base64,thumb',
    };
    return canvas;
  });
}

describe('modular piece saved preview maps', () => {
  it('points each choice at the saved Engine Content PNG', () => {
    expect(measureTextureUrl(MEASURE_TEXTURES[0]))
      .toBe('/assets/Engine%20Content/Modular%20Pieces/Textures/tex_measure_128.png');
    expect(measureMenuOptions().map((option) => option.value))
      .toEqual(['solid', '128', '256', '512', '1024', '2048', '4096', '1m']);
  });

  it('loads each saved map and keeps only a small preview copy', async () => {
    stubCanvas();
    const closed = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => ({
      ok: true,
      blob: async () => ({ url }),
    })));
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({
      width: 4096,
      height: 4096,
      close: () => closed.push(true),
    })));

    await loadMeasurePreviewMaps();

    expect(fetch).toHaveBeenCalledTimes(7);
    expect(closed).toHaveLength(7);
    expect(getMeasurePreviewCanvas('2048')?.width).toBe(512);
    expect(getMeasureThumbUrl('128')).toBe('data:image/png;base64,thumb');
    expect(measureMenuOptions().find((option) => option.value === '4096')?.thumb)
      .toBe('data:image/png;base64,thumb');
    expect(measureMenuOptions().find((option) => option.value === 'solid')?.thumb).toBeNull();
  });
});
