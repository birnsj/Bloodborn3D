import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getMaterialEditorAssetId,
  setMaterialEditorAssetId,
  subscribeMaterialEditorAsset,
} from '../editor/materials/materialEditorSession.js';
import { PREVIEW_SHAPES, PREVIEW_SKIES } from '../editor/materials/previewDisplayOptions.js';
import * as THREE from 'three';
import { applySkyLights, setPreviewSkyRotation } from '../runtime/previewSky.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Material Editor session', () => {
  it('notifies subscribers only when the material changes', () => {
    const seen = [];
    const off = subscribeMaterialEditorAsset((id) => seen.push(id));
    setMaterialEditorAssetId('mat_a');
    setMaterialEditorAssetId('mat_a');
    setMaterialEditorAssetId('mat_b');
    setMaterialEditorAssetId(null);
    off();
    setMaterialEditorAssetId('mat_c');
    expect(seen).toEqual(['mat_a', 'mat_b', null]);
    expect(getMaterialEditorAssetId()).toBe('mat_c');
    setMaterialEditorAssetId(null);
  });
});

describe('Material Editor window replaces the Materials workspace', () => {
  it('Materials is no longer a workspace and its files are gone', () => {
    expect(read('editor/layout/layoutPrefs.js')).not.toContain("id: 'materials'");
    expect(read('editor/layout/EditorShell.jsx')).not.toContain('MaterialsWorkspace');
    for (const gone of [
      'MaterialsWorkspace.jsx', 'MaterialsDockHost.jsx', 'MaterialsDockPanels.jsx',
      'materialsDockLayout.js', 'MaterialsPickerBar.jsx', 'MaterialLibraryPane.jsx', 'TextureLibraryPane.jsx',
    ]) {
      expect(fs.existsSync(path.join(SRC, 'editor/materials', gone))).toBe(false);
    }
  });

  it('the top-bar Materials button, Details buttons and Level menu open the Material Editor', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toContain('useOpenMaterialEditor');
    expect(nav).toContain('openMaterialEditor()');
    // Materials is a tool-dock opener, not a WORKSPACES / LIVE_WORKSPACES id.
    const liveBlock = nav.match(/LIVE_WORKSPACES = new Set\(\[([\s\S]*?)\]\)/)?.[1] || '';
    expect(liveBlock).not.toMatch(/['"]materials['"]/);
    expect(read('editor/layout/AppMenuBar.jsx')).toContain('Open Material Editor');
    const hook = read('editor/materials/useOpenMaterialEditor.js');
    expect(hook).toContain('openMaterialEditorPanel');
    expect(hook).toContain("panel: 'materialEditor'");
    expect(hook).toContain('pickDefaultAssetId');
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'materialEditor'");
  });

  it('the window browses materials, defaults to Verify Wall and keeps New / Duplicate / PBR', () => {
    const panel = read('editor/materials/MaterialEditorDockPanel.jsx');
    expect(panel).toContain('useMaterialDraft');
    expect(panel).toContain('AssetEditorPicker');
    expect(panel).toContain('pickDefaultAssetId');
    expect(panel).toContain('PbrGeneratorPanel');
    expect(panel).toContain('duplicateMaterial');
    expect(panel).toContain('createNewMaterial');
    expect(read('editor/assets/defaultPreviewAssets.js')).toContain("'mat_verify_wall'");
  });

  it('puts no hover help on the window chrome (control-level help only)', () => {
    const picker = read('editor/assets/AssetEditorPicker.jsx');
    expect(picker).not.toContain('helpProps');
  });
});

describe('Material preview display: shape icons and Sky Box', () => {
  it('offers six shapes and the requested skies', () => {
    expect(PREVIEW_SHAPES.map((s) => s.id)).toEqual(['sphere', 'cube', 'plane', 'cylinder', 'cone', 'torus']);
    expect(PREVIEW_SKIES.map((s) => s.id)).toEqual([
      'none', 'day', 'overcast', 'dawn', 'sunset', 'night', 'neutral',
    ]);
    expect(PREVIEW_SKIES[0].label).toBe('None');
    // Every non-default sky has a flat built-in Skybox definition (the fallback list).
    const source = read('skybox/SkyboxDefinition.js');
    for (const sky of PREVIEW_SKIES.filter((s) => s.id !== 'none')) {
      expect(source).toContain(`flat('${sky.id}'`);
    }
  });

  it('turns the sky and the key light together', () => {
    const scene = new THREE.Scene();
    setPreviewSkyRotation(scene, 90);
    expect(scene.backgroundRotation.y).toBeCloseTo(Math.PI / 2);
    expect(scene.environmentRotation.y).toBeCloseTo(Math.PI / 2);

    const lights = {
      ambient: new THREE.AmbientLight(),
      key: new THREE.DirectionalLight(),
      fill: new THREE.DirectionalLight(),
      rim: new THREE.DirectionalLight(),
    };
    const lighting = {
      keyColor: 0xffffff,
      keyIntensity: 2,
      keyDirection: [1, 0, 0],
      fillIntensity: 0.1,
      rimIntensity: 0.2,
      ambientColor: 0xffffff,
      ambientIntensity: 0.3,
    };
    applySkyLights(lights, lighting, 0);
    expect(lights.key.position.x).toBeGreaterThan(4);
    applySkyLights(lights, lighting, 90);
    expect(lights.key.position.x).toBeCloseTo(0);
    expect(Math.abs(lights.key.position.z)).toBeGreaterThan(4);
    expect(lights.key.intensity).toBe(2);

    // The PBR panel positions the key itself, so it is left alone when asked.
    const before = lights.key.position.clone();
    applySkyLights(lights, lighting, 180, { moveKey: false });
    expect(lights.key.position.equals(before)).toBe(true);
  });
  it('draws the controls over the display and applies the sky without rebuilding', () => {
    const parts = read('editor/materials/MaterialPreviewParts.jsx');
    expect(parts).toContain('PreviewDisplayToolbar');
    expect(parts).toContain('PreviewSkyOverlay');
    expect(parts).toContain('showSet="materials"');
    expect(parts).toContain('showFloor');
    expect(parts).toContain('MaterialPreviewShapeBar');
    expect(read('editor/viewport/viewportShowSets.js')).toContain('materials.previewFloor');
    expect(read('editor/assets/MeshPreviewCanvas.jsx')).toContain('setSky');
    expect(read('editor/assets/MeshPreviewCanvas.jsx')).toContain('setShowFloor');
    expect(read('runtime/previewSky.js')).toContain('applyPreviewSky');
    const dock = read('editor/materials/MaterialEditorDockPanel.jsx');
    expect(dock).toContain('showFloor');
    expect(dock).toContain('setMaterialPreviewPrefs');
  });
});
