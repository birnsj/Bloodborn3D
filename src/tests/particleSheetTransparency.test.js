import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __testResetAiAssetsUi, setSelectedPromptTemplateId } from '../editor/aiAssets/aiAssetsUiStore.js';
import {
  __testSetOpenArtUiState,
  getOpenArtUiState,
  openArtGenerate,
  openArtImportTexture,
  openArtResetSession,
} from '../editor/openart/openArtUiStore.js';
import { replaceTextureFile } from '../io/assetFileApi.js';
import { knockOutParticleSheetBackground } from '../particles/particleSheetTransparency.js';

vi.mock('../io/assetFileApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  replaceTextureFile: vi.fn(async () => ({})),
}));
// No network and no paid generation: every provider call is faked.
vi.mock('../io/openArtClient.js', async (importOriginal) => ({
  ...(await importOriginal()),
  approveOpenArtGeneration: vi.fn(async () => ({ jobId: 'job_1' })),
  waitOpenArtJob: vi.fn(async () => ({ job: { status: 'completed' } })),
  downloadOpenArtJob: vi.fn(async () => ({ staging: { stagingId: 'stg_1' } })),
  fetchOpenArtStatus: vi.fn(async () => ({ ok: true })),
  importOpenArtStaging: vi.fn(async () => ({ texture: { id: 'tex_1', path: 'Textures/sky.png' } })),
}));

function fill(width, height, rgba) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    out.set(rgba, i * 4);
  }
  return out;
}

function pixel(rgba, width, x, y) {
  const o = (y * width + x) * 4;
  return [rgba[o], rgba[o + 1], rgba[o + 2], rgba[o + 3]];
}

