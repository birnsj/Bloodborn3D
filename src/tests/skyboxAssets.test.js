import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  BUILTIN_SKYBOXES,
  createSkyboxDefinition,
  isSkyboxDraftDirty,
  normalizeSkyboxDefinition,
  seedSkyboxDefinitions,
  skyboxDefinitionForDuplicate,
  skyboxFromRegistryEntry,
  skyboxRegistryMeta,
} from '../skybox/SkyboxDefinition.js';
import { worldSceneWithSkybox } from '../skybox/skyboxWorldScene.js';
import { normalizeWorldScene } from '../core/World.js';
import { createStaticAssetResolver } from '../player/createStaticAssetResolver.js';
import { ASSET_KINDS, folderForKind, normalizeAssetEntry } from '../assets/AssetRegistry.js';
import { toCatalogAsset } from '../assets/assetCatalog.js';
import { ASSET_FOLDERS } from '../data/sampleAssets.js';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import {
  applyPreviewSky,
  applySkyboxDefinition,
  applySkyLights,
  getPreviewSkyList,
  resolvePreviewSky,
  resolvePreviewSkyThumb,
  setPreviewSkyLibrary,
} from '../runtime/previewSky.js';

const read = (rel) => readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

describe('Skybox definition', () => {
  it('normalizes into engine-neutral plain data with clamped values', () => {
    const def = normalizeSkyboxDefinition({
      id: 'sky_x',
      name: '',
      backgroundColor: 'nope',
      rotation: 999,
      exposure: 0,
      lighting: { keyIntensity: -3, keyDirection: [0, 0, 0], keyColor: 0xff0000 },
    });
    expect(def.type).toBe('skybox');
    expect(def.name).toBe('sky_x');
    expect(def.imageAssetId).toBeNull();
    expect(def.backgroundColor).toBe('#6b6f76');
    expect(def.rotation).toBe(360);
    expect(def.exposure).toBeCloseTo(0.1);
    expect(def.lighting.keyIntensity).toBe(0);
    expect(def.lighting.keyColor).toBe('#ff0000');
    expect(def.lighting.keyDirection).toEqual([0.5, 0.8, 0.5]);
    // No Three.js objects or functions may reach saved data.
    expect(JSON.parse(JSON.stringify(def))).toEqual(def);
  });

  it('creates, duplicates and tracks dirty state', () => {
    const a = createSkyboxDefinition({ id: 'sky_a', name: 'A', imageAssetId: 'tex_h' });
    const copy = skyboxDefinitionForDuplicate(a);
    expect(copy.name).toBe('A Copy');
    expect(copy.imageAssetId).toBe('tex_h');
    expect(copy.id).toBeUndefined();
    expect(isSkyboxDraftDirty(a, a)).toBe(false);
    expect(isSkyboxDraftDirty(a, { ...a, rotation: 90 })).toBe(true);
    expect(isSkyboxDraftDirty(a, { ...a, lighting: { ...a.lighting, rimIntensity: 2 } })).toBe(true);
  });

  it('round-trips through registry meta so previews can list skies without disk reads', () => {
    const def = createSkyboxDefinition({ id: 'sky_r', name: 'R', rotation: 45, exposure: 1.5 });
    const entry = normalizeAssetEntry({
      id: def.id, kind: 'skybox', name: def.name, path: 'skyboxes/sky_r.json', meta: skyboxRegistryMeta(def),
    });
    const back = skyboxFromRegistryEntry(entry);
    expect(back.id).toBe('sky_r');
    expect(back.rotation).toBe(45);
    expect(back.exposure).toBe(1.5);
    expect(back.lighting).toEqual(def.lighting);
  });

  it('seeds the studio HDR sky plus the six flat presets', () => {
    const seeds = seedSkyboxDefinitions();
    expect(seeds[0].id).toBe('sky_studio_hdr');
    expect(seeds[0].imageAssetId).toBe('tex_batch1_studio');
    expect(seeds.map((s) => s.id)).toEqual([
      'sky_studio_hdr', ...BUILTIN_SKYBOXES.map((s) => `sky_${s.id}`),
    ]);
    expect(BUILTIN_SKYBOXES).toHaveLength(6);
  });

  it('keeps Studio HDR on the Poly Haven HDR and Stormy Dusk on the painted OpenArt JPG', () => {
    const registry = JSON.parse(read('../public/assets/registry.json'));
    const studio = registry.assets.find((a) => a.id === 'sky_studio_hdr');
    const stormy = registry.assets.find((a) => a.id === 'sky_stormy_dusk');
    expect(studio?.meta?.imageAssetId).toBe('tex_batch1_studio');
    expect(studio?.path).toContain('Engine Content/Skyboxes');
    expect(stormy?.meta?.imageAssetId).toBe('tex_bd06e27567f8');
    expect(stormy?.folder).toBe('Engine Content/Skyboxes');
    const copy = registry.assets.find((a) => a.id === 'sky_b13d0efffb58');
    expect(copy?.folder).toBe('Engine Content/Skyboxes');
    expect(copy?.path).toBe('Engine Content/Skyboxes/sky_b13d0efffb58.json');
    expect(JSON.parse(read('../public/assets/Engine Content/Skyboxes/sky_b13d0efffb58.json')).id)
      .toBe('sky_b13d0efffb58');
    expect(() => read('../public/assets/skyboxes/sky_b13d0efffb58.json')).toThrow();
    expect(() => read('../public/assets/skyboxes/sky_studio_hdr.json')).toThrow();
    const studioDisk = JSON.parse(read(
      '../public/assets/Engine Content/Skyboxes/sky_studio_hdr.json',
    ));
    const stormyDisk = JSON.parse(read(
      '../public/assets/Engine Content/Skyboxes/sky_stormy_dusk.json',
    ));
    expect(studioDisk.imageAssetId).toBe('tex_batch1_studio');
    expect(stormyDisk.imageAssetId).toBe('tex_bd06e27567f8');
    expect(read('../public/assets/Engine Content/Levels/open-sky-acceptance.json'))
      .toContain('"skyboxAssetId": "sky_stormy_dusk"');
  });

  it('ships a Project Content outdoor HDR pack (Poly Haven CC0, 1k)', () => {
    const registry = JSON.parse(read('../public/assets/registry.json'));
    const expected = [
      ['sky_ph_outdoor_day', 'tex_ph_qwantani_noon'],
      ['sky_ph_day_cloudy', 'tex_ph_kloofendal_48d'],
      ['sky_ph_night', 'tex_ph_dikhololo_night'],
      ['sky_ph_starry_night', 'tex_ph_moonless_golf'],
      ['sky_ph_overcast', 'tex_ph_kloofendal_overcast'],
      ['sky_ph_fantasy_mist', 'tex_ph_misty_pines'],
      ['sky_ph_fantasy_forest', 'tex_ph_forest_slope'],
      ['sky_ph_dawn', 'tex_ph_qwantani_dawn'],
      ['sky_ph_dusk', 'tex_ph_venice_sunset'],
      ['sky_ph_apocalyptic', 'tex_ph_abandoned_parking'],
    ];
    for (const [skyId, texId] of expected) {
      const sky = registry.assets.find((a) => a.id === skyId);
      const tex = registry.assets.find((a) => a.id === texId);
      expect(sky?.kind, skyId).toBe('skybox');
      expect(sky?.folder).toBe('Project Content/Skyboxes');
      expect(sky?.meta?.imageAssetId).toBe(texId);
      expect(tex?.kind, texId).toBe('texture');
      expect(tex?.meta?.format).toBe('hdr');
      expect(tex?.meta?.license).toBe('CC0');
      expect(tex?.path).toContain('Project Content/Environments/');
      const disk = JSON.parse(read(`../public/assets/Project Content/Skyboxes/${skyId}.json`));
      expect(disk.imageAssetId).toBe(texId);
      expect(read(`../public/assets/${tex.path}`).length).toBeGreaterThan(1000);
    }
  });
});

