// @vitest-environment jsdom
/** The Texture Editor tab follows the open texture, however the switch happened. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';

const registry = {
  schemaVersion: 1,
  assets: [
    { id: 'tex_a', kind: 'texture', type: 'texture', name: 'Brick', path: 'Textures/a.png' },
    { id: 'tex_b', kind: 'texture', type: 'texture', name: 'Moss', path: 'Textures/b.png' },
  ],
};

vi.mock('../editor/assets/TextureEditor.jsx', () => ({ TextureEditor: () => null }));
vi.mock('../editor/layout/EditorIdentityBar.jsx', () => ({ EditorIdentityBar: () => null }));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ registry, materialDefs: {}, selectedAssetIds: [], revision: 0 }),
}));
vi.mock('../editor/layout/LayoutContext.jsx', () => ({ useLayout: () => ({}) }));
vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({ useEditorDialogs: () => ({}) }));

const { TextureEditorDockPanel } = await import('../editor/assets/TextureEditorDockPanel.jsx');
const { setTextureEditorAssetId } = await import('../editor/assets/textureEditorSession.js');

afterEach(async () => {
  await cleanupMounted();
  setTextureEditorAssetId(null, { force: true });
});

describe('Texture Editor tab title', () => {
  it('renames the tab when the open texture changes', async () => {
    const api = { setTitle: vi.fn() };
    setTextureEditorAssetId('tex_a', { force: true });
    await mount(h(TextureEditorDockPanel, { api }));
    expect(api.setTitle).toHaveBeenLastCalledWith('Brick');
    await act(async () => { setTextureEditorAssetId('tex_b', { force: true }); });
    expect(api.setTitle).toHaveBeenLastCalledWith('Moss');
  });
});
