// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { SkyImageToggle } from '../editor/assets/SkyImageToggle.jsx';
import {
  isLdrSkyImagePath,
  isPanoramaAspect,
} from '../skybox/skyImage.js';
import { isSkyImageAsset } from '../assets/AssetRegistry.js';

const SRC = join(process.cwd(), 'src');
const read = (rel) => readFileSync(join(SRC, rel), 'utf8');

afterEach(async () => {
  await cleanupMounted();
});

const png = (meta = {}) => ({ id: 'tex_sky', kind: 'texture', path: 'Textures/tex_sky.png', meta });
const hdr = { id: 'tex_hdr', kind: 'texture', path: 'Environments/h.hdr', meta: { format: 'hdr' } };

describe('sky image helpers', () => {
  it('recognises PNG and JPG file names only', () => {
    expect(isLdrSkyImagePath('a/b.PNG')).toBe(true);
    expect(isLdrSkyImagePath('x.jpg')).toBe(true);
    expect(isLdrSkyImagePath('x.jpeg')).toBe(true);
    expect(isLdrSkyImagePath('x.exr')).toBe(false);
    expect(isLdrSkyImagePath('x.ktx2')).toBe(false);
  });

  it('reads the extension through runtime cache-busters (?v=) and hashes', () => {
    // The editor's texture URL carries ?v=…; a JPG there must still use the LDR loader.
    expect(isLdrSkyImagePath('/assets/textures/tex_bd06e27567f8.jpg?v=1796362104993')).toBe(true);
    expect(isLdrSkyImagePath('/assets/Environments/sky.png#frag')).toBe(true);
    expect(isLdrSkyImagePath('/assets/Environments/studio.hdr?v=12')).toBe(false);
  });

  it('accepts 2:1 panoramas within 5% and rejects everything else', () => {
    expect(isPanoramaAspect(4096, 2048)).toBe(true);
    expect(isPanoramaAspect(2048, 1050)).toBe(true);
    expect(isPanoramaAspect(1000, 1000)).toBe(false);
    expect(isPanoramaAspect(2048, 1100)).toBe(false);
    expect(isPanoramaAspect(0, 0)).toBe(false);
    expect(isPanoramaAspect(undefined, 1024)).toBe(false);
  });

  it('lists a PNG as a sky image only when it is marked, and keeps HDR/EXR', () => {
    expect(isSkyImageAsset(png())).toBe(false);
    expect(isSkyImageAsset(png({ skyImage: true }))).toBe(true);
    expect(isSkyImageAsset({ ...png({ skyImage: true }), path: 'Textures/x.ktx2' })).toBe(false);
    expect(isSkyImageAsset(hdr)).toBe(true);
    expect(isSkyImageAsset({ kind: 'material', meta: { skyImage: true }, path: 'x.png' })).toBe(false);
  });

  it('World Settings environment picker lists flagged PNG/JPG as well as HDR/EXR', () => {
    const worldSettings = read('editor/details/WorldSettings.jsx');
    expect(worldSettings).toContain('filter(isEnvironmentMapAsset)');
    expect(worldSettings).not.toContain('isSkyImageAsset');
    expect(read('editor/skybox/SkyboxWorkspace.jsx')).toContain('filter(isSkyImageAsset)');
  });

  it('World Settings import accepts PNG/JPG and flags them as environment maps', () => {
    const worldSettings = read('editor/details/WorldSettings.jsx');
    expect(worldSettings).toContain('accept=".hdr,.exr,.png,.jpg,.jpeg,');
    expect(worldSettings).toContain('image/png,image/jpeg');
    expect(worldSettings).toContain("updateTextureMeta?.(id, { environmentMap: true })");
    // importTexture resolves to the asset itself; reading `.asset.id` left the new map unselected.
    expect(worldSettings).not.toContain('result?.asset?.id');
  });

  it('loads PNG/JPG panoramas as sRGB through the shared cache', () => {
    const src = read('runtime/environmentMapCache.js');
    expect(src).toContain('new THREE.TextureLoader()');
    expect(src).toContain('isLdrSkyImagePath(lower)');
    const loader = src.slice(src.indexOf('function loadLdrPanorama'), src.indexOf('function loadEquirectTexture'));
    expect(loader).toContain('THREE.SRGBColorSpace');
    expect(loader).toContain('THREE.EquirectangularReflectionMapping');
  });
});

describe('SkyImageToggle', () => {
  it('renders nothing for HDR/EXR textures', async () => {
    const view = await mount(createElement(SkyImageToggle, {
      asset: hdr, dims: {}, updateTextureMeta: vi.fn(), notify: vi.fn(),
    }));
    expect(view.container.querySelector('input[type="checkbox"]')).toBeNull();
  });

  it('marks an unflagged PNG through updateTextureMeta', async () => {
    const updateTextureMeta = vi.fn(async () => ({}));
    const notify = vi.fn();
    const view = await mount(createElement(SkyImageToggle, {
      asset: png(), dims: { width: 2048, height: 1024 }, updateTextureMeta, notify,
    }));
    const box = view.container.querySelector('input[type="checkbox"]');
    expect(box.checked).toBe(false);
    await click(box);
    expect(updateTextureMeta).toHaveBeenCalledWith('tex_sky', { skyImage: true });
    expect(notify).toHaveBeenCalledWith('Marked as a Skybox image');
  });

  it('warns when a marked image is not 2:1 and stays quiet for a 2:1 one', async () => {
    const square = await mount(createElement(SkyImageToggle, {
      asset: png({ skyImage: true }), dims: { width: 1000, height: 1000 }, updateTextureMeta: vi.fn(), notify: vi.fn(),
    }));
    expect(square.container.textContent).toContain('Not 2:1 (1000×1000)');
    await square.unmount();

    const panorama = await mount(createElement(SkyImageToggle, {
      asset: png({ skyImage: true }), dims: { width: 4096, height: 2048 }, updateTextureMeta: vi.fn(), notify: vi.fn(),
    }));
    expect(panorama.container.textContent).not.toContain('Not 2:1');
  });
});