describe('Skybox asset kind', () => {
  it('has its own kind, folder and Content Browser card', () => {
    expect(ASSET_KINDS.skybox).toBe('skybox');
    expect(folderForKind('skybox')).toBe('Engine Content/Skyboxes');
    expect(ASSET_FOLDERS).toContain('Engine Content/Skyboxes');
    const card = toCatalogAsset({
      id: 'sky_c', kind: 'skybox', name: 'C', path: 'skyboxes/sky_c.json',
      meta: { backgroundColor: '#112233', imageName: 'Studio' },
    });
    expect(card.preview.kind).toBe('icon');
    expect(card.preview.icon).toBe('skybox');
    expect(card.preview.color).toBe('#112233');
    expect(card.preview.note).toContain('Studio');
    expect(read('editor/assets/AssetThumbnail.jsx')).toContain('IconGlobe');
  });

  it('has create / update endpoints and a client in the dev asset API', () => {
    const plugin = read('../vite-plugins/assetFileApi.js');
    expect(plugin).toContain("action === 'create-skybox'");
    expect(plugin).toContain("action === 'skybox'");
    expect(read('../vite-plugins/assetRegistryCore.js')).toContain("skybox: 'Engine Content/Skyboxes'");
    const io = read('io/assetFileApi.js');
    expect(io).toContain('export async function createSkybox');
    expect(io).toContain('export async function updateSkybox');
  });
});

