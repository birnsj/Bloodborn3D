import { beforeEach, describe, expect, it, vi } from 'vitest';

const openArtSendPictureAsReference = vi.fn(async () => {});
vi.mock('../editor/openart/openArtImageEdit.js', () => ({
  openArtSendPictureAsReference: (...args) => openArtSendPictureAsReference(...args),
}));

vi.mock('../io/assetFileApi.js', () => ({
  publicAssetUrl: (p) => `/assets/${p}`,
}));

import { __testResetAiAssetsUi, getAiAssetsUiState } from '../editor/aiAssets/aiAssetsUiStore.js';
import { sendSkyCloudImageToOpenArt, TRANSPARENT_CLOUDS_TEMPLATE_ID } from '../editor/skybox/skyCloudOpenArt.js';

describe('Sky Works cloud Send to OpenArt', () => {
  beforeEach(() => {
    openArtSendPictureAsReference.mockClear();
    __testResetAiAssetsUi();
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      blob: async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
    })));
  });

  it('stages the cloud image, selects Transparent Clouds, and does not generate', async () => {
    await sendSkyCloudImageToOpenArt({
      id: 'tex_sky_clouds',
      name: 'Sky Clouds',
      path: 'Engine Content/Textures/tex_sky_clouds.png',
    });
    expect(getAiAssetsUiState().selectedPromptTemplateId).toBe(TRANSPARENT_CLOUDS_TEMPLATE_ID);
    expect(openArtSendPictureAsReference).toHaveBeenCalledTimes(1);
    const [file, prompt] = openArtSendPictureAsReference.mock.calls[0];
    expect(file).toBeInstanceOf(File);
    expect(prompt.toLowerCase()).toMatch(/transparent/);
    expect(prompt.toLowerCase()).toMatch(/cloud/);
  });
});
