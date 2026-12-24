/**
 * Generate PBR Maps reopens from the maps already assigned on the material.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  currentPbrMapIds,
  loadCurrentPbrMaps,
  materialHasCurrentPbrMaps,
} from '../editor/materials/pbrSavedMaps.js';

function fakeImage(width, height, tag) {
  return { data: new Uint8ClampedArray(width * height * 4), width, height, tag };
}

describe('pbrSavedMaps', () => {
  it('treats assigned normal and roughness maps as the current PBR set', () => {
    expect(materialHasCurrentPbrMaps({
      normalMapId: 'tex_n',
      roughnessMapId: 'tex_r',
    })).toBe(true);
    expect(materialHasCurrentPbrMaps({ normalMapId: 'tex_n' })).toBe(false);
    expect(currentPbrMapIds({
      normalMapId: 'tex_n',
      roughnessMapId: 'tex_r',
      bumpMapId: 'tex_h',
      aoMapId: 'tex_ao',
    })).toEqual({
      normalMapId: 'tex_n',
      roughnessMapId: 'tex_r',
      heightMapId: 'tex_h',
      aoMapId: 'tex_ao',
    });
  });

  it('loads the current map pixels instead of inventing a new draft', async () => {
    const images = {
      '/n.png': fakeImage(4, 2, 'n'),
      '/r.png': fakeImage(4, 2, 'r'),
      '/h.png': fakeImage(4, 2, 'h'),
      '/ao.png': fakeImage(4, 2, 'ao'),
    };
    const loadImage = vi.fn(async (url) => images[url]);
    const maps = await loadCurrentPbrMaps(
      {
        normalMapId: 'tex_n',
        roughnessMapId: 'tex_r',
        bumpMapId: 'tex_h',
        aoMapId: 'tex_ao',
      },
      (id) => ({
        tex_n: '/n.png',
        tex_r: '/r.png',
        tex_h: '/h.png',
        tex_ao: '/ao.png',
      }[id]),
      loadImage,
    );
    expect(maps.fromSaved).toBe(true);
    expect(maps.normal.tag).toBe('n');
    expect(maps.roughness.tag).toBe('r');
    expect(maps.heightMap.tag).toBe('h');
    expect(maps.ao.tag).toBe('ao');
    expect(loadImage).toHaveBeenCalledTimes(4);
  });
});
