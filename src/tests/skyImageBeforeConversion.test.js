// @vitest-environment jsdom
/**
 * Sky Works sky image click: show the PNG/JPG from before Crop to 2:1 or Convert to HDR.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { skyImageBeforeConversion } from '../skybox/skyImageBeforeConversion.js';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';
import { cleanupMounted, click, mount, openSection, setValue } from './helpers/reactTestUtils.js';

const assets = [
  { id: 'tex_original', kind: 'texture', name: 'Wide dusk', path: 'Project Content/Environments/wide.jpg' },
  {
    id: 'tex_crop',
    kind: 'texture',
    name: 'Cropped sky',
    path: 'Project Content/Environments/crop.png',
    meta: { skyImage: true, derivedFrom: 'tex_original' },
  },
  {
    id: 'tex_hdr',
    kind: 'texture',
    name: 'Converted sky',
    path: 'Project Content/Environments/sky.hdr',
    meta: { derivedFrom: 'tex_crop' },
  },
  { id: 'tex_plain', kind: 'texture', name: 'Painted sky', path: 'Environments/painted.png', meta: { skyImage: true } },
  { id: 'tex_photo_hdr', kind: 'texture', name: 'Studio HDR', path: 'Environments/studio.hdr' },
];

describe('sky image before conversion', () => {
  it('returns the current PNG or JPG when it was never converted', () => {
    expect(skyImageBeforeConversion(assets, 'tex_plain')?.id).toBe('tex_plain');
  });

  it('walks crop and HDR links back to the original picture', () => {
    expect(skyImageBeforeConversion(assets, 'tex_crop')?.id).toBe('tex_original');
    expect(skyImageBeforeConversion(assets, 'tex_hdr')?.id).toBe('tex_original');
  });

  it('returns nothing for an HDR with no linked picture', () => {
    expect(skyImageBeforeConversion(assets, 'tex_photo_hdr')).toBeNull();
    expect(skyImageBeforeConversion(assets, null)).toBeNull();
  });
});

const mocks = vi.hoisted(() => ({
  importTexture: vi.fn(),
  updateTextureMeta: vi.fn(),
  convert: vi.fn(),
  registry: { assets: [] },
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: mocks.registry,
    importTexture: mocks.importTexture,
    updateTextureMeta: mocks.updateTextureMeta,
    selectAsset: () => {},
    createNewSkybox: async () => {},
    duplicateSkybox: async () => {},
    removeSkybox: async () => {},
    saveSkyboxDefinition: async () => ({}),
    getPrefabDefinition: async () => null,
    setStatus: () => {},
    notify: () => {},
  }),
}));

vi.mock('../editor/skybox/convertLdrImageToHdr.js', () => ({
  convertLdrImageUrlToHdr: (...args) => mocks.convert(...args),
}));

vi.mock('../io/skySceneFileApi.js', () => ({
  skySceneExists: async () => true,
  loadSkySceneFile: async () => ({ schemaVersion: 2, name: 'sky_preview-scene', actors: [] }),
  saveSkySceneFile: async () => ({ ok: true }),
}));

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({
    world: null,
    mode: 'edit',
    placeEnvironment: null,
    isSkyScene: false,
    beginSkySceneSession: async () => null,
    endSkySceneSession: async () => null,
    saveLevel: async () => {},
    saveSkySceneAs: async () => null,
    levelName: null,
    isDirty: false,
  }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspaceLeaveGuard: () => {} }),
}));

vi.mock('../editor/assets/useAssetReferences.js', () => ({
  useAssetReferences: () => ({ confirmDelete: async () => true, findReferences: async () => {}, referencesMenuItem: () => null }),
}));

vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({
  useEditorDialogs: () => ({ confirm: async () => true, prompt: async () => null }),
}));

vi.mock('../editor/skybox/SkyboxPreviewCanvas.jsx', () => ({ SkyboxPreviewCanvas: () => null }));
vi.mock('../editor/skybox/SkySceneWorkspacePreview.jsx', () => ({ SkySceneWorkspacePreview: () => null }));
vi.mock('../editor/skybox/SkyboxToolBar.jsx', () => ({ SkyboxToolBar: () => null }));

const { ConvertSkyHdrSection } = await import('../editor/skybox/ConvertSkyHdrSection.jsx');
const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');
const { setSkyboxEditorAssetId } = await import('../editor/skybox/skyboxEditorSession.js');

describe('Convert to HDR source link', () => {
  beforeEach(() => {
    mocks.importTexture.mockReset();
    mocks.updateTextureMeta.mockReset();
    mocks.convert.mockReset();
    mocks.registry = {
      assets: [
        { id: 'tex_plain', kind: 'texture', name: 'Painted sky', path: 'Environments/painted.png' },
      ],
    };
  });

  afterEach(async () => {
    await cleanupMounted();
  });

  it('saves the HDR as derived from the PNG or JPG it converted', async () => {
    mocks.convert.mockResolvedValue({
      buffer: new Uint8Array([1, 2, 3]),
      width: 16,
      height: 8,
      fileName: 'Converted sky test.hdr',
    });
    mocks.importTexture.mockResolvedValue({ id: 'tex_hdr', name: 'Converted sky test' });
    mocks.updateTextureMeta.mockResolvedValue({});
    const onConverted = vi.fn();

    const view = await mount(h(ConvertSkyHdrSection, { onConverted }));
    await openSection(view.container, 'Convert to HDR');
    await setValue(view.container.querySelector('select'), 'tex_plain');
    await click([...view.container.querySelectorAll('button')].find((b) => b.textContent === 'Convert and save'));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(mocks.updateTextureMeta).toHaveBeenCalledWith('tex_hdr', { derivedFrom: 'tex_plain' });
    expect(onConverted).toHaveBeenCalledWith({ id: 'tex_hdr', name: 'Converted sky test' });
  });
});

describe('Sky Works sky image preview', () => {
  let container;
  let root;

  beforeEach(() => {
    const sky = createSkyboxDefinition({
      id: 'sky_preview',
      name: 'Preview Sky',
      imageAssetId: 'tex_hdr',
      updatedAt: 100,
    });
    mocks.registry = {
      schemaVersion: 1,
      folders: [],
      assets: [
        ...assets.map((asset) => normalizeAssetEntry(asset)),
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
    setSkyboxEditorAssetId('sky_preview');
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(async () => {
    await act(async () => { root?.unmount(); });
    container?.remove();
    vi.unstubAllGlobals();
  });

  it('opens the picture from before conversion when the sky image is clicked', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(h(SkyboxWorkspace)); });

    const preview = container.querySelector('button[aria-label="Show sky image before conversion"]');
    expect(preview).toBeTruthy();
    expect(preview.disabled).toBe(false);
    await click(preview);

    const dialog = document.body.querySelector('[role="dialog"][aria-label="Sky image before conversion"]');
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('Before conversion');
    expect(dialog.textContent).toContain('Wide dusk');
    const image = dialog.querySelector('img');
    expect(image?.getAttribute('src')).toContain('wide.jpg');
  });
});