describe('Skybox Editor dock and Asset Viewer', () => {
  it('registers Skybox as a floating tool editor (not a top-bar workspace)', () => {
    expect(WORKSPACES.some((w) => w.id === 'skybox')).toBe(false);
    expect(getHelpEntry('workspace.skybox')?.title).toBe('Sky Works');
    expect(read('editor/layout/layoutPrefs.js')).toContain('skyboxEditorVisible');
    expect(read('editor/layout/layoutPrefs.js')).not.toContain("id: 'skybox'");
    expect(read('editor/layout/dockviewComponents.js')).toContain('SkyboxEditorDockPanel');
    expect(read('editor/layout/WorkspaceNav.jsx')).toContain('useOpenSkyboxEditor');
  });

  it('opens the Skybox Editor on double-click in the Asset Viewer', () => {
    const viewer = read('editor/layout/AssetViewer.jsx');
    expect(viewer).toContain("asset?.type === 'skybox'");
    expect(viewer).toContain('useOpenSkyboxEditor');
    expect(viewer).toContain('openSkyboxEditor(asset.id)');
    expect(viewer).not.toContain("setWorkspace('skybox')");
  });
});

describe('Skybox ground colour', () => {
  it('defaults, validates and persists the ground colour', () => {
    expect(normalizeSkyboxDefinition({ id: 'a' }).groundColor).toBe('#3c3c3c');
    expect(normalizeSkyboxDefinition({ id: 'a', groundColor: 'bad' }).groundColor).toBe('#3c3c3c');
    const def = createSkyboxDefinition({ id: 'g', groundColor: '#224466' });
    expect(skyboxRegistryMeta(def).groundColor).toBe('#224466');
    expect(skyboxDefinitionForDuplicate(def).groundColor).toBe('#224466');
    expect(isSkyboxDraftDirty(def, { ...def, groundColor: '#000000' })).toBe(true);
    expect(read('runtime/previewSkyRig.js')).toContain('setGroundColor');
  });
});

