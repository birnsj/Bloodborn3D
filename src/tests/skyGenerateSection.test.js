// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import {
  buttonByText,
  cleanupMounted,
  click,
  fieldControl,
  mount,
  openSection,
  setValue,
} from './helpers/reactTestUtils.js';

const mocks = vi.hoisted(() => ({
  importTexture: vi.fn(),
  updateTextureMeta: vi.fn(),
  estimateOpenAiSky: vi.fn(),
  generateOpenAiSky: vi.fn(),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    importTexture: mocks.importTexture,
    updateTextureMeta: mocks.updateTextureMeta,
  }),
}));

vi.mock('../io/openaiClient.js', () => ({
  estimateOpenAiSky: (...args) => mocks.estimateOpenAiSky(...args),
  generateOpenAiSky: (...args) => mocks.generateOpenAiSky(...args),
}));

import { SkyGenerateSection } from '../editor/skybox/SkyGenerateSection.jsx';

const ESTIMATE = {
  ok: true,
  estimateId: 'est-1',
  width: 2048,
  height: 1024,
  quality: 'medium',
  estimatedUsdLabel: '~$0.106',
  estimateBasis: 'Scaled from the documented 1024×1024 price by pixel count. Not a quote.',
};

describe('SkyGenerateSection', () => {
  beforeEach(() => {
    mocks.importTexture.mockReset();
    mocks.updateTextureMeta.mockReset();
    mocks.estimateOpenAiSky.mockReset();
    mocks.generateOpenAiSky.mockReset();
  });

  afterEach(async () => {
    await cleanupMounted();
  });

  it('estimates first, then spends exactly that estimate and saves the sky image', async () => {
    mocks.estimateOpenAiSky.mockResolvedValue(ESTIMATE);
    mocks.generateOpenAiSky.mockResolvedValue({
      ok: true,
      width: 2048,
      height: 1024,
      imageBase64: btoa('fake-png'),
    });
    const asset = { id: 'tex_new', name: 'Generated sky' };
    mocks.importTexture.mockResolvedValue(asset);
    mocks.updateTextureMeta.mockResolvedValue({});
    const onGenerated = vi.fn();

    const view = await mount(createElement(SkyGenerateSection, { onGenerated }));
    await openSection(view.container, 'Generate sky');

    const approve = () => buttonByText(view.container, 'Approve and generate');
    expect(approve().disabled).toBe(true);

    await setValue(fieldControl(view.container, 'Prompt', 'textarea'), 'dusk over a dry plain');
    await click(buttonByText(view.container, 'Estimate'));
    expect(mocks.estimateOpenAiSky).toHaveBeenCalledWith({
      prompt: 'dusk over a dry plain',
      sizeId: '2048x1024',
      quality: 'medium',
    });
    expect(view.container.textContent).toContain('estimated ~$0.106');
    expect(approve().disabled).toBe(false);

    // Changing the quality makes the estimate stale, so approval is blocked again.
    await setValue(fieldControl(view.container, 'Quality', 'select'), 'high');
    expect(approve().disabled).toBe(true);

    await setValue(fieldControl(view.container, 'Quality', 'select'), 'medium');
    mocks.estimateOpenAiSky.mockResolvedValueOnce({ ...ESTIMATE, estimateId: 'est-2' });
    await click(buttonByText(view.container, 'Estimate'));
    await click(approve());

    expect(mocks.generateOpenAiSky).toHaveBeenCalledWith({ estimateId: 'est-2', confirmSpend: true });
    expect(mocks.importTexture).toHaveBeenCalledOnce();
    const [file, options] = mocks.importTexture.mock.calls[0];
    expect(file.name).toMatch(/^Generated sky .+\.png$/);
    expect(file.type).toBe('image/png');
    expect(options).toMatchObject({ folder: 'Environments', select: false, notify: false });
    expect(mocks.updateTextureMeta).toHaveBeenCalledWith('tex_new', { skyImage: true });
    expect(onGenerated).toHaveBeenCalledWith(asset);
    expect(view.container.textContent).toContain('2048×1024');
  });

  it('shows the server reason and does not import when the image is rejected', async () => {
    mocks.estimateOpenAiSky.mockResolvedValue(ESTIMATE);
    mocks.generateOpenAiSky.mockRejectedValue(Object.assign(
      new Error('Not saved: the model returned 1024×1024, not 2:1.'),
      { code: 'NOT_PANORAMA' },
    ));
    const onGenerated = vi.fn();

    const view = await mount(createElement(SkyGenerateSection, { onGenerated }));
    await openSection(view.container, 'Generate sky');
    await setValue(fieldControl(view.container, 'Prompt', 'textarea'), 'clear sky');
    await click(buttonByText(view.container, 'Estimate'));
    await click(buttonByText(view.container, 'Approve and generate'));

    expect(view.container.textContent).toContain('not 2:1');
    expect(mocks.importTexture).not.toHaveBeenCalled();
    expect(onGenerated).not.toHaveBeenCalled();
    expect(buttonByText(view.container, 'Approve and generate').disabled).toBe(true);
  });
});
