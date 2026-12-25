/**
 * Generate PBR Maps saves new maps in the Textures folder on the same side of
 * the content split as the material.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../editor/materials/pbrGeneration.js', () => ({
  imageDataToPngBlob: async (_image, fileName) => ({ name: fileName }),
}));

const { applyGeneratedPbrMaps, pbrTextureFolder } = await import('../editor/materials/applyPbrMaps.js');

const registry = {
  assets: [
    { id: 'mat_engine', kind: 'material', name: 'Verify Wall', folder: 'Engine Content/Materials', tags: ['verify'] },
    { id: 'mat_project', kind: 'material', name: 'Brick', folder: 'Project Content/Materials' },
  ],
};

function image() {
  return { width: 1, height: 1, data: new Uint8ClampedArray(4) };
}

async function apply(materialId, session = {}) {
  let next = 0;
  const importTexture = vi.fn(async (_file, options) => ({ id: `tex_${next += 1}`, folder: options.folder }));
  const replaceTexture = vi.fn(async (id) => ({ id }));
  const result = await applyGeneratedPbrMaps({
    baseline: { id: materialId, name: materialId, baseColorMapId: 'tex_base' },
    normalImage: image(),
    roughnessImage: image(),
    heightImage: image(),
    aoImage: image(),
    session: { tiling: {}, ao: { enabled: true }, ...session },
    importTexture,
    replaceTexture,
    saveMaterialDefinition: async (_id, payload) => payload,
    registry,
  });
  return { importTexture, replaceTexture, result };
}

describe('pbrMapFolder', () => {
  it('puts new maps for an Engine Content material in Engine Content/Textures', async () => {
    expect(pbrTextureFolder('mat_engine', registry)).toBe('Engine Content/Textures');
    const { importTexture, result } = await apply('mat_engine');
    expect(importTexture).toHaveBeenCalledTimes(4);
    for (const [, options] of importTexture.mock.calls) {
      expect(options.folder).toBe('Engine Content/Textures');
    }
    expect(result.definition.normalMapId).toBe('tex_1');
  });

  it('keeps new maps for a Project Content material in Project Content/Textures', async () => {
    expect(pbrTextureFolder('mat_project', registry)).toBe('Project Content/Textures');
    const { importTexture } = await apply('mat_project');
    expect(importTexture.mock.calls.map(([, options]) => options.folder))
      .toEqual(Array(4).fill('Project Content/Textures'));
  });

  it('replaces maps that were already generated and does not import them again', async () => {
    const { importTexture, replaceTexture } = await apply('mat_engine', {
      generatedNormalMapId: 'tex_old_n',
      generatedRoughnessMapId: 'tex_old_r',
    });
    expect(replaceTexture.mock.calls.map(([id]) => id)).toEqual(['tex_old_n', 'tex_old_r']);
    expect(importTexture).toHaveBeenCalledTimes(2);
    for (const [, options] of importTexture.mock.calls) {
      expect(options.folder).toBe('Engine Content/Textures');
    }
  });
});