describe('particle sheet transparency', () => {
  it('knocks out a black plate and keeps a bright centre', () => {
    const width = 8;
    const height = 8;
    const rgba = fill(width, height, [0, 0, 0, 255]);
    rgba.set([255, 120, 20, 255], ((3 * width) + 3) * 4);
    rgba.set([255, 120, 20, 255], ((3 * width) + 4) * 4);
    rgba.set([255, 120, 20, 255], ((4 * width) + 3) * 4);
    rgba.set([255, 120, 20, 255], ((4 * width) + 4) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(knocked.changed).toBe(true);
    expect(pixel(knocked.rgba, width, 0, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 3, 3)).toEqual([255, 120, 20, 255]);
    expect(pixel(knocked.rgba, width, 7, 7)[3]).toBe(0);
  });

  it('knocks out a white plate and keeps coloured art', () => {
    const width = 6;
    const height = 6;
    const rgba = fill(width, height, [255, 255, 255, 255]);
    rgba.set([20, 180, 40, 255], ((2 * width) + 2) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(pixel(knocked.rgba, width, 0, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 2, 2)).toEqual([20, 180, 40, 255]);
  });

  it('keeps interior dark art that does not touch the plate', () => {
    const width = 8;
    const height = 8;
    const rgba = fill(width, height, [8, 8, 8, 255]);
    for (let y = 2; y <= 5; y += 1) {
      for (let x = 2; x <= 5; x += 1) {
        rgba.set([180, 180, 180, 255], ((y * width) + x) * 4);
      }
    }
    rgba.set([18, 18, 18, 255], ((3 * width) + 3) * 4);
    rgba.set([18, 18, 18, 255], ((3 * width) + 4) * 4);
    rgba.set([18, 18, 18, 255], ((4 * width) + 3) * 4);
    rgba.set([18, 18, 18, 255], ((4 * width) + 4) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(pixel(knocked.rgba, width, 0, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 3, 3)[3]).toBe(255);
    expect(pixel(knocked.rgba, width, 2, 2)[3]).toBe(255);
  });

  it('still knocks out a remaining plate when some pixels are already transparent', () => {
    const rgba = fill(4, 4, [0, 0, 0, 255]);
    rgba[3] = 0;
    const knocked = knockOutParticleSheetBackground(rgba, 4, 4);
    expect(knocked.changed).toBe(true);
    expect(knocked.rgba[3]).toBe(0);
    expect(knocked.rgba[7]).toBe(0);
  });

  it('knocks out a painted checkerboard and keeps coloured fire', () => {
    const width = 8;
    const height = 8;
    const rgba = fill(width, height, [40, 40, 40, 255]);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const light = ((x >> 1) + (y >> 1)) % 2 === 0;
        rgba.set(light ? [180, 180, 180, 255] : [40, 40, 40, 255], ((y * width) + x) * 4);
      }
    }
    rgba.set([40, 180, 255, 255], ((3 * width) + 3) * 4);
    rgba.set([40, 180, 255, 255], ((3 * width) + 4) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(knocked.changed).toBe(true);
    expect(pixel(knocked.rgba, width, 0, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 1, 0)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 3, 3)).toEqual([40, 180, 255, 255]);
  });

  it('knocks out blue-tinted checker leftovers and keeps bright fire', () => {
    const width = 8;
    const height = 8;
    const rgba = fill(width, height, [90, 90, 90, 255]);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const light = ((x >> 1) + (y >> 1)) % 2 === 0;
        rgba.set(light ? [142, 142, 142, 255] : [90, 90, 90, 255], ((y * width) + x) * 4);
      }
    }
    rgba.set([106, 148, 198, 255], ((2 * width) + 2) * 4);
    rgba.set([40, 180, 255, 255], ((3 * width) + 3) * 4);
    rgba.set([76, 218, 254, 255], ((4 * width) + 4) * 4);
    const knocked = knockOutParticleSheetBackground(rgba, width, height);
    expect(knocked.changed).toBe(true);
    expect(pixel(knocked.rgba, width, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(pixel(knocked.rgba, width, 2, 2)[3]).toBe(0);
    expect(pixel(knocked.rgba, width, 3, 3)).toEqual([40, 180, 255, 255]);
    expect(pixel(knocked.rgba, width, 4, 4)).toEqual([76, 218, 254, 255]);
  });
});

describe('transparent cloud import clean-up', () => {
  let picture;

  /** 16×16 plate with a cloud block that reaches the left edge. */
  const clouds = (plate) => {
    const rgba = fill(16, 16, plate);
    for (let y = 4; y < 12; y += 1) {
      for (let x = 0; x < 10; x += 1) rgba.set([250, 250, 250, 255], ((y * 16) + x) * 4);
    }
    return rgba;
  };

  beforeEach(() => {
    picture = clouds([20, 60, 160, 255]);
    openArtResetSession();
    __testResetAiAssetsUi();
    vi.mocked(replaceTextureFile).mockClear();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    vi.stubGlobal('createImageBitmap', async () => ({ width: 16, height: 16 }));
    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({
          drawImage: () => {},
          putImageData: () => {},
          getImageData: () => ({ data: new Uint8ClampedArray(picture) }),
        }),
        toBlob: (done) => done(new Blob(['png'])),
      }),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  const importStaged = (staging = { stagingId: 'stg_1' }) => {
    __testSetOpenArtUiState({ staging });
    return openArtImportTexture();
  };

  it('removes an opaque plate from a cloud picture', async () => {
    setSelectedPromptTemplateId('transparent_clouds');
    await importStaged();
    expect(replaceTextureFile).toHaveBeenCalledWith('tex_1', expect.any(Blob));
  });

  it('leaves a picture that is already transparent', async () => {
    picture = clouds([0, 0, 0, 0]);
    setSelectedPromptTemplateId('transparent_clouds');
    await importStaged();
    expect(replaceTextureFile).not.toHaveBeenCalled();
  });

  it('goes by the template the picture was generated with, not the one selected at import', async () => {
    const generate = async (templateId) => {
      setSelectedPromptTemplateId(templateId);
      __testSetOpenArtUiState({ estimate: { estimateId: 'est_1' } });
      await openArtGenerate({ confirmSpend: true });
    };
    await generate('environment_concept');
    setSelectedPromptTemplateId('transparent_clouds');
    await openArtImportTexture();
    expect(replaceTextureFile).not.toHaveBeenCalled();

    await generate('transparent_clouds');
    setSelectedPromptTemplateId('environment_concept');
    await openArtImportTexture();
    expect(replaceTextureFile).toHaveBeenCalledTimes(1);
  });

  it('still reports the import when the clean-up fails', async () => {
    setSelectedPromptTemplateId('transparent_clouds');
    vi.mocked(replaceTextureFile).mockRejectedValueOnce(new Error('disk full'));
    const result = await importStaged();
    expect(result).toMatchObject({ texture: { id: 'tex_1' }, cleanupError: 'disk full' });
    expect(getOpenArtUiState()).toMatchObject({ busy: false, error: null, imported: { kind: 'texture' } });
  });
});
