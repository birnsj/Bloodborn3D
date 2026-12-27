// @vitest-environment jsdom
/**
 * Image Works saves and "unsaved" state: an unedited picture can be copied, Apply to Result needs
 * an edit, a saved copy is no longer unsaved, and a send in progress does not ask about the picture.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';

const importTexture = vi.hoisted(() => vi.fn(async () => ({ id: 'tex_new' })));
const importArt = vi.hoisted(() => vi.fn(async () => ({ itemId: 'art_new' })));
const sendToOpenArt = vi.hoisted(() => vi.fn());

// The number sliders key their lock/undo memory by level name.
vi.mock('../editor/EditorContext.jsx', () => ({ useEditor: () => ({ levelName: 'test' }) }));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    importTexture, updateTextureMeta: vi.fn(), notify: vi.fn(), registry: { assets: [] },
  }),
}));
vi.mock('../editor/projectArt/projectArtStore.js', () => ({
  projectArtImportImage: (...a) => importArt(...a),
  projectArtUpdateItem: vi.fn(),
}));
vi.mock('../editor/imageEdit/imageEditRender.js', () => {
  const picture = () => ({ width: 64, height: 32 });
  return {
    loadImage: async () => ({ naturalWidth: 64, naturalHeight: 32 }),
    orientImage: picture,
    renderFromOriented: picture,
    shrinkCanvas: picture,
    resizeImage: picture,
    canvasToFile: async () => new File(['x'], 'edited.png', { type: 'image/png' }),
  };
});
vi.mock('../editor/imageEdit/ImageEditPromptSection.jsx', () => ({ ImageEditPromptSection: () => null }));
vi.mock('../editor/imageEdit/ImageEditUpscaleSection.jsx', () => ({ ImageEditUpscaleSection: () => null }));
vi.mock('../editor/canvas/useSendToWhiteboard.js', () => ({ useSendToWhiteboard: () => ({ sendUrl: vi.fn() }) }));
vi.mock('../editor/skybox/useOpenSkyboxEditor.js', () => ({ useOpenSkyboxEditor: () => vi.fn() }));
vi.mock('../editor/openart/openArtImageEdit.js', () => ({
  openArtSendPictureAsReference: (...a) => sendToOpenArt(...a),
  openArtSendPictureForUpscale: vi.fn(),
}));
vi.mock('../io/imageToolsClient.js', () => ({
  fetchUpscaleStatus: async () => ({ ok: false }),
  upscalePictureFile: vi.fn(),
}));

const { ImageEditPanel } = await import('../editor/imageEdit/ImageEditPanel.jsx');
const { closeImageEdit, openImageEdit } = await import('../editor/imageEdit/imageEditStore.js');
const { assetEditorNeedsClosePrompt } = await import('../editor/persistence/assetCloseGuard.js');

const unsaved = () => assetEditorNeedsClosePrompt('imageEditor');
const button = (container, name) => container.querySelector(`button[aria-label="${name}"]`)
  || buttonByText(container, name);

async function openPanel(extra = {}) {
  openImageEdit({ url: '/a.png', name: 'wall', mime: 'image/png', ...extra });
  const view = await mount(h(ImageEditPanel));
  await act(async () => {});
  return view.container;
}

beforeEach(() => {
  vi.clearAllMocks();
  HTMLCanvasElement.prototype.getContext = () => ({ drawImage: () => {} });
});

afterEach(async () => {
  await cleanupMounted();
  closeImageEdit();
});

describe('Image Works: saving an unedited picture', () => {
  it('can be copied but not applied to the result', async () => {
    const container = await openPanel({ apply: vi.fn() });
    expect(button(container, 'Save as New Texture').disabled).toBe(false);
    expect(button(container, 'Save to Project Art').disabled).toBe(false);
    expect(button(container, 'Apply to Result').disabled).toBe(true);
    expect(container.querySelector('.bb-ie__message').textContent).toBe('No changes yet.');
    await click(button(container, 'Rotate left'));
    expect(button(container, 'Apply to Result').disabled).toBe(false);
  });
});

describe('Image Works: unsaved edits', () => {
  it.each(['Save as New Texture', 'Save to Project Art'])('%s leaves nothing unsaved', async (save) => {
    const container = await openPanel();
    await click(button(container, 'Rotate left'));
    expect(unsaved()).toBe(true);
    await click(button(container, save));
    expect(unsaved()).toBe(false);

    await click(button(container, 'Flip horizontal'));
    expect(unsaved()).toBe(true);
    await click(button(container, 'Undo'));
    expect(unsaved()).toBe(false);
  });

  it('stays unsaved when the save fails', async () => {
    importTexture.mockRejectedValueOnce(new Error('disk'));
    const container = await openPanel();
    await click(button(container, 'Rotate left'));
    await click(button(container, 'Save as New Texture'));
    expect(unsaved()).toBe(true);
  });

  it('does not ask about the picture while it is being sent, and does again if the send fails', async () => {
    let fail;
    sendToOpenArt.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
    const container = await openPanel();
    await click(button(container, 'Rotate left'));
    await click(button(container, 'Send to OpenArt'));
    expect(sendToOpenArt).toHaveBeenCalledTimes(1);
    expect(unsaved()).toBe(false);
    await act(async () => { fail(new Error('offline')); });
    expect(unsaved()).toBe(true);
  });
});
