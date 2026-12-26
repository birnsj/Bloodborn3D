// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanupMounted, buttonByText, click, mount, openSection, setValue } from './helpers/reactTestUtils.js';
import { panoramaCropRect } from '../skybox/skyCrop.js';

const mocks = vi.hoisted(() => ({
  importTexture: vi.fn(),
  updateTextureMeta: vi.fn(),
  crop: vi.fn(),
  registry: { assets: [] },
}));

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ levelName: 'sky-crop-test' }),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: mocks.registry,
    importTexture: mocks.importTexture,
    updateTextureMeta: mocks.updateTextureMeta,
  }),
}));

vi.mock('../editor/skybox/cropImage.js', () => ({
  cropImageUrlToPanoramaPng: (...args) => mocks.crop(...args),
}));

import { SkyCropSection } from '../editor/skybox/SkyCropSection.jsx';

describe('panorama crop rule (pure)', () => {
  it('keeps full height and trims the sides when the image is too wide', () => {
    expect(panoramaCropRect(3000, 1000)).toEqual({ x: 500, y: 0, width: 2000, height: 1000 });
  });

  it('keeps full width and trims the top and bottom by the anchor when too tall', () => {
    expect(panoramaCropRect(1000, 1000, 0)).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
    expect(panoramaCropRect(1000, 1000, 1)).toEqual({ x: 0, y: 500, width: 1000, height: 500 });
    expect(panoramaCropRect(1000, 1000, 0.5)).toEqual({ x: 0, y: 250, width: 1000, height: 500 });
  });

  it('leaves an exact 2:1 image whole, and returns null for unknown sizes', () => {
    expect(panoramaCropRect(4096, 2048)).toEqual({ x: 0, y: 0, width: 4096, height: 2048 });
    expect(panoramaCropRect(0, 100)).toBeNull();
    expect(panoramaCropRect(undefined, 100)).toBeNull();
  });

  it('always returns a 2:1 rectangle that sits inside the source', () => {
    const sizes = [[2048, 1024], [1920, 1080], [1024, 1024], [800, 1200], [5000, 1000], [333, 777]];
    for (const [w, h] of sizes) {
      for (const anchor of [0, 0.3, 1]) {
        const r = panoramaCropRect(w, h, anchor);
        expect(r.width / r.height).toBeCloseTo(2, 1);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.width).toBeLessThanOrEqual(w);
        expect(r.y + r.height).toBeLessThanOrEqual(h);
      }
    }
  });
});

describe('SkyCropSection', () => {
  beforeEach(() => {
    mocks.importTexture.mockReset();
    mocks.updateTextureMeta.mockReset();
    mocks.crop.mockReset();
    mocks.registry = {
      assets: [
        { id: 'tex_wide', kind: 'texture', name: 'Wide JPG', path: 'Textures/wide.jpg' },
        { id: 'tex_hdr', kind: 'texture', name: 'Studio HDR', path: 'Environments/studio.hdr' },
        { id: 'tex_mat', kind: 'material', name: 'Not a texture', path: 'Materials/m.png' },
      ],
    };
  });

  afterEach(async () => {
    await cleanupMounted();
  });

  it('lists only PNG and JPG textures and crops the chosen one to a saved sky image', async () => {
    mocks.crop.mockResolvedValue({ blob: new Blob(['png']), width: 2048, height: 1024 });
    mocks.importTexture.mockResolvedValue({ id: 'tex_new', name: 'Cropped sky' });
    mocks.updateTextureMeta.mockResolvedValue({});
    const onCropped = vi.fn();

    const view = await mount(createElement(SkyCropSection, { onCropped }));
    await openSection(view.container, 'Crop to 2:1');
    const select = view.container.querySelector('select');
    const options = [...select.options].map((o) => o.textContent);
    expect(options).toEqual(['Choose an image', 'Wide JPG']);

    await setValue(select, 'tex_wide');
    await setValue(view.container.querySelector('input[type="range"]'), 25);
    await click(buttonByText(view.container, 'Crop and save'));

    expect(mocks.crop).toHaveBeenCalledWith('/assets/Textures/wide.jpg', 0.25);
    expect(mocks.importTexture).toHaveBeenCalledOnce();
    const [file, options2] = mocks.importTexture.mock.calls[0];
    expect(file.type).toBe('image/png');
    expect(options2).toMatchObject({ folder: 'Environments', select: false, notify: false });
    expect(mocks.updateTextureMeta).toHaveBeenCalledWith('tex_new', { skyImage: true, derivedFrom: 'tex_wide' });
    expect(onCropped).toHaveBeenCalledWith({ id: 'tex_new', name: 'Cropped sky' });
    expect(view.container.textContent).toContain('2048×1024, 2:1');
  });

  it('does not import when the crop itself fails', async () => {
    mocks.crop.mockRejectedValue(new Error('Could not load /assets/Textures/wide.jpg'));
    const view = await mount(createElement(SkyCropSection, { onCropped: vi.fn() }));
    await openSection(view.container, 'Crop to 2:1');
    await setValue(view.container.querySelector('select'), 'tex_wide');
    await click(buttonByText(view.container, 'Crop and save'));
    expect(mocks.importTexture).not.toHaveBeenCalled();
    expect(view.container.textContent).toContain('Could not crop');
  });

  it('the scrub box and the slider set the same vertical position', async () => {
    mocks.crop.mockResolvedValue({ blob: new Blob(['png']), width: 2048, height: 1024 });
    mocks.importTexture.mockResolvedValue({ id: 'tex_new', name: 'Cropped sky' });
    mocks.updateTextureMeta.mockResolvedValue({});
    const view = await mount(createElement(SkyCropSection, { onCropped: vi.fn() }));
    await openSection(view.container, 'Crop to 2:1');
    await setValue(view.container.querySelector('select'), 'tex_wide');
    await setValue(view.container.querySelector('input[type="number"]'), 80);
    expect(view.container.querySelector('input[type="range"]').value).toBe('80');
    await click(buttonByText(view.container, 'Crop and save'));
    expect(mocks.crop).toHaveBeenCalledWith('/assets/Textures/wide.jpg', 0.8);
  });
});