describe('Skybox grid and snap controls', () => {
  it('shares grid size and snap on both top bars; Level panes only override grid visibility', () => {
    const skyboxBar = read('editor/skybox/SkyboxToolBar.jsx');
    const levelBar = read('editor/layout/LevelToolBar.jsx');
    const paneChrome = read('editor/viewport/ViewportPaneChrome.jsx');
    expect(skyboxBar).toContain('GridSizeField');
    expect(levelBar).toContain('GridSizeField');
    expect(paneChrome).toContain('ViewportShowMenu');
    expect(read('editor/viewport/ViewportShowMenu.jsx')).toContain('showGrid');
    expect(paneChrome).not.toContain('viewport.gridSize');
    expect(paneChrome).not.toContain('onGridSize');
    for (const field of ['RotationSnapField', 'ScaleSnapField', 'GizmoSpaceButtons']) {
      expect(skyboxBar).toContain(field);
      expect(levelBar).toContain(field);
    }
    expect(skyboxBar).not.toContain('SnapToggleField');
    expect(levelBar).not.toContain('SnapToggleField');
    expect(read('editor/viewport/viewportShowSets.js')).toContain('Grid snap');
    expect(paneChrome).toContain('GridIcon');
    expect(paneChrome).toContain('GridShowButton');
    // Same bar markup as the Level editor, not a separate Skybox style.
    expect(skyboxBar).toContain('bb-level-toolbar');
    // Only the shared module owns the snap option lists.
    expect(levelBar).not.toContain('ROTATION_SNAP_INCREMENTS');
    expect(skyboxBar).not.toContain('ROTATION_SNAP_INCREMENTS');
    expect(read('editor/layout/GridSnapControls.jsx')).toContain('ROTATION_SNAP_INCREMENTS');
  });

  it('renders the Skybox top bar above the Skybox editor (inside the workspace), and keeps grid settings out of the left panel', () => {
    // Preview-only float: one toolbar above the editor body (sky scene editing uses Level panels).
    expect(read('editor/layout/EditorShell.jsx')).not.toContain('<SkyboxToolBar />');
    const panel = read('editor/skybox/SkyboxWorkspace.jsx');
    expect(panel.indexOf('<SkyboxToolBar />')).toBeGreaterThan(-1);
    expect(panel.indexOf('<SkyboxToolBar />')).toBeLessThan(panel.indexOf('className="bb-skybox-editor"'));
    expect(panel).not.toContain('bb-skybox-editor__switch');
    expect(panel).toContain('useSkyWorksOwnedMap');
    expect(panel).not.toContain('beginSkySceneSession');
    expect(panel).not.toContain('GridSnapControls');
    expect(panel).not.toContain('skyboxEditor.gridSnap');
  });

  it('locks the Skybox grid and snap fields during Play, like the Level top bar', () => {
    const skyboxBar = read('editor/skybox/SkyboxToolBar.jsx');
    expect(skyboxBar).toContain("mode === 'play'");
    expect(skyboxBar).toContain('disabled={isPlay}');
  });
});

