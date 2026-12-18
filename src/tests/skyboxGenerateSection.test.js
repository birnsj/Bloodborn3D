// @vitest-environment jsdom
/**
 * Generate-sky is a paid OpenAI request. The contract: nothing is sent until the user has
 * (1) estimated, (2) approved that estimate, (3) pressed Generate; any change to the request
 * clears the approval; one approval buys exactly one request. These tests mount the real
 * section and drive it with real clicks against a stubbed client.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { generatedSkyFileName, pngBase64ToFile } from '../editor/skybox/generatedSkyFile.js';

const estimateOpenAiImage = vi.fn();
const generateOpenAiImage = vi.fn();
const importTexture = vi.fn();
const updateTextureMeta = vi.fn();

vi.mock('../io/openaiClient.js', () => ({
  estimateOpenAiImage: (...a) => estimateOpenAiImage(...a),
  generateOpenAiImage: (...a) => generateOpenAiImage(...a),
}));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ importTexture, updateTextureMeta }),
}));
// The real Collapsible hides its body while closed; this test is about the spend gate.
vi.mock('../ui/Collapsible.jsx', () => ({
  Collapsible: ({ children }) => h('div', null, children),
}));

const { GenerateSkySection } = await import('../editor/skybox/GenerateSkySection.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const onGenerated = vi.fn();

const button = (text) => [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const flush = () => act(async () => { await Promise.resolve(); });

async function type(textarea, value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function click(el) {
  await act(async () => { el.click(); });
  await flush();
}

beforeEach(async () => {
  estimateOpenAiImage.mockReset().mockResolvedValue({
    estimateId: 'est-1', size: '2048x1024', estimatedUsdLabel: '$0.06',
  });
  generateOpenAiImage.mockReset().mockResolvedValue({
    pngBase64: Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64'), width: 2048, height: 1024,
  });
  importTexture.mockReset().mockResolvedValue({ id: 'tex_new', name: 'Generated sky' });
  updateTextureMeta.mockReset().mockResolvedValue(undefined);
  onGenerated.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(h(GenerateSkySection, { onGenerated })); });
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
});

describe('generate sky: spend gate', () => {
  it('starts with every paid step disabled and sends nothing', () => {
    expect(button('Estimate').disabled).toBe(true); // empty prompt
    expect(button('Approve cost').disabled).toBe(true);
    expect(button('Generate sky').disabled).toBe(true);
    expect(estimateOpenAiImage).not.toHaveBeenCalled();
    expect(generateOpenAiImage).not.toHaveBeenCalled();
  });

  it('estimating enables Approve only; Generate stays disabled until the cost is approved', async () => {
    await type(container.querySelector('textarea'), 'stormy dusk over the sea');
    await click(button('Estimate'));
    expect(estimateOpenAiImage).toHaveBeenCalledWith({ prompt: 'stormy dusk over the sea', size: '2048x1024' });
    expect(button('Approve cost').disabled).toBe(false);
    expect(button('Generate sky').disabled).toBe(true);
    await click(button('Generate sky')); // disabled button: must be inert
    expect(generateOpenAiImage).not.toHaveBeenCalled();
    await click(button('Approve cost'));
    expect(button('Generate sky').disabled).toBe(false);
    expect(generateOpenAiImage).not.toHaveBeenCalled();
  });

  it('changing the prompt or size clears the estimate and approval', async () => {
    await type(container.querySelector('textarea'), 'sky one');
    await click(button('Estimate'));
    await click(button('Approve cost'));
    expect(button('Generate sky').disabled).toBe(false);
    await type(container.querySelector('textarea'), 'sky two');
    expect(button('Generate sky').disabled).toBe(true);
    expect(button('Approve cost').disabled).toBe(true);

    await click(button('Estimate'));
    await click(button('Approve cost'));
    expect(button('Generate sky').disabled).toBe(false);
    const select = container.querySelector('select');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, '2560x1280');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(button('Generate sky').disabled).toBe(true);
    expect(generateOpenAiImage).not.toHaveBeenCalled();
  });

  it('an approved estimate buys exactly one request, saved into Environments as a sky image', async () => {
    await type(container.querySelector('textarea'), 'clear dawn');
    await click(button('Estimate'));
    await click(button('Approve cost'));
    await click(button('Generate sky'));
    expect(generateOpenAiImage).toHaveBeenCalledTimes(1);
    expect(generateOpenAiImage).toHaveBeenCalledWith({ estimateId: 'est-1' });
    // Spent: approval is gone, a second click cannot bill again.
    expect(button('Generate sky').disabled).toBe(true);
    await click(button('Generate sky'));
    expect(generateOpenAiImage).toHaveBeenCalledTimes(1);

    expect(importTexture).toHaveBeenCalledTimes(1);
    const [file, opts] = importTexture.mock.calls[0];
    expect(file.type).toBe('image/png');
    expect(opts).toMatchObject({ folder: 'Environments', select: false, notify: false });
    expect(updateTextureMeta).toHaveBeenCalledWith('tex_new', { skyImage: true });
    expect(onGenerated).toHaveBeenCalledWith({ id: 'tex_new', name: 'Generated sky' });
  });

  it('a failed estimate leaves Generate disabled and reports the error', async () => {
    estimateOpenAiImage.mockRejectedValueOnce(new Error('no key'));
    await type(container.querySelector('textarea'), 'x');
    await click(button('Estimate'));
    expect(button('Approve cost').disabled).toBe(true);
    expect(button('Generate sky').disabled).toBe(true);
    expect(container.textContent).toContain('Could not estimate: no key');
  });

  it('a provider failure after approval spends the approval (must estimate again) and saves nothing', async () => {
    generateOpenAiImage.mockRejectedValueOnce(new Error('provider down'));
    await type(container.querySelector('textarea'), 'x');
    await click(button('Estimate'));
    await click(button('Approve cost'));
    await click(button('Generate sky'));
    expect(container.textContent).toContain('Not generated: provider down');
    expect(importTexture).not.toHaveBeenCalled();
    expect(button('Generate sky').disabled).toBe(true);
    expect(button('Approve cost').disabled).toBe(true);
  });
});

describe('generated sky file', () => {
  it('turns the base64 PNG into a PNG File with a safe name', async () => {
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const file = pngBase64ToFile(bytes.toString('base64'), 'Generated sky test');
    expect(file.name).toBe('Generated sky test.png');
    expect(file.type).toBe('image/png');
    expect(file.size).toBe(bytes.length);
    expect(Buffer.from(await file.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it('names generated skies with a timestamp that has no colons', () => {
    const name = generatedSkyFileName(new Date('2026-12-04T07:08:09Z'));
    expect(name).toBe('Generated sky 2026-12-04-07-08-09');
    expect(name).not.toMatch(/[:]/);
  });
});
