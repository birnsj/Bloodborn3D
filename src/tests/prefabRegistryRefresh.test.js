// @vitest-environment jsdom
// A prefab rewritten on disk (a modular piece re-export with Overwrite) must replace the copy the
// editor already holds, or dropping it again places the old piece.
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ registry: null, definitions: {}, fetched: [] }));

vi.mock('../io/assetFileApi.js', async (original) => ({
  ...(await original()),
  fetchAssetRegistry: async () => structuredClone(server.registry),
  fetchPrefabDefinition: async (id) => {
    server.fetched.push(id);
    return structuredClone(server.definitions[id]);
  },
}));
vi.mock('../editor/assets/prefabThumbnailBake.js', () => ({ enqueueMissingPrefabThumbnails: async () => {} }));

const { clearSharedDefinitionCaches, useRegistryRefresh } = await import('../editor/assets/browser/useRegistryRefresh.js');

const prefab = (id, updatedAt, name) => ({ schemaVersion: 1, id, name, type: 'prefab', actors: [], updatedAt });

function publish(definition, registryStamp = definition.updatedAt) {
  server.definitions[definition.id] = definition;
  server.registry = {
    version: 1,
    folders: ['Engine Content'],
    assets: [{
      id: definition.id, kind: 'prefab', name: definition.name, folder: 'Engine Content',
      path: `Engine Content/${definition.id}.json`, updatedAt: registryStamp, meta: { previewPath: 'x.png' },
    }],
  };
}

async function mount() {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const cache = { current: {} };
  const materials = { current: {} };
  const registryRef = { current: null };
  let refresh;
  const noop = () => {};
  function Probe() {
    ({ refreshRegistry: refresh } = useRegistryRefresh({
      notify: noop, registryRef, setRegistry: noop, setRevision: noop, setMaterialDefs: noop,
      setPrefabDefs: noop, materialCacheRef: materials, prefabCacheRef: cache,
    }));
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(createElement(Probe)));
  return { cache, refresh: () => act(() => refresh()), unmount: () => act(() => root.unmount()) };
}

describe('registry refresh and cached prefabs', () => {
  afterEach(() => {
    clearSharedDefinitionCaches();
  });

  it('re-reads a prefab that was rewritten on disk', async () => {
    publish(prefab('prefab_arch', 1000, 'Arch_256x256x32'));
    const app = await mount();
    await app.refresh();
    expect(app.cache.current.prefab_arch.name).toBe('Arch_256x256x32');

    publish(prefab('prefab_arch', 2000, 'Arch_320x256x32'));
    await app.refresh();
    expect(app.cache.current.prefab_arch.name).toBe('Arch_320x256x32');
    await app.unmount();
  });

  it('does not fetch an unchanged prefab again, even when only its thumbnail moved the registry stamp', async () => {
    publish(prefab('prefab_box', 1000, 'Box'), 1500);
    const app = await mount();
    await app.refresh();
    server.fetched.length = 0;
    await app.refresh();
    await app.refresh();
    expect(server.fetched).toEqual([]);
    await app.unmount();
  });
});