describe('Skybox in World Settings, Play and the player', () => {
  const baseScene = normalizeWorldScene({
    background: '#101010', backgroundType: 'sky', environmentAssetId: 'tex_old', skyboxAssetId: 'sky_w',
  });

  it('stores the skybox id on the level scene and validates it', () => {
    expect(normalizeWorldScene(null).skyboxAssetId).toBeNull();
    expect(normalizeWorldScene({ skyboxAssetId: '' }).skyboxAssetId).toBeNull();
    expect(normalizeWorldScene(null).skyboxRotation).toBe(0);
    expect(normalizeWorldScene(null).skyboxOffset).toBe(0);
    expect(normalizeWorldScene(null).skyboxSkyOffset).toBe(0);
    expect(normalizeWorldScene(null).skyboxTopFade).toBe(0.32);
    expect(normalizeWorldScene(null).skyboxBottomFade).toBe(0);
    expect(normalizeWorldScene({ skyboxTopFade: 2, skyboxBottomFade: -1 })).toMatchObject({
      skyboxTopFade: 0.5,
      skyboxBottomFade: 0,
    });
    expect(normalizeWorldScene({ skyboxRotation: 400, skyboxOffset: 12000, skyboxSkyOffset: -12000 })).toMatchObject({
      skyboxRotation: 360,
      skyboxOffset: 10000,
      skyboxSkyOffset: -10000,
    });
    expect(baseScene.skyboxAssetId).toBe('sky_w');
    expect(normalizeWorldScene(JSON.parse(JSON.stringify(baseScene))).skyboxAssetId).toBe('sky_w');
  });

  it('overrides background and environment only when the skybox resolves', () => {
    expect(worldSceneWithSkybox(baseScene, null)).toBe(baseScene);
    const hdr = createSkyboxDefinition({
      id: 'sky_w', imageAssetId: 'tex_hdr', backgroundColor: '#445566', rotation: 90, exposure: 2,
    });
    const applied = worldSceneWithSkybox(baseScene, hdr);
    expect(applied.backgroundType).toBe('environment');
    expect(applied.environmentAssetId).toBe('tex_hdr');
    expect(applied.backgroundRotation.y).toBe(90);
    expect(applied.environmentRotation.y).toBe(90);
    expect(applied.backgroundRotation.x).toBe(0);
    expect(applied.environmentRotation.x).toBe(0);
    expect(applied.backgroundIntensity).toBe(2);
    expect(applied.environmentIntensity).toBe(2);
    // The authored level data is not modified.
    expect(baseScene.environmentAssetId).toBe('tex_old');
    expect(baseScene.backgroundType).toBe('sky');

    const flat = worldSceneWithSkybox(baseScene, createSkyboxDefinition({ id: 'sky_w', backgroundColor: '#445566' }));
    expect(flat.backgroundType).toBe('color');
    expect(flat.background).toBe('#445566');
    expect(flat.environmentAssetId).toBeNull();
  });

  it('adds this level rotation on top of the Skybox asset yaw and leaves pitch at 0', () => {
    const placed = normalizeWorldScene({
      ...baseScene,
      skyboxRotation: 30,
      skyboxOffset: 12,
    });
    const hdr = createSkyboxDefinition({
      id: 'sky_w', imageAssetId: 'tex_hdr', backgroundColor: '#445566', rotation: 90, exposure: 2,
    });
    const applied = worldSceneWithSkybox(placed, hdr);
    expect(applied.backgroundRotation).toEqual({ x: 0, y: 120, z: 0 });
    expect(applied.environmentRotation).toEqual({ x: 0, y: 120, z: 0 });
    expect(placed.skyboxRotation).toBe(30);
    expect(placed.skyboxOffset).toBe(12);
  });

  it('is resolved by the editor, the runtime and the standalone player', async () => {
    const def = createSkyboxDefinition({ id: 'sky_p', name: 'P', imageAssetId: 'tex_hdr', exposure: 1.5 });
    const registry = {
      schemaVersion: 1,
      folders: [],
      assets: [
        { id: 'sky_p', kind: 'skybox', name: 'P', path: 'skyboxes/sky_p.json', meta: skyboxRegistryMeta(def) },
        { id: 'tex_hdr', kind: 'texture', name: 'H', path: 'Environments/h.hdr', meta: { format: 'hdr' } },
      ],
    };
    const resolver = await createStaticAssetResolver({ fetchJson: async () => registry });
    expect(resolver.getSkyboxDefinition('sky_p')?.exposure).toBe(1.5);
    expect(resolver.getSkyboxDefinition('tex_hdr')).toBeNull();
    expect(resolver.getTextureUrl('tex_hdr')).toContain('Environments/h.hdr');

    expect(read('runtime/SceneView.js')).toContain('getSkyboxDefinition');
    expect(read('runtime/WorldEnvironmentController.js')).toContain('worldSceneWithSkybox');
    expect(read('editor/assets/AssetBrowserContext.jsx')).toContain('getSkyboxDefinition,');
    expect(read('editor/details/WorldSettings.jsx')).toContain('skyboxAssetId');
  });
});

