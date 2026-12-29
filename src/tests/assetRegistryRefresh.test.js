// @vitest-environment jsdom
/**
 * A registry refresh reads the registry, then commits it a little later. A save that finishes in
 * between is newer than what the refresh read, so the refresh must not overwrite it. Without this,
 * saving a sky scene could drop its Skybox link (the sky scene refreshes the registry right after
 * the save) and the Skybox draft would reset to the unlinked copy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../io/assetFileApi.js', () => ({
  fetchAssetRegistry: vi.fn(),
  updateSkybox: vi.fn(),
  publicAssetUrl: (p) => `/${p}`,
}));

const { fetchAssetRegistry, updateSkybox } = await import('../io/assetFileApi.js');
const { clearSharedDefinitionCaches } = await import('../editor/assets/browser/useRegistryRefresh.js');
const { AssetBrowserProvider, useAssetBrowser } = await import('../editor/assets/AssetBrowserContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorSettingsProvider } = await import('../editor/EditorSettingsContext.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Reports the provider's value to the test through `capture`.
let api = null;
function Probe({ capture }) {
  capture(useAssetBrowser());
  return null;
}

let container;
let root;

function skyEntry(updatedAt, skySceneLevel) {
  return {
    id: 'sky_a',
    kind: 'skybox',
    name: 'Sky A',
    path: 'assets/skyboxes/sky_a.json',
    createdAt: 1,
    updatedAt,
    meta: { imageAssetId: null, skySceneLevel, parallaxScale: 0 },
  };
}

function registryWith(entry) {
  return { assets: [entry] };
}

function linkedSkyOf(registry) {
  return registry?.assets.find((a) => a.id === 'sky_a')?.meta?.skySceneLevel ?? null;
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(
      EditorDialogProvider,
      null,
      h(EditorSettingsProvider, null, h(AssetBrowserProvider, null, h(Probe, { capture: (value) => { api = value; } }))),
    ));
  });
  await flush();
}

describe('AssetBrowserProvider registry refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api = null;
  });

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    clearSharedDefinitionCaches();
  });

  it('a refresh that read the registry before a save does not overwrite the save', async () => {
    const unlinked = registryWith(skyEntry(100, null));
    const linked = registryWith(skyEntry(200, 'sky_a-scene'));
    fetchAssetRegistry.mockResolvedValueOnce(unlinked);
    await mount();
    expect(linkedSkyOf(api.registry)).toBeNull();

    // The refresh reads the old (unlinked) registry, but does not finish until released.
    let releaseRead;
    fetchAssetRegistry.mockImplementationOnce(() => new Promise((resolve) => {
      releaseRead = () => resolve(unlinked);
    }));
    let refreshing;
    await act(async () => { refreshing = api.refreshRegistry(); });

    // The save lands while that read is still pending.
    updateSkybox.mockResolvedValueOnce({
      ok: true,
      asset: skyEntry(200, 'sky_a-scene'),
      definition: {},
      registry: linked,
    });
    await act(async () => {
      await api.saveSkyboxDefinition('sky_a', { name: 'Sky A', skySceneLevel: 'sky_a-scene' });
    });
    expect(linkedSkyOf(api.registry)).toBe('sky_a-scene');

    await act(async () => {
      releaseRead();
      await refreshing;
    });
    await flush();
    expect(linkedSkyOf(api.registry)).toBe('sky_a-scene');
  });

  it('a later overlapping refresh keeps the newer registry read', async () => {
    fetchAssetRegistry.mockResolvedValueOnce(registryWith(skyEntry(100, null)));
    await mount();

    let releaseOlder;
    fetchAssetRegistry.mockImplementationOnce(() => new Promise((resolve) => {
      releaseOlder = () => resolve(registryWith(skyEntry(200, 'older-read')));
    }));
    let releaseNewer;
    fetchAssetRegistry.mockImplementationOnce(() => new Promise((resolve) => {
      releaseNewer = () => resolve(registryWith(skyEntry(300, 'newer-read')));
    }));

    let older;
    let newer;
    await act(async () => {
      older = api.refreshRegistry();
      newer = api.refreshRegistry();
    });
    await act(async () => {
      releaseOlder();
      await older;
    });
    await flush();
    await act(async () => {
      releaseNewer();
      await newer;
    });
    await flush();
    expect(linkedSkyOf(api.registry)).toBe('newer-read');
  });

  it('a refresh with no save in between still commits what the disk now holds', async () => {
    fetchAssetRegistry.mockResolvedValueOnce(registryWith(skyEntry(100, null)));
    await mount();
    fetchAssetRegistry.mockResolvedValueOnce(registryWith(skyEntry(300, 'changed-outside')));
    await act(async () => { await api.refreshRegistry(); });
    await flush();
    expect(linkedSkyOf(api.registry)).toBe('changed-outside');
  });
});
