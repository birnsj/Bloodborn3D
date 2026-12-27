// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';
import { act } from 'react';
import { cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { skyWorksMocks } from './helpers/skyWorksMocks.js';

const sendSkyCloudImageToOpenArt = vi.fn(async () => {});
vi.mock('../editor/skybox/skyCloudOpenArt.js', () => ({
  sendSkyCloudImageToOpenArt: (...args) => sendSkyCloudImageToOpenArt(...args),
}));

const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');
const { setSkyboxEditorAssetId } = await import('../editor/skybox/skyboxEditorSession.js');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');

describe('Sky Works cloud panel', () => {
  afterEach(async () => {
    await cleanupMounted();
    sendSkyCloudImageToOpenArt.mockClear();
    vi.unstubAllGlobals();
  });

  it('shows cloud texture, opacity, and scroll speed, and sends the current image to OpenArt', async () => {
    const sky = createSkyboxDefinition({
      id: 'sky_clouds',
      name: 'Cloud Sky',
      cloudTextureAssetId: 'tex_sky_clouds',
      updatedAt: 2,
    });
    skyWorksMocks.registry = {
      schemaVersion: 1,
      folders: [],
      assets: [
        normalizeAssetEntry({
          id: 'tex_sky_clouds',
          kind: 'texture',
          name: 'Sky Clouds',
          path: 'Engine Content/Textures/tex_sky_clouds.png',
        }),
        normalizeAssetEntry({
          id: sky.id,
          kind: 'skybox',
          name: sky.name,
          path: `skyboxes/${sky.id}.json`,
          updatedAt: sky.updatedAt,
          meta: skyboxRegistryMeta(sky),
        }),
      ],
    };
    setSkyboxEditorAssetId('sky_clouds');
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});

    const { container } = await mount(h(EditorContextMenuProvider, null, h(SkyboxWorkspace)));
    expect(container.textContent).toContain('Cloud texture');
    expect(container.textContent).toContain('Cloud opacity');
    expect(container.textContent).toContain('Cloud scroll speed');

    const preview = container.querySelector('button[aria-label="Cloud image"]');
    expect(preview).toBeTruthy();
    expect(preview.disabled).toBe(false);
    await act(async () => {
      preview.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 12, clientY: 12 }));
    });
    const item = [...document.body.querySelectorAll('button, [role="menuitem"]')]
      .find((el) => el.textContent.trim() === 'Send to OpenArt');
    expect(item).toBeTruthy();
    await click(item);
    expect(sendSkyCloudImageToOpenArt).toHaveBeenCalled();
    expect(sendSkyCloudImageToOpenArt.mock.calls[0][0].id).toBe('tex_sky_clouds');
  });
});
