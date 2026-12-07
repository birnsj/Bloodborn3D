// @vitest-environment jsdom
/**
 * Importing an OpenArt texture while the generation has a legacy Concept Library origin
 * (conceptId only, no Project Art ids) links the asset through the legacy attach API.
 * That call used to throw "conceptLibraryAttachGeneratedAsset is not defined".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';

const fake = vi.hoisted(() => ({
  notify: null,
  setStatus: null,
  refreshRegistry: null,
  selectAsset: null,
  attachLegacy: null,
  attachProjectArt: null,
  importTexture: null,
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    refreshRegistry: fake.refreshRegistry,
    selectAsset: fake.selectAsset,
    notify: fake.notify,
    setStatus: fake.setStatus,
  }),
}));
vi.mock('../editor/layout/LayoutContext.jsx', () => ({ useLayout: () => ({ patch: () => {} }) }));
vi.mock('../ui/contextMenu/EditorContextMenu.jsx', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, useEditorContextMenu: () => ({ openFromEvent: () => {} }) };
});
vi.mock('../io/conceptLibraryClient.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, attachGeneratedAsset: (...a) => fake.attachLegacy(...a) };
});
vi.mock('../io/projectArtClient.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, attachProjectArtAsset: (...a) => fake.attachProjectArt(...a) };
});
vi.mock('../editor/openart/openArtUiStore.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, openArtImportTexture: (...a) => fake.importTexture(...a) };
});
vi.mock('../editor/aiAssets/aiAssetDestinationPrompt.js', () => ({
  pickAiAssetDestination: async () => ({ primaryFolder: 'Textures/AI Assets' }),
}));

import { OpenArtResults } from '../editor/openart/OpenArtResults.jsx';
import { __testSetOpenArtUiState, openArtResetSession } from '../editor/openart/openArtUiStore.js';
import { __testResetAiAssetsUi, setGenerationOrigin } from '../editor/aiAssets/aiAssetsUiStore.js';

beforeEach(() => {
  fake.notify = vi.fn();
  fake.setStatus = vi.fn();
  fake.refreshRegistry = vi.fn(async () => {});
  fake.selectAsset = vi.fn();
  fake.attachLegacy = vi.fn(async () => ({}));
  fake.attachProjectArt = vi.fn(async () => ({}));
  fake.importTexture = vi.fn(async () => ({ texture: { id: 'tex_1', name: 'Wall' } }));
  __testResetAiAssetsUi();
  openArtResetSession();
});

afterEach(async () => {
  await cleanupMounted();
  openArtResetSession();
  __testResetAiAssetsUi();
});

async function importTextureWithOrigin(origin) {
  await act(async () => {
    __testSetOpenArtUiState({
      status: { ok: true },
      phase: 'completed',
      mode: 'text2image',
      staging: { stagingId: 'stg_1', fileName: 'out.png' },
      previewUrl: '/api/openart?action=staging-file&stagingId=stg_1',
    });
    setGenerationOrigin(origin);
  });
  const view = await mount(h(OpenArtResults));
  await click(buttonByText(view.container, 'Import Texture'));
}

describe('OpenArt results — linking an imported asset to its origin', () => {
  it('a legacy concept origin links through the Concept Library attach API', async () => {
    await importTextureWithOrigin({ conceptId: 'c1', promptId: 'p1', areaId: 'area1' });
    expect(fake.attachLegacy).toHaveBeenCalledWith({
      conceptId: 'c1',
      promptId: 'p1',
      areaId: 'area1',
      asset: { id: 'tex_1', kind: 'texture', name: 'Wall' },
    });
    expect(fake.attachProjectArt).not.toHaveBeenCalled();
    expect(fake.notify).not.toHaveBeenCalledWith(expect.stringContaining('not defined'));
    expect(fake.setStatus).toHaveBeenCalledWith('Imported texture tex_1');
  });

  it('a Project Art origin links through the Project Art attach API instead', async () => {
    await importTextureWithOrigin({ itemIds: ['it1'], folderPath: 'Env', promptId: 'p2' });
    expect(fake.attachProjectArt).toHaveBeenCalledWith({
      itemIds: ['it1'],
      promptId: 'p2',
      asset: { id: 'tex_1', kind: 'texture', name: 'Wall' },
    });
    expect(fake.attachLegacy).not.toHaveBeenCalled();
  });
});