describe('Preview sky library', () => {
  it('falls back to the flat presets, then lists project skyboxes', () => {
    setPreviewSkyLibrary([]);
    expect(getPreviewSkyList().map((s) => s.id)).toEqual(BUILTIN_SKYBOXES.map((s) => s.id));
    expect(resolvePreviewSky('night')?.backgroundColor).toBe('#0b1224');

    const project = createSkyboxDefinition({ id: 'sky_proj', name: 'Project Sky', backgroundColor: '#336699' });
    setPreviewSkyLibrary([project]);
    expect(getPreviewSkyList()).toEqual([{ id: 'sky_proj', label: 'Project Sky' }]);
    expect(resolvePreviewSky('sky_proj')?.backgroundColor).toBe('#336699');
    expect(resolvePreviewSkyThumb('sky_proj')).toEqual({ url: null, color: '#336699' });
    expect(resolvePreviewSkyThumb('night')).toEqual({ url: null, color: '#0b1224' });
    // Old saved choices keep working while the library has no matching id.
    expect(resolvePreviewSky('day')).not.toBeNull();
    expect(resolvePreviewSky('nope')).toBeNull();
    expect(resolvePreviewSkyThumb('nope')).toBeNull();
    setPreviewSkyLibrary([]);
  });

  it('resolves an environment image URL for the Sky Box picker thumbnail', () => {
    const project = createSkyboxDefinition({
      id: 'sky_hdr',
      name: 'Studio',
      imageAssetId: 'tex_hdr',
      backgroundColor: '#3a3f48',
    });
    setPreviewSkyLibrary([project], (id) => (id === 'tex_hdr' ? '/assets/studio.hdr' : null));
    expect(resolvePreviewSkyThumb('sky_hdr')).toEqual({ url: '/assets/studio.hdr', color: '#3a3f48' });
    setPreviewSkyLibrary([]);
  });

  it('applies a flat sky, folds the authored rotation in and restores the scene', () => {
    const scene = new THREE.Scene();
    const before = new THREE.Color('#123456');
    scene.background = before;
    const handle = applySkyboxDefinition(null, scene, createSkyboxDefinition({
      id: 'sky_f', backgroundColor: '#ff0000', rotation: 30,
    }));
    expect(scene.background.getHexString()).toBe('ff0000');
    expect(handle.rotated(60)).toBe(90);

    handle.update({ id: 'sky_f', backgroundColor: '#00ff00', rotation: 10 });
    expect(scene.background.getHexString()).toBe('00ff00');
    expect(handle.rotated(0)).toBe(10);

    handle.dispose();
    expect(scene.background).toBe(before);
    expect(applyPreviewSky(null, scene, 'unknown-sky')).toBeNull();
  });

  it('rebuilds a sky only when the id changes, so rotating never reloads an HDR', () => {
    const canvas = read('editor/assets/MeshPreviewCanvas.jsx');
    expect(canvas).toContain('wantSkyId !== appliedSkyId');
    expect(canvas).toContain('skyHandle.rotated(rotationDeg)');
    expect(read('runtime/previewSky.js')).toContain('loadEnvironmentEquirect');
  });

  it('applySkyLights tolerates a missing rim (Animation / Meshy preview path)', () => {
    const lights = {
      ambient: new THREE.AmbientLight(),
      key: new THREE.DirectionalLight(),
      fill: new THREE.DirectionalLight(),
    };
    const lighting = {
      keyColor: '#ffffff',
      keyIntensity: 1.5,
      keyDirection: [0.5, 0.8, 0.5],
      fillIntensity: 0.4,
      rimIntensity: 0.25,
      ambientColor: '#ffffff',
      ambientIntensity: 0.3,
    };
    expect(() => applySkyLights(lights, lighting, 0)).not.toThrow();
    expect(lights.fill.intensity).toBe(0.4);
    expect(lights.key.intensity).toBe(1.5);
  });

  it('MeshyModelPreview passes a rim stub into applySkyLights so Sky Box works with Sky/ground off', () => {
    const src = read('editor/meshy/MeshyModelPreview.jsx');
    expect(src).toContain('rim: unusedRim');
    expect(src).toContain('applySkyLights');
  });
});
